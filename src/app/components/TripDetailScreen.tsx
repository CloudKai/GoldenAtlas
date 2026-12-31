import { useEffect, useRef, useState } from "react";
import { useBlocker, useLocation, useNavigate, useParams } from "react-router";
import { ArrowLeft, BookOpen, Camera, Edit3, Heart, Play, Trash2, X } from "lucide-react";
import { useAppData } from "../contexts/AppDataContext";
import { sanitizePhoto, type PhotoAsset } from "../lib/local-repository";
import { validateTrip } from "../lib/selectors";
import type { Trip } from "../types/domain";
import { CITY_OPTIONS } from "../data/city-visits";
import { TripDays } from "./TripDays";
import { TripFormFields, TripPlacesField, TripCountryPicker } from "./TripFormFields";
import { getCountry } from "../data/countries";
import { formatMoney } from "../lib/trip-extras";
import { addDayToTrip, dayFolders, daysBetween, todayISO, tripStatus, updateDay } from "../lib/trip-days";
import { applyEditDraft, clearDraft, editDraftDiffers, loadDraft, saveDraft, toEditDraft, type TripEditDraft } from "../lib/drafts";
import { failedUploadsFor } from "../lib/pending-uploads";
import type { SaveProgress } from "../lib/backend";

const dateLabel = (date: string) => new Date(date + "T12:00:00").toLocaleDateString(undefined, {
  day: "numeric", month: "short", year: "numeric",
});

function todayFor(trip: Trip) {
  const today = todayISO();
  if (tripStatus(trip, today) !== "ongoing") return;
  if (![trip.startDate, trip.endDate].every(date => {
    const parsed = new Date(date + "T00:00:00Z");
    return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
  })) return;
  return dayFolders(trip).days.find(day => day.date === today);
}

export function TripDetailScreen() {
  const { tripId } = useParams();
  const { state } = useAppData();
  const navigate = useNavigate();
  const location = useLocation();
  const source = state?.trips.find(trip => trip.id === tripId);
  if (!source) return <div className="flex h-full flex-col items-center justify-center">
    <h1>Trip not found</h1><button className="h-11" onClick={() => navigate("/app/trips")}>Back to Trips</button>
  </div>;
  const query = new URLSearchParams(location.search);
  const mode = query.get("capture") === "today" ? "capture" : query.get("edit") === "1" ? "edit" : "album";
  return <TripPage key={source.id + mode} source={source} mode={mode} />;
}

function TripPage({ source, mode }: { source: Trip; mode: "capture" | "edit" | "album" }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, remote, saveTrip, deleteTrip, toggleTripFavourite } = useAppData();
  const [captureDate] = useState(() => mode === "capture" ? todayFor(source)?.date : undefined);
  const editing = mode === "edit" || Boolean(captureDate);
  const [working, setDraft] = useState(source);
  const draft = editing ? working : source;
  const [assets, setAssets] = useState<PhotoAsset[]>([]);
  const [busy, setBusy] = useState(false);
  const [picker, setPicker] = useState(false);
  const [message, setMessage] = useState(() => mode === "capture" && !captureDate
    ? "Today is outside this trip’s available days. Choose a day in Edit trip."
    : (location.state as { notice?: string } | null)?.notice ?? "");
  const editKey = user && editing ? `trip-edit:${user.id}:${source.id}${captureDate ? ":" + captureDate : ""}` : null;
  const [restorable, setRestorable] = useState(() => {
    if (!editKey) return null;
    if (captureDate) {
      const found = loadDraft<string>(editKey);
      const saved = source.days?.find(day => day.date === captureDate)?.notes ?? "";
      return found && typeof found.data === "string" && found.data !== saved ? found : null;
    }
    const found = loadDraft<TripEditDraft>(editKey);
    return found && editDraftDiffers(source, found.data) ? found : null;
  });
  const dirty = editing && (editDraftDiffers(source, toEditDraft(draft)) ||
    draft.photos.length !== source.photos.length || draft.photos.some((photo, i) =>
      photo.id !== source.photos[i]?.id || photo.date !== source.photos[i]?.date));
  const allowLeave = useRef(false);
  const blocker = useBlocker(() => !allowLeave.current && (dirty || busy));
  useEffect(() => {
    if (blocker.state !== "blocked") return;
    if (busy || !window.confirm("Discard your unsaved changes?")) return blocker.reset();
    if (editKey && !restorable) clearDraft(editKey);
    blocker.proceed();
  }, [blocker, busy, editKey, restorable]);
  useEffect(() => {
    if (!dirty && !busy) return;
    const handler = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty, busy]);
  useEffect(() => {
    if (!editKey || restorable || busy || !dirty) return;
    const text = captureDate ? draft.days?.find(day => day.date === captureDate)?.notes ?? "" : toEditDraft(draft);
    const timer = window.setTimeout(() => saveDraft(editKey, text), 700);
    return () => window.clearTimeout(timer);
  }, [dirty, draft, editKey, restorable, busy, captureDate]);

  const restore = () => {
    if (!restorable) return;
    if (dirty && !window.confirm("Replace your current text with the saved draft?")) return;
    const data = restorable.data;
    if (captureDate && typeof data === "string") {
      setDraft(updateDay(draft, captureDate, { notes: data }));
    } else if (typeof data !== "string") {
      setDraft(applyEditDraft(draft, data));
    }
    setRestorable(null);
  };
  const closeEditor = (notice: string) => {
    allowLeave.current = true;
    navigate(location.pathname, { replace: true, state: { notice } });
  };
  const leave = () => {
    if (editing) navigate(location.pathname, { replace: true });
    else if (window.history.state?.idx) navigate(-1);
    else navigate("/app/trips");
  };
  const showProgress = (update: SaveProgress) => setMessage(update.stage === "photos" ? `${update.done} of ${update.total} photos uploaded…` : "Saving…");
  const save = async () => {
    const errors = validateTrip(draft);
    if (document.querySelector(".trip-fields [aria-invalid=true]")) errors.push("Check the trip amount.");
    if (captureDate && (source.startDate > captureDate || source.endDate < captureDate)) errors.push("This date is outside the trip.");
    if (errors.length) return setMessage(errors.join(" "));
    setBusy(true);
    try {
      const outcome = await saveTrip(
        { ...draft, duration: daysBetween(draft.startDate, draft.endDate) + 1, coverImage: draft.photos[0]?.url || draft.coverImage },
        assets.filter((asset) => draft.photos.some((photo) => photo.id === asset.id)),
        showProgress,
      );
      if (editKey && !outcome.warnings.length) clearDraft(editKey);
      closeEditor(outcome.warnings.join(" ") || "Trip updated.");
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "The trip could not be saved. Your changes are still here; try again."); }
    finally { setBusy(false); }
  };
  const failedUploads = failedUploadsFor(source.id);
  const retryUploads = async () => {
    setBusy(true);
    try {
      const pending = failedUploads.filter(upload => !source.photos.some(photo => photo.id === upload.photo.id));
      const outcome = await saveTrip(
        { ...source, photos: [...source.photos, ...pending.map(upload => upload.photo)] },
        failedUploads.map(upload => upload.asset), showProgress,
      );
      setMessage(outcome.failedPhotoIds.length
        ? `${outcome.failedPhotoIds.length} ${outcome.failedPhotoIds.length === 1 ? "photo" : "photos"} still couldn’t be uploaded. Check your connection and retry.`
        : "All photos uploaded.");
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "The upload could not be retried. Try again."); }
    finally { setBusy(false); }
  };
  // Photos are added to a specific day folder; they are processed in the browser (location data is removed) before saving.
  const addPhotosToDay = async (files: File[], date: string) => {
    if (!user || !files.length || busy) return;
    setBusy(true);
    setMessage("Processing photos…");
    try {
      const processed = await Promise.all(files.map((file) => sanitizePhoto(file, user.id)));
      setDraft((current) => current && { ...current, photos: [...current.photos, ...processed.map(({ photo }) => ({ ...photo, date }))] });
      setAssets((current) => [...current, ...processed.map(({ asset }) => asset)]);
      setMessage(`${processed.length} ${processed.length === 1 ? "photo" : "photos"} added. Save to keep ${processed.length === 1 ? "it" : "them"}.`);
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "Photo processing failed."); }
    finally { setBusy(false); }
  };
  // Outside edit mode a new day is saved immediately, so a trip can grow while you are travelling.
  const addDayNow = async () => {
    setBusy(true);
    try {
      const outcome = await saveTrip(addDayToTrip(source), []);
      setMessage(outcome.warnings.length ? outcome.warnings.join(" ") : `Day ${source.duration + 1} added.`);
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : "The day could not be added. Try again."); }
    finally { setBusy(false); }
  };
  const changeCountry = (countryId: string) => {
    const country = getCountry(countryId);
    if (country && countryId !== draft.countryId) {
      if (draft.stops.length && !window.confirm("Changing the destination removes the mapped city stops. Keep going?")) return;
      setDraft({ ...draft, countryId, country: country.name, countryFlag: country.flag, city: country.name, stops: [] });
    }
    setPicker(false);
  };
  const changePlaces = (ids: string[], custom: string[]) => {
    const stops = ids.flatMap(cityId => {
      const old = draft.stops.find(stop => stop.cityId === cityId);
      if (old) return [old];
      const city = CITY_OPTIONS.find(option => option.id === cityId);
      return city ? [{
        id: `${draft.id}-${city.id}`, cityId, city: city.city, countryId: draft.countryId,
        region: city.region, latitude: city.latitude, longitude: city.longitude,
        arrivalDate: draft.startDate, departureDate: draft.endDate,
      }] : [];
    });
    const places = [...stops.map(stop => stop.city), ...custom];
    setDraft({ ...draft, stops, places, city: places.join(" & ") || draft.country });
  };
  const removeTrip = async () => {
    if (!window.confirm(`Delete “${source.title}” and its stored photos? This cannot be undone.`)) return;
    setBusy(true);
    try {
      await deleteTrip(source.id);
      if (editKey) clearDraft(editKey);
      allowLeave.current = true;
      navigate("/app/trips", { replace: true });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Couldn’t delete the trip. Try again.");
      setBusy(false);
    }
  };
  const openPhoto = (id: string) => navigate(`/app/memories/${id}`);
  const today = todayFor(source);
  const status = tripStatus(source);
  const cover = draft.photos[0];
  const form = (
    <TripFormFields value={draft} disabled={busy}
      onChange={patch => setDraft({ ...draft, ...patch })}
      onSelectCountry={remote ? undefined : () => setPicker(true)}
      cover={<div>
        <span>Cover photo (optional)</span>
        {cover && <img className="mt-2 aspect-[3/1] w-full object-cover rounded-xl" src={cover.thumbnailUrl || cover.url} alt="" />}
        <label className="cover-picker">
          <Camera size={18} /> {cover ? "Add photos" : "Add cover"}
          <input className="sr-only" type="file" multiple accept="image/*"
            onChange={event => {
              addPhotosToDay(Array.from(event.target.files ?? []), draft.startDate);
              event.target.value = "";
            }} />
        </label>
      </div>}>
      <TripPlacesField countryId={draft.countryId} selectedCityIds={draft.stops.map(stop => stop.cityId)}
        customPlaces={draft.places.filter(place => !draft.stops.some(stop => stop.city === place))}
        onChange={changePlaces} />
    </TripFormFields>
  );
  return (
    <div className="trip-album">
      <header>
        <div>
          {!editing && <p className="trip-country">{source.country}</p>}
          <h1>{captureDate ? "Today’s memory" : editing ? "Edit trip" : source.title}</h1>
          {captureDate && <p>{source.title} · {dateLabel(captureDate)}</p>}
          {!editing && <p>
            {dateLabel(source.startDate)}{source.endDate !== source.startDate && ` – ${dateLabel(source.endDate)}`} {source.mood}
            {status === "upcoming" && " · Upcoming"}
          </p>}
        </div>
        <button type="button" className="trip-close" aria-label="Back" onClick={leave} disabled={busy}>
          {editing ? <ArrowLeft size={22} /> : <X size={22} />}
        </button>
        {editing && <button className="trip-primary px-6" onClick={save} disabled={busy}>Save</button>}
      </header>
      <main>
        {message && <p role="status" className="trip-notice">{message}</p>}
        {failedUploads.length > 0 && !editing && <div role="alert" className="trip-notice">
          {failedUploads.length} {failedUploads.length === 1 ? "photo" : "photos"} didn’t upload. Your trip is saved.
          <button onClick={retryUploads} disabled={busy} className="trip-primary px-4 ml-2">Retry upload</button>
        </div>}
        {editing && restorable && <div role="status" className="trip-notice">
          <p>Unsaved edits from {new Date(restorable.savedAt).toLocaleString()}. Photos need to be added again.</p>
          <button onClick={restore} disabled={busy} className="trip-primary px-4">Restore</button>
          <button onClick={() => { if (editKey) clearDraft(editKey); setRestorable(null); }} className="px-4">Discard</button>
        </div>}
        {!editing && <>
          {source.favouriteMemory && <p className="trip-highlight"><strong>Highlight</strong>{source.favouriteMemory}</p>}
          {source.photos.length > 0 && <div className={`trip-gallery ${source.photos.length === 1 ? "single" : ""}`}>
            {source.photos.map((photo, index) => (
              <button key={photo.id} onClick={() => openPhoto(photo.id)} aria-label={`Open photo ${index + 1} of ${source.photos.length}`}>
                <img src={photo.thumbnailUrl || photo.url} alt={photo.caption} loading={index > 2 ? "lazy" : "eager"} />
              </button>
            ))}
          </div>}
          {source.journal && <section className="trip-note"><h2>Diary note</h2><p>{source.journal}</p></section>}
        </>}
        {mode === "edit" && form}
        <fieldset disabled={busy} className="min-w-0">
          <TripDays trip={draft} editing={editing} captureDate={captureDate} busy={busy}
            onChange={setDraft} onAddPhotos={addPhotosToDay} onAddDayNow={addDayNow}
            onOpenPhoto={openPhoto} onPlayDay={date => navigate(`/app/slideshow?scope=day&id=${source.id}&date=${date}`)} />
        </fieldset>
        {!editing && <section className="trip-note">
          <h2>Trip details</h2>
          <p>{source.city} · {source.rating} out of 5</p>
          {source.companions.length > 0 && <p>With {source.companions.join(", ")}</p>}
          {source.expense && <p>{status === "upcoming" ? "Budget" : "Spent"} {formatMoney(source.expense.amount, source.expense.currency)}</p>}
          <div className="trip-actions">
            <button disabled={busy} onClick={() => toggleTripFavourite(source.id)}>
              <Heart size={17} fill={source.isFavourite ? "currentColor" : "none"} />{source.isFavourite ? "Favourited" : "Favourite"}
            </button>
            <button disabled={!source.photos.length} onClick={() => navigate(`/app/slideshow?scope=trip&id=${source.id}`)}>
              <Play size={17} />Slideshow
            </button>
            <button onClick={() => navigate(`/trip-book/${source.id}`)}><BookOpen size={17} />Trip book · print or save as PDF</button>
          </div>
        </section>}
        {mode === "edit" && <button onClick={removeTrip} disabled={busy} className="flex items-center gap-2 mt-8 text-red-600 dark:text-red-300">
          <Trash2 size={17} />Delete trip
        </button>}
      </main>
      {!editing && <footer className="trip-actions">
        <button disabled={busy} onClick={() => navigate("?edit=1")}><Edit3 size={17} />Edit trip</button>
        {today && <button disabled={busy} className="trip-primary" onClick={() => navigate("?capture=today")}><Camera size={17} />Add memory</button>}
      </footer>}
      {picker && <TripCountryPicker countryId={draft.countryId} onSelect={changeCountry} onClose={() => setPicker(false)} />}
    </div>
  );
}
