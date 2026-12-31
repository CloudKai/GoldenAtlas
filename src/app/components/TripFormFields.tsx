import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown, ChevronRight, Plus, X } from "lucide-react";
import { CITY_OPTIONS } from "../data/city-visits";
import { getCountry, searchCountries } from "../data/countries";
import { todayISO } from "../lib/trip-days";
import type { Trip } from "../types/domain";
import { CompanionsField, ExpenseField } from "./TripExtras";
import "./trip-editor.css";

export type TripFormValue = Pick<Trip, "title" | "countryId" | "startDate" | "endDate" | "companions" | "places" | "mood" | "journal" | "expense" | "rating" | "favouriteMemory">;

interface TripFormFieldsProps {
  value: TripFormValue;
  onChange: (patch: Partial<TripFormValue>) => void;
  onSelectCountry?: () => void;
  cover?: ReactNode;
  children?: ReactNode;
  disabled?: boolean;
}

const moods = [
  ["", "No mood"], ["🌸", "Spring"], ["🏔️", "Adventurous"], ["🌊", "Relaxed"],
  ["🥰", "Happy"], ["✨", "Magical"], ["🍜", "Foodie"], ["🍂", "Cozy"],
  ["🎉", "Celebratory"], ["🧭", "Curious"], ["😊", "Cheerful"], ["🌿", "Peaceful"],
  ["🏮", "Festive"], ["🍋", "Fresh"], ["🌅", "Dreamy"], ["🗽", "Urban"], ["💛", "Grateful"], ["🍷", "Indulgent"],
];

export function TripFormFields({ value, onChange, onSelectCountry, cover, children, disabled }: TripFormFieldsProps) {
  const country = getCountry(value.countryId);
  const [expanded, setExpanded] = useState(false);
  const details = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const panel = details.current!;
    const desktop = window.matchMedia("(min-width: 760px)");
    const sync = () => {
      if (panel.open) panel.close();
      if (!expanded) return;
      if (desktop.matches) panel.open = true;
      else panel.showModal();
    };
    sync();
    desktop.addEventListener("change", sync);
    return () => desktop.removeEventListener("change", sync);
  }, [expanded]);

  return (
    <fieldset disabled={disabled} className={`trip-fields ${expanded ? "expanded" : ""}`}>
      <div className="trip-basics">
        <div>
          <span>Destination</span>
          <button type="button" className="trip-input" onClick={onSelectCountry} disabled={!onSelectCountry}>
            {country ? `${country.flag} ${country.name}` : "Select a country…"}
            {onSelectCountry && <ChevronRight size={18} />}
          </button>
        </div>
        <label>Trip name
          <input className="trip-input" value={value.title} placeholder="e.g. Tokyo & Kyoto"
            onChange={event => onChange({ title: event.target.value })} />
        </label>
        <div className="trip-dates">
          <label>Start date
            <input className="trip-input" id="trip-start-date" type="date" value={value.startDate}
              onChange={event => onChange({ startDate: event.target.value })} />
          </label>
          <label>End date
            <input className="trip-input" id="trip-end-date" type="date" value={value.endDate}
              onChange={event => onChange({ endDate: event.target.value })} />
          </label>
        </div>
        {cover}
        <button type="button" className="trip-more" aria-expanded={expanded} aria-controls="trip-details"
          onClick={() => setExpanded(!expanded)}>
          More details <ChevronDown size={18} />
        </button>
      </div>
      <dialog id="trip-details" ref={details} aria-labelledby="details-title"
        onCancel={event => { event.preventDefault(); setExpanded(false); }}>
        <div className="trip-details-body">
          <div className="trip-details-head">
            <h2 id="details-title">Trip details</h2>
            <button type="button" aria-label="Close details" onClick={() => setExpanded(false)}><X size={20} /></button>
          </div>
          <CompanionsField value={value.companions} onChange={companions => onChange({ companions })} />
          {children}
          <div className="trip-dates">
            <label>Mood
              <select className="trip-input" value={value.mood} onChange={event => onChange({ mood: event.target.value })}>
                {!moods.some(([emoji]) => emoji === value.mood) && <option>{value.mood}</option>}
                {moods.map(([emoji, name]) => <option key={emoji} value={emoji}>{emoji} {name}</option>)}
              </select>
            </label>
            <label>Rating
              <select className="trip-input" value={value.rating} onChange={event => onChange({ rating: Number(event.target.value) })}>
                {[1, 2, 3, 4, 5].map(rating => <option key={rating} value={rating}>{rating} stars</option>)}
              </select>
            </label>
          </div>
          <label>Trip highlight
            <input className="trip-input" value={value.favouriteMemory ?? ""} maxLength={5000}
              onChange={event => onChange({ favouriteMemory: event.target.value })} />
          </label>
          <ExpenseField value={value.expense} onChange={expense => onChange({ expense })}
            defaultCurrency={country?.currency} planned={value.startDate > todayISO()} />
          <label>Journal
            <textarea className="trip-input" value={value.journal} rows={5} onChange={event => onChange({ journal: event.target.value })} />
          </label>
        </div>
        <button type="button" className="trip-primary trip-done" onClick={() => setExpanded(false)}>Done</button>
      </dialog>
    </fieldset>
  );
}

interface CountryPickerProps {
  countryId: string;
  onSelect: (id: string) => void;
  onClose: () => void;
}

export function TripCountryPicker({ countryId, onSelect, onClose }: CountryPickerProps) {
  const [search, setSearch] = useState("");
  const picker = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const panel = picker.current!;
    panel.showModal();
    return () => panel.close();
  }, []);
  const countries = searchCountries(search);
  return (
    <dialog ref={picker} className="trip-picker" aria-labelledby="picker-title" onCancel={onClose}>
      <div className="trip-details-head">
        <h2 id="picker-title">Select country</h2>
        <button type="button" onClick={onClose} aria-label="Back to trip form"><X size={20} /></button>
      </div>
      <input className="trip-input" autoFocus value={search} placeholder="Search countries and territories…"
        onChange={event => setSearch(event.target.value)} />
      <div className="overflow-y-auto">
        {!countries.length && <p className="py-5">No matching country or territory. Try another spelling.</p>}
        {countries.map(country => (
          <button key={country.id} type="button" className="flex w-full items-center gap-3 py-3 text-left"
            onClick={() => onSelect(country.id)}>
            {country.flag} {country.name}{!country.countsTowardTotal && " · territory or region"}
            {country.id === countryId && <Check size={18} />}
          </button>
        ))}
      </div>
    </dialog>
  );
}

interface PlacesFieldProps {
  countryId: string;
  selectedCityIds: string[];
  customPlaces: string[];
  onChange: (selectedCityIds: string[], customPlaces: string[]) => void;
}

export function TripPlacesField({ countryId, selectedCityIds, customPlaces, onChange }: PlacesFieldProps) {
  const [search, setSearch] = useState("");
  const query = search.trim().slice(0, 120);
  const cities = CITY_OPTIONS.filter(city => city.countryId === countryId);
  const selected = cities.filter(city => selectedCityIds.includes(city.id));
  const options = cities.filter(city => !selectedCityIds.includes(city.id) && city.city.toLowerCase().includes(query.toLowerCase()));
  const known = [...customPlaces, ...cities.map(city => city.city)].some(name => name.toLowerCase() === query.toLowerCase());
  const add = (id?: string) => {
    if (id) onChange([...selectedCityIds, id], customPlaces);
    else if (query && !known) onChange(selectedCityIds, [...customPlaces, query]);
    setSearch("");
  };
  return (
    <div>
      <label htmlFor="trip-place">Places visited</label>
      <div className="flex flex-wrap gap-2">
        {selected.map(city => (
          <button type="button" className="trip-place" key={city.id} aria-label={`Remove ${city.city}`}
            onClick={() => onChange(selectedCityIds.filter(id => id !== city.id), customPlaces)}>{city.city}<X size={14} /></button>
        ))}
        {customPlaces.map(place => (
          <button type="button" className="trip-place" key={place} aria-label={`Remove ${place}`}
            onClick={() => onChange(selectedCityIds, customPlaces.filter(name => name !== place))}>{place}<X size={14} /></button>
        ))}
      </div>
      <input className="trip-input" id="trip-place" disabled={!countryId} value={search} maxLength={120}
        placeholder={countryId ? "Add a city or place" : "Select a country first"} aria-label="Add a city or region"
        onChange={event => setSearch(event.target.value)}
        onKeyDown={event => {
          if (event.key === "Enter") {
            event.preventDefault();
            add(options[0]?.id);
          }
        }} />
      {query && <div className="max-h-44 overflow-y-auto">
        {options.map(city => (
          <button type="button" key={city.id} className="flex items-center gap-2 w-full text-left"
            onClick={() => add(city.id)}><Plus size={16} />{city.city}{city.region && ` · ${city.region}`}</button>
        ))}
        {!known && <button type="button" onClick={() => add()}>Add “{query}”</button>}
      </div>}
    </div>
  );
}
