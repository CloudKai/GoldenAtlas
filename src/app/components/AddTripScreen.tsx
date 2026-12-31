import { useEffect, useRef, useState, type FormEvent } from "react";
import { useBlocker, useNavigate, useSearchParams } from "react-router";
import { ArrowLeft, ImagePlus, X } from "lucide-react";
import { getCountry } from "../data/countries";
import { CITY_OPTIONS } from "../data/city-visits";
import { useAppData } from "../contexts/AppDataContext";
import { sanitizePhoto } from "../lib/local-repository";
import { daysBetween, placePhotosInTrip, todayISO, tripStatus } from "../lib/trip-days";
import { validateTrip } from "../lib/selectors";
import { FALLBACK_COVER } from "../lib/supabase-mappers";
import { clearDraft, loadDraft, newTripDraftHasContent, saveDraft, type NewTripDraft } from "../lib/drafts";
import type { Trip } from "../types/domain";
import { TripCountryPicker, TripFormFields, TripPlacesField, type TripFormValue } from "./TripFormFields";

type PendingPhoto = Awaited<ReturnType<typeof sanitizePhoto>>;

export function AddTripScreen() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, saveTrip } = useAppData();
  const draftKey = user ? `add-trip:${user.id}` : null;
  const [restorable, setRestorable] = useState(() => {
    const found = draftKey ? loadDraft<NewTripDraft>(draftKey) : null;
    return found && newTripDraftHasContent(found.data) ? found : null;
  });
  const [draft, setDraft] = useState<NewTripDraft>(() => ({
    countryId: getCountry(searchParams.get("country"))?.id ?? "",
    title: "", startDate: "", endDate: "", journal: "", mood: "✨", rating: 5,
    selectedCityIds: [], customPlaces: [], companions: [],
  }));
  // Keep the same id when retrying a partially completed save.
  const [tripId] = useState(() => crypto.randomUUID());
  const [showCountryPicker, setShowCountryPicker] = useState(false);
  const [photos, setPhotos] = useState<PendingPhoto[]>([]);
  const allowLeave = useRef(false);
  const [processing, setProcessing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const busy = processing || saving;
  const { countryId, selectedCityIds, customPlaces } = draft;
  const country = getCountry(countryId);
  const cities = selectedCityIds.flatMap(id => {
    const city = CITY_OPTIONS.find(option => option.id === id && option.countryId === countryId);
    return city ? [city] : [];
  });
  const places = [...cities.map(city => city.city), ...customPlaces];
  const startDate = draft.startDate || draft.endDate;
  const endDate = draft.endDate || draft.startDate;
  const isDirty = newTripDraftHasContent(draft) || photos.length > 0 || draft.mood !== "✨" || draft.rating !== 5
    || countryId !== (getCountry(searchParams.get("country"))?.id ?? "");

  const blocker = useBlocker(() => !allowLeave.current && (isDirty || busy));
  useEffect(() => {
    if (blocker.state !== "blocked") return;
    if (busy || !window.confirm("Discard this unsaved trip?")) return blocker.reset();
    if (draftKey && !restorable) clearDraft(draftKey);
    blocker.proceed();
  }, [blocker, busy, draftKey, restorable]);

  useEffect(() => {
    if (!draftKey || restorable || saving || !isDirty) return;
    const timer = window.setTimeout(() => saveDraft(draftKey, draft), 700);
    return () => window.clearTimeout(timer);
  }, [draftKey, restorable, saving, isDirty, draft]);

  useEffect(() => {
    if (!isDirty && !busy) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [isDirty, busy]);

  const change = (patch: Partial<TripFormValue>) => {
    setDraft(current => ({ ...current, ...patch }));
    setErrors([]);
  };

  const leave = () => {
    if (window.history.state?.idx) navigate(-1);
    else navigate("/app/trips");
  };

  const addPhotos = async (files: File[]) => {
    if (!user || !files.length || busy) return;
    setProcessing(true);
    setErrors([]);
    try {
      const processed = await Promise.all(files.map(file => sanitizePhoto(file, user.id)));
      setPhotos(current => [...current, ...processed]);
    } catch (reason) {
      setErrors([reason instanceof Error ? reason.message : "Photos could not be processed."]);
    } finally {
      setProcessing(false);
    }
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy || showCountryPicker || blocker.state === "blocked") return;
    const openToday = (event.nativeEvent as SubmitEvent).submitter?.id === "save-and-capture";
    const stops = cities.map(city => ({
      id: `${tripId}-${city.id}`, cityId: city.id, city: city.city, countryId,
      region: city.region, latitude: city.latitude, longitude: city.longitude,
      arrivalDate: startDate, departureDate: endDate,
    }));
    const issues = validateTrip({ ...draft, startDate, endDate, stops });
    if (event.currentTarget.querySelector('[aria-invalid="true"]')) issues.push("Check the trip amount.");
    if (!country || issues.length) {
      setErrors(issues.length ? issues : ["Select a country."]);
      return;
    }

    const trip: Trip = {
      id: tripId, countryId, country: country.name, countryFlag: country.flag,
      title: draft.title.trim(), city: places.join(" & ") || country.name, places, stops,
      startDate, endDate, duration: daysBetween(startDate, endDate) + 1,
      coverImage: photos[0]?.photo.url || FALLBACK_COVER,
      photos: placePhotosInTrip(photos.map(({ photo }) => ({ ...photo, date: startDate })), startDate, endDate),
      days: [], journal: draft.journal.trim(), favouriteMemory: draft.favouriteMemory?.trim(),
      mood: draft.mood, rating: draft.rating, companions: draft.companions, expense: draft.expense,
      isFavourite: false,
    };

    setSaving(true);
    setErrors([]);
    try {
      const outcome = await saveTrip(trip, photos.map(({ asset }) => asset), update => {
        setProgress(update.stage === "photos" ? `${update.done} of ${update.total} photos uploaded…` : "Saving trip…");
      });
      if (draftKey) clearDraft(draftKey);
      allowLeave.current = true;
      const capture = openToday && tripStatus(trip) === "ongoing" ? "?capture=today" : "";
      navigate(`/app/trip/${tripId}${capture}`, {
        replace: true,
        state: outcome.warnings.length ? { notice: outcome.warnings.join(" ") } : undefined,
      });
    } catch (reason) {
      setErrors([reason instanceof Error ? reason.message : "Trip could not be saved."]);
    } finally {
      setSaving(false);
      setProgress("");
    }
  };

  return (
    <div className="relative h-full">
      <form onSubmit={save} className="trip-album">
        <header>
          <button type="button" aria-label="Back" onClick={leave} disabled={busy} className="trip-close">
            <ArrowLeft size={22} />
          </button>
          <div>
            <h1>Add trip</h1>
            {busy && <p role="status" className="mt-2 text-sm">
              {processing ? "Processing photos and removing metadata…" : progress || "Saving trip…"}
            </p>}
            {errors.length > 0 && (
              <div role="alert" className="mt-2 rounded-xl bg-destructive/10 p-3 text-sm text-destructive">
                {errors.map(error => <p key={error}>{error}</p>)}
              </div>
            )}
          </div>
          <button type="submit" disabled={busy} className="trip-primary px-6">
            Save trip
          </button>
        </header>
        <main>
          {restorable && (
            <div className="mx-auto mb-5 flex max-w-[540px] flex-wrap items-center gap-3 rounded-xl bg-gold-light p-3 text-sm">
              <p className="min-w-0 flex-1">
                Unsaved trip from {new Date(restorable.savedAt).toLocaleString(undefined, {
                  day: "numeric", month: "short", hour: "numeric", minute: "2-digit",
                })}. Photos are not kept in drafts.
              </p>
              <button type="button" disabled={busy} className="trip-primary px-3" onClick={() => {
                if (isDirty && !window.confirm("Replace your current text with the saved draft?")) return;
                setDraft({ ...restorable.data, countryId: getCountry(restorable.data.countryId)?.id ?? "" });
                setRestorable(null);
                setErrors([]);
              }}>Restore</button>
              <button type="button" disabled={busy} className="px-3 font-semibold" onClick={() => {
                if (draftKey) clearDraft(draftKey);
                setRestorable(null);
              }}>Discard</button>
            </div>
          )}
          <TripFormFields value={{ ...draft, places }} onChange={change} disabled={busy}
            onSelectCountry={() => setShowCountryPicker(true)}
            cover={
              <div>
                {!startDate && (
                  <button type="button" className="mb-3 text-sm font-semibold underline underline-offset-4"
                    onClick={() => {
                      const today = todayISO();
                      change({ startDate: today, endDate: today });
                    }}>Today</button>
                )}
                {startDate && tripStatus({ startDate, endDate }) === "ongoing" && (
                  <button id="save-and-capture" type="submit" className="mb-3 text-sm font-semibold underline underline-offset-4">
                    Save and add today’s memory
                  </button>
                )}
                <span className="block">Cover photo (optional)</span>
                {photos.length > 0 && (
                  <div className="my-3 grid grid-cols-3 gap-2">
                    {photos.map(({ photo }, index) => (
                      <figure key={photo.id} className={index === 0 ? "relative col-span-3" : "relative"}>
                        <img src={photo.url} alt={photo.caption}
                          className={`w-full rounded-xl object-cover ${index === 0 ? "aspect-[3/1]" : "aspect-square"}`} />
                        <button type="button" aria-label={`Remove ${photo.caption}`}
                          className="absolute right-0 top-0 grid w-11 place-items-center rounded-full bg-black/60 text-white"
                          onClick={() => setPhotos(current => current.filter(item => item.photo.id !== photo.id))}>
                          <X size={18} />
                        </button>
                      </figure>
                    ))}
                  </div>
                )}
                <label className="cover-picker">
                  <ImagePlus size={20} /> {photos.length ? "Add photos" : "Add cover"}
                  <input className="sr-only" type="file" accept="image/*" multiple onChange={event => {
                    const files = Array.from(event.currentTarget.files ?? []);
                    event.currentTarget.value = "";
                    void addPhotos(files);
                  }} />
                </label>
              </div>
            }
          >
            <TripPlacesField countryId={countryId} selectedCityIds={selectedCityIds} customPlaces={customPlaces}
              onChange={(selectedCityIds, customPlaces) => setDraft(current => ({ ...current, selectedCityIds, customPlaces }))} />
          </TripFormFields>
        </main>
      </form>
      {showCountryPicker && (
        <TripCountryPicker countryId={countryId} onClose={() => setShowCountryPicker(false)} onSelect={id => {
          if (id !== countryId) setDraft(current => ({ ...current, countryId: id, selectedCityIds: [], customPlaces: [] }));
          setErrors([]);
          setShowCountryPicker(false);
        }} />
      )}
    </div>
  );
}
