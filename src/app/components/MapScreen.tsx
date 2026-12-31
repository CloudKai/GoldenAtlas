import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router";
import {
  Bookmark, Camera, ChevronLeft, ChevronRight, Images, Minus, Pencil,
  Plus, Search, Settings, Users, X,
} from "lucide-react";
import { AtlasBrand } from "./AtlasBrand";
import { MapTripCarousel } from "./MapTripCarousel";
import { WorldMap, type WorldMapHandle } from "./WorldMap";
import { getCityVisitSummaries } from "../data/city-visits";
import { COUNTRY_LIST, getCountry, resolveCountryId, searchCountries, shapeIdsForCountry } from "../data/countries";
import { useAppData } from "../contexts/AppDataContext";
import { hasStarted, todayISO, tripStatus } from "../lib/trip-days";
import type { Trip } from "../types/domain";
import atlas from "./MapAtlas.png";
import earth from "./MapEarth.png";
import night from "./MapNight.png";
import "./MapScreen.css";

const styles = { Atlas: atlas, Earth: earth, Night: night };
type GlobeStyle = keyof typeof styles;
const hintKey = "golden-atlas:map-hint-dismissed";
const styleKey = "golden-atlas:map-style";
const locationKey = "golden-atlas:map-start-at-location";
const worldTotal = COUNTRY_LIST.filter(country => country.countsTowardTotal).length;

function readPreference(key: string) {
  try { return localStorage.getItem(key); } catch { return null; }
}

function savePreference(key: string, value: string) {
  try { localStorage.setItem(key, value); } catch { /* Settings still work for this session. */ }
}

type Panel = "Search countries" | "Visited countries" | "Bucket list" | "Settings" | "City details";

export function MapScreen() {
  const navigate = useNavigate();
  const { state, toggleBucketList } = useAppData();
  const today = todayISO();
  const trips = useMemo(() => {
    const priority = { ongoing: 0, past: 1, upcoming: 2 };
    return [...(state?.trips ?? [])].sort((a, b) =>
      priority[tripStatus(a, today)] - priority[tripStatus(b, today)] ||
      b.startDate.localeCompare(a.startDate)
    );
  }, [state?.trips, today]);
  const started = useMemo(() => trips.filter(trip => hasStarted(trip, today)), [trips, today]);
  const visited = useMemo(() => {
    const counts = new Map<string, number>();
    for (const trip of started) {
      const id = resolveCountryId(trip.countryId);
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return counts;
  }, [started]);
  const visitedCountries = COUNTRY_LIST.filter(country => visited.has(country.id));
  const score = visitedCountries.filter(country => country.countsTowardTotal).length;
  const bucket = state?.bucketListIds ?? [];
  const map = useRef<WorldMapHandle>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [toolbar, setToolbar] = useState<HTMLElement | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [query, setQuery] = useState("");
  const [countryId, setCountryId] = useState<string>();
  const [tripId, setTripId] = useState<string>();
  const [cityId, setCityId] = useState<string>();
  const [hint, setHint] = useState(() => readPreference(hintKey) !== "true");
  const [style, setStyle] = useState<GlobeStyle>(() => {
    const saved = readPreference(styleKey);
    return saved === "Night" || saved === "Earth" ? saved : "Atlas";
  });
  const [locationEnabled, setLocationEnabled] = useState(() => readPreference(locationKey) === "true");
  const [locationMessage, setLocationMessage] = useState("");
  const interaction = useRef(0);
  const country = getCountry(countryId);
  const shown = countryId ? trips.filter(trip => resolveCountryId(trip.countryId) === countryId) : trips;
  const selected = shown.find(trip => trip.id === tripId) ?? shown[0];
  const activeId = countryId ?? selected?.countryId;
  const cities = useMemo(() => activeId ? getCityVisitSummaries(started, activeId) : [], [started, activeId]);
  const city = cities.find(item => item.id === cityId);
  const visits = countryId ? visited.get(countryId) ?? 0 : 0;

  useLayoutEffect(() => setToolbar(document.getElementById("atlas-tools")), []);

  const onInteract = useCallback(() => {
    interaction.current++;
    setLocationMessage(message => message === "Checking your location…" ? "" : message);
  }, []);

  const selectCountry = useCallback((id: string) => {
    onInteract();
    setCountryId(resolveCountryId(id));
    setHint(false);
    savePreference(hintKey, "true");
  }, [onInteract]);

  const focusCountry = useCallback((id: string) => {
    map.current?.focusCountry(id);
    selectCountry(id);
  }, [selectCountry]);

  useEffect(() => {
    if (!locationEnabled) return;
    const request = ++interaction.current;
    const fail = (message: string, denied = false) => {
      if (request !== interaction.current) return;
      setLocationMessage(message);
      if (denied) {
        savePreference(locationKey, "false");
        setLocationEnabled(false);
      }
    };
    if (!window.isSecureContext || !navigator.geolocation) {
      fail("Location is unavailable in this browser.");
      return;
    }
    setLocationMessage("Checking your location…");
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (request !== interaction.current) return;
      const here = getCountry(map.current?.locate(coords.longitude, coords.latitude));
      if (!here) {
        fail("Couldn’t find a country at your location.");
        return;
      }
      focusCountry(here.id);
      setLocationMessage(`Centered on ${here.name}.`);
    }, error => {
      if (error.code === 1) fail("Location access denied. Allow access in your browser to try again.", true);
      else fail("Couldn’t determine your location. Try again later.");
    }, { timeout: 10000, maximumAge: 0 });
    return () => { interaction.current++; };
  }, [locationEnabled, focusCountry]);

  const initialFocus = useRef(false);
  useLayoutEffect(() => {
    if (initialFocus.current || !selected || interaction.current) return;
    initialFocus.current = true;
    if (tripStatus(selected, today) === "ongoing") map.current?.focusCountry(selected.countryId);
  }, [selected, today]);

  useLayoutEffect(() => {
    if (!panel || dialog.current?.open) return;
    dialog.current?.showModal();
    dialog.current?.querySelector("input")?.focus();
  }, [panel]);

  function openPanel(next: Panel) {
    onInteract();
    setQuery("");
    setPanel(next);
  }

  function selectTrip(trip: Trip) {
    onInteract();
    setTripId(trip.id);
    map.current?.focusCountry(trip.countryId);
  }

  function step(direction: number) {
    const index = shown.indexOf(selected);
    selectTrip(shown[(index + direction + shown.length) % shown.length]);
  }

  function reset() {
    onInteract();
    setCountryId(undefined);
    setTripId(selected?.id);
    if (selected) map.current?.focusCountry(selected.countryId);
    else map.current?.reset();
  }

  const tools = (
    <>
      <button aria-label="Search countries" onClick={() => openPanel("Search countries")}><Search size={21} /></button>
      <button aria-label="Map settings" onClick={() => openPanel("Settings")}><Settings size={21} /></button>
    </>
  );
  const results = !panel ? [] : panel === "Visited countries" ? visitedCountries :
    panel === "Bucket list" ? COUNTRY_LIST.filter(item => bucket.includes(item.id)) : searchCountries(query);
  const addTrip = () => navigate("/app/add-trip" + (activeId ? `?country=${activeId}` : ""));
  const album = (trip: Trip) => navigate(`/app/trip/${trip.id}`);
  const ongoing = selected && tripStatus(selected, today) === "ongoing";
  const note = selected?.days?.find(day => day.date === today)?.notes || selected?.journal ||
    selected?.days?.find(day => day.notes.trim())?.notes;
  const cover = selected?.coverImage || selected?.photos[0]?.url;
  const photos = selected?.photos.filter(photo => photo.url !== cover).slice(0, 3) ?? [];

  return (
    <div className="atlas-map">
      {toolbar && createPortal(<div className="atlas-map map-tools">{tools}</div>, toolbar)}
      <header>
        <button className="home" aria-label="Golden Atlas home" onClick={reset}><AtlasBrand /></button>
        {tools}
      </header>
      <div className={selected ? "map-layout" : "map-layout no-trips"}>
        <section className="map" aria-label="Explore the globe">
          <div className="globe">
            <WorldMap
              ref={map}
              styleName={style}
              visitedIds={[...visited.keys()].flatMap(shapeIdsForCountry)}
              plannedIds={trips.filter(trip => !hasStarted(trip, today)).flatMap(trip => shapeIdsForCountry(trip.countryId))}
              bucketListIds={bucket.flatMap(shapeIdsForCountry)}
              onCountryClick={selectCountry}
              onInteract={onInteract}
              cityMarkers={cities}
              onCityClick={id => { setCityId(id); openPanel("City details"); }}
            />
          </div>
          <div className="north" aria-hidden="true">N
            <svg width="18" height="38" viewBox="0 0 18 38" stroke="currentColor" fill="none">
              <path d="M9 1V38M1 29H17M4 24H14M4 34H14M2 20 9 1 16 20 9 16Z" />
              <path d="M2 20 9 1V16Z" fill="currentColor" />
            </svg>
          </div>
          <div className="scale">
            <button aria-label="Zoom in" onClick={() => { onInteract(); map.current?.zoomIn(); }}><Plus size={20} /></button>
            <button aria-label="Zoom out" onClick={() => { onInteract(); map.current?.zoomOut(); }}><Minus size={20} /></button>
          </div>
          <div className="map-legend" aria-hidden="true">
            <span className="legend-item"><span className="legend-dot" />Visited</span>
            <span className="legend-item"><span className="legend-selected" />Selected</span>
          </div>
          <button className="score" aria-haspopup="dialog" onClick={() => openPanel("Visited countries")}>
            <strong>{score}</strong><span className="score-total"> / {worldTotal} countries</span>
          </button>
        </section>
        <article aria-label="Trips">
          <div className="trips-head">
            <div className="trips-title">
              <h2 className="trips-heading">{country?.name ?? "Saved trips"}</h2>
              {country && <span className="visit-count">{visits} {visits === 1 ? "visit" : "visits"}</span>}
            </div>
            <div className="trips-nav">
              {country && <button aria-pressed={bucket.includes(country.id)} aria-label={`${bucket.includes(country.id) ? "Remove" : "Add"} ${country.name} ${bucket.includes(country.id) ? "from" : "to"} bucket list`} onClick={() => toggleBucketList(country.id)}>
                <Bookmark size={19} fill={bucket.includes(country.id) ? "currentColor" : "none"} />
              </button>}
              {selected && <>
                <button aria-label="Previous trip" disabled={shown.length < 2} onClick={() => step(-1)}><ChevronLeft size={21} /></button>
                <button aria-label="Next trip" disabled={shown.length < 2} onClick={() => step(1)}><ChevronRight size={21} /></button>
                <button aria-label="Edit trip" onClick={() => navigate(`/app/trip/${selected.id}?edit=1`)}><Pencil size={19} /></button>
              </>}
            </div>
          </div>
          {country && <div className="filter-bar">
            <button className="all-trips" onClick={reset}><X size={15} />All trips</button>
            {visits > 0 && <button onClick={() => navigate(`/app/country/${country.id}`)}>Country details <ChevronRight size={16} /></button>}
          </div>}
          {selected ? <>
            <MapTripCarousel trips={shown} selected={selected} onSelect={selectTrip} onOpen={album} onInteract={onInteract} interaction={interaction} />
            <div className="current details" aria-live="polite">
              <span className="sr-only">{selected.title}</span>
              <button onClick={() => focusCountry(selected.countryId)}>{selected.country}</button>
              {selected.companions.length > 0 && <span><Users size={16} />{selected.companions.join(", ")}</span>}
            </div>
            {(photos.length > 0 || note) && <section className="trip-extras" aria-label="Selected trip details">
              {photos.length > 0 && <div className="trip-photos">
                {photos.map(photo => <button key={photo.id} aria-label={`Open album for ${selected.title}`} onClick={() => album(selected)}>
                  <img src={photo.thumbnailUrl || photo.url} alt={photo.caption} />
                </button>)}
              </div>}
              {note && <button className="trip-note" onClick={() => album(selected)}><span className="trip-note-text">{note}</span></button>}
            </section>}
          </> : <p className="empty">{country ? `No saved trips in ${country.name} yet.` :
            hint ? "Tap a country to get started" : "Add a trip to start your travel journal."}</p>}
          <div className="actions">
            {selected && <button className="primary" onClick={() => ongoing ? navigate(`/app/trip/${selected.id}?capture=today`) : album(selected)}>
              {ongoing ? <><Camera size={20} />Add memory</> : <><Images size={20} />View album</>}
            </button>}
            <button className={selected ? "secondary" : "primary"} onClick={addTrip}>
              <Plus size={18} />{selected ? "Add another trip" : "Add trip"}
            </button>
          </div>
        </article>
      </div>
      <dialog ref={dialog} onClose={() => setPanel(null)} aria-labelledby="map-panel-title">
        <div className="row">
          <h2 id="map-panel-title">{panel === "City details" ? city?.city : panel}</h2>
          <button aria-label="Close" onClick={() => dialog.current?.close()}><X size={20} /></button>
        </div>
        {!panel ? null : panel === "Settings" ? <>
          <h3>Appearance</h3>
          <div className="styles">
            {(Object.keys(styles) as GlobeStyle[]).map(name => <button key={name} aria-pressed={style === name} onClick={() => {
              setStyle(name);
              savePreference(styleKey, name);
            }}>
              <img src={styles[name]} alt="" />{name}
            </button>)}
          </div>
          <h3>Location</h3>
          <div className="setting-row">
            <div>
              <span className="setting-label" id="location-label">Start at my location</span>
              <p className="setting-help" id="location-help">Checks your country once on opening. No tracking. Coordinates are not saved.</p>
            </div>
            <button className="toggle" role="switch" aria-checked={locationEnabled} aria-labelledby="location-label" aria-describedby="location-help" onClick={() => {
              onInteract();
              setLocationMessage("");
              savePreference(locationKey, String(!locationEnabled));
              setLocationEnabled(!locationEnabled);
            }}>
              <span className="toggle-track" /><span className="toggle-knob" />
            </button>
          </div>
          <p className="setting-status" role="status">{locationMessage}</p>
        </> : panel === "City details" ? city && <>
          <p className="visited-summary">{[city.region, getCountry(city.countryId)?.name].filter(Boolean).join(", ")} · {city.visitCount} {city.visitCount === 1 ? "visit" : "visits"} · {city.photoCount} photos</p>
          <div className="visited-list">
            {city.photos.slice(0, 4).map(photo => <button key={photo.id} onClick={() => navigate(`/app/memories/${photo.id}`)}>
              <img className="city-photo" src={photo.thumbnailUrl || photo.url} alt="" />
              <span>{photo.caption || "View photo"}</span>
            </button>)}
            {trips.filter(trip => city.tripIds.includes(trip.id)).map(trip => <button key={trip.id} onClick={() => album(trip)}>{trip.title}<ChevronRight size={17} /></button>)}
          </div>
          <button className="primary" onClick={() => navigate(`/app/country/${city.countryId}`)}>View memories</button>
        </> : <>
          {panel === "Search countries" && <input type="search" aria-label="Country name" placeholder="Search countries…" value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => {
            if (event.key === "Enter" && results[0]) {
              dialog.current?.close();
              focusCountry(results[0].id);
            }
          }} />}
          {panel === "Visited countries" && <p className="visited-summary">{score} of {worldTotal} countries visited{visitedCountries.length > score && ` · ${visitedCountries.length - score} other territories or regions`}</p>}
          {panel !== "Visited countries" && <button onClick={() => { setQuery(""); setPanel(panel === "Bucket list" ? "Search countries" : "Bucket list"); }}>
            {panel === "Bucket list" ? <><Search size={18} />All countries</> : <><Bookmark size={18} />Bucket list</>}
          </button>}
          <div className="visited-list" key={panel + query}>
            {results.map(item => <button key={item.id} onClick={() => { dialog.current?.close(); focusCountry(item.id); }}>
              <span className="visited-name">{item.flag} {item.name}</span>
              {visited.has(item.id) && <span className="visited-count">{visited.get(item.id)} {visited.get(item.id) === 1 ? "visit" : "visits"}</span>}
            </button>)}
            {!results.length && <p className="visited-empty">{panel === "Visited countries" ? "No visited countries yet." : panel === "Bucket list" ? "Use the bookmark on a country to add it to your list." : "No countries found."}</p>}
          </div>
        </>}
      </dialog>
    </div>
  );
}
