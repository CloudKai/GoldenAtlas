import { useState } from "react";
import { Camera, ChevronDown, Folder, FolderOpen, Image as ImageIcon, MapPin, Play, Plus, Trash2, X } from "lucide-react";
import type { MemoryPhoto, Trip } from "../types/domain";
import { setCoverPhoto } from "../lib/trip-extras";
import { addDays, addDayToTrip, addPlaceToDay, canRemoveLastDay, dayFolders, movePhotoToDay, removeLastDay, routeLabel, toggleDayPlace, todayISO, updateDay, updatePhoto, type DayFolder } from "../lib/trip-days";

interface TripDaysProps {
  /** The draft while editing, otherwise the saved trip. */
  trip: Trip;
  editing: boolean;
  captureDate?: string;
  busy: boolean;
  onChange: (next: Trip) => void;
  onAddPhotos: (files: File[], date: string) => void;
  /** Outside edit mode, adding a day saves the longer trip straight away. */
  onAddDayNow: () => void;
  onOpenPhoto: (photoId: string) => void;
  onPlayDay?: (date: string) => void;
}

const inputStyle = { borderColor: "var(--border)", color: "var(--foreground)" } as const;
const labelStyle = { color: "var(--muted-foreground)" } as const;

const dayLabel = (date: string) => new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
const countLabel = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/** A small input that adds a new place to the trip and to one day. */
function AddPlaceInput({ onAdd }: { onAdd: (name: string) => void }) {
  const [text, setText] = useState("");
  const submit = () => { if (text.trim()) { onAdd(text); setText(""); } };
  return (
    <div className="flex gap-2">
      <input
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); submit(); } }}
        maxLength={180}
        placeholder="Add a place you visited"
        aria-label="Add a place you visited this day"
        className="h-11 min-w-0 flex-1 rounded-xl border bg-transparent px-3 text-sm"
        style={inputStyle}
      />
      <button type="button" onClick={submit} disabled={!text.trim()} className="flex h-11 w-11 items-center justify-center rounded-xl disabled:opacity-40" style={{ background: "var(--gold-light)", color: "var(--ink)" }} aria-label="Add place">
        <Plus size={16} />
      </button>
    </div>
  );
}

export function TripDays({ trip, editing, captureDate, busy, onChange, onAddPhotos, onAddDayNow, onOpenPhoto, onPlayDay }: TripDaysProps) {
  const { days, otherPhotos, truncated } = dayFolders(trip);
  const today = todayISO();
  const [open, setOpen] = useState<Set<string>>(() => {
    const initial = days.find(day => day.date === today) ?? days[0];
    return new Set(initial ? [initial.date] : []);
  });
  const toggle = (key: string) => setOpen((current) => {
    const next = new Set(current);
    if (!next.delete(key)) next.add(key);
    return next;
  });

  const addDay = () => {
    const newDate = addDays(trip.endDate, 1);
    setOpen((current) => new Set(current).add(newDate));
    if (editing) onChange(addDayToTrip(trip));
    else onAddDayNow();
  };

  const moveTargets = (photo: MemoryPhoto) => (
    <select
      value={days.some((day) => day.date === photo.date) ? photo.date : ""}
      onChange={(event) => event.target.value && onChange(movePhotoToDay(trip, photo.id, event.target.value))}
      aria-label={`Move ${photo.caption || "photo"} to another day`}
      className="h-11 w-full rounded-lg border bg-transparent px-2 text-xs"
      style={inputStyle}
    >
      {!days.some((day) => day.date === photo.date) && <option value="">Choose a day…</option>}
      {days.map((day) => <option key={day.date} value={day.date}>Day {day.number} · {dayLabel(day.date)}</option>)}
    </select>
  );

  const editablePhotos = (photos: MemoryPhoto[]) => (
    <ul className="space-y-3">
      {photos.map((photo) => (
        <li key={photo.id} className="flex gap-3">
          <button type="button" disabled={busy} onClick={() => onOpenPhoto(photo.id)} className="h-16 w-16 flex-shrink-0 overflow-hidden rounded-lg" aria-label={`Open ${photo.caption || "photo"}`}>
            <img src={photo.thumbnailUrl || photo.url} alt="" className="h-full w-full object-cover" />
          </button>
          <div className="min-w-0 flex-1 space-y-1.5">
            <input
              value={photo.caption}
              onChange={(event) => onChange(updatePhoto(trip, photo.id, { caption: event.target.value }))}
              maxLength={2000}
              placeholder="Add a caption"
              aria-label="Photo caption"
              className="h-11 w-full rounded-lg border bg-transparent px-2 text-sm"
              style={inputStyle}
            />
            {moveTargets(photo)}
            {trip.photos[0]?.id === photo.id
              ? <p className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: "var(--gold)" }}><ImageIcon size={13} /> Trip cover</p>
              : (
                <button type="button" onClick={() => onChange(setCoverPhoto(trip, photo.id))} className="flex min-h-11 items-center gap-1.5 text-xs font-semibold" style={{ color: "var(--muted-foreground)" }} aria-label={`Use ${photo.caption || "this photo"} as the trip cover`}>
                  <ImageIcon size={13} /> Make cover
                </button>
              )}
          </div>
          <button
            type="button"
            onClick={() => onChange({ ...trip, photos: trip.photos.filter((item) => item.id !== photo.id) })}
            className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full"
            style={{ background: "var(--muted)" }}
            aria-label={`Remove ${photo.caption || "photo"}`}
          >
            <X size={15} />
          </button>
        </li>
      ))}
    </ul>
  );

  const readOnlyPhotos = (photos: MemoryPhoto[]) => (
    <ul className="grid grid-cols-3 gap-2">
      {photos.map((photo) => (
        <li key={photo.id}>
          <button type="button" onClick={() => onOpenPhoto(photo.id)} className="block aspect-square w-full overflow-hidden rounded-lg" aria-label={`Open ${photo.caption || "photo"}`}>
            <img src={photo.thumbnailUrl || photo.url} alt={photo.caption} className="h-full w-full object-cover" />
          </button>
          {photo.caption && <p className="mt-1 line-clamp-2 text-[11px] leading-snug" style={labelStyle}>{photo.caption}</p>}
        </li>
      ))}
    </ul>
  );

  const addPhotosButton = (date: string) => (
    <label className="flex h-11 focus-within:outline cursor-pointer items-center justify-center gap-2 rounded-xl text-sm font-semibold" style={{ background: "var(--gold-light)", color: "var(--ink)" }}>
      <Camera size={16} /> Add photos to this day
      <input
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        disabled={busy}
        onChange={(event) => { onAddPhotos([...(event.target.files ?? [])], date); event.target.value = ""; }}
      />
    </label>
  );

  const folderHeader = (key: string, isOpen: boolean, title: string, subtitle: string, photos: MemoryPhoto[]) => (
    <button
      type="button"
      onClick={() => toggle(key)}
      aria-expanded={isOpen}
      className="flex min-h-14 w-full items-center gap-3 p-3 text-left"
    >
      <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl" style={{ background: "var(--gold-light)", color: "var(--ink)" }}>
        {isOpen ? <FolderOpen size={19} /> : <Folder size={19} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{title}</span>
        <span className="block truncate text-xs" style={labelStyle}>{subtitle}</span>
      </span>
      {!isOpen && photos.length > 0 && (
        <span className="flex -space-x-2" aria-hidden>
          {photos.slice(0, 3).map((photo) => <img key={photo.id} src={photo.thumbnailUrl || photo.url} alt="" className="h-8 w-8 rounded-full border-2 object-cover" style={{ borderColor: "var(--card)" }} />)}
        </span>
      )}
      <ChevronDown size={18} style={{ ...labelStyle, transform: isOpen ? "rotate(180deg)" : undefined }} />
    </button>
  );

  const diary = (day: DayFolder) => (
    <div>
      <label className="block text-sm font-medium" htmlFor={`diary-${day.date}`}>
        {day.date > today ? "Plan for the day" : "Diary"}
      </label>
      <textarea
        id={`diary-${day.date}`}
        value={day.notes}
        onChange={event => onChange(updateDay(trip, day.date, { notes: event.target.value }))}
        maxLength={20000}
        rows={captureDate ? 7 : 5}
        placeholder={day.date > today ? "What do you want to do, see, or eat?" : "What happened today?"}
        className="trip-input"
      />
    </div>
  );

  const renderDay = (day: DayFolder) => {
    const isOpen = open.has(day.date);
    const planning = day.date > today;
    const subtitle = [dayLabel(day.date), countLabel(day.photos.length, "photo"), day.places.length ? countLabel(day.places.length, "place") : "", day.notes.trim() ? (planning ? "plan" : "diary") : ""].filter(Boolean).join(" · ");
    const placeOptions = [...new Set([...trip.places, ...day.places].map((name) => name.trim()).filter(Boolean))];
    return (
      <div key={day.date} className="overflow-hidden rounded-2xl" style={{ background: "var(--card)" }}>
        {folderHeader(day.date, isOpen, `Day ${day.number}${day.title ? ` · ${day.title}` : ""}`, subtitle, day.photos)}
        {isOpen && (
          <div className="space-y-3 border-t p-3" style={{ borderColor: "var(--border)" }}>
            {editing ? (
              <>
                <label className="block text-xs" style={labelStyle}>
                  Title (optional)
                  <input
                    value={day.title}
                    onChange={(event) => onChange(updateDay(trip, day.date, { title: event.target.value }))}
                    maxLength={120}
                    placeholder="e.g. Temples and tea"
                    className="mt-1 h-11 w-full rounded-xl border bg-transparent px-3 text-sm"
                    style={inputStyle}
                  />
                </label>
                {diary(day)}
                <div>
                  <p className="mb-1.5 text-xs" style={labelStyle}>Places that day. Tap them in the order you went.</p>
                  {placeOptions.length > 0 && (
                    <div className="mb-2 flex flex-wrap gap-2">
                      {placeOptions.map((name) => {
                        const position = day.places.findIndex((place) => place.toLowerCase() === name.toLowerCase());
                        const on = position >= 0;
                        return (
                          <button
                            key={name}
                            type="button"
                            aria-pressed={on}
                            onClick={() => onChange(toggleDayPlace(trip, day.date, name))}
                            className="flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold"
                            style={{ borderColor: on ? "var(--gold)" : "var(--border)", background: on ? "var(--gold-light)" : "transparent", color: "var(--foreground)" }}
                          >
                            <MapPin size={12} style={{ color: on ? "var(--gold)" : "var(--muted-foreground)" }} />
                            {on ? `${position + 1}. ` : ""}{name}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <AddPlaceInput onAdd={(name) => onChange(addPlaceToDay(trip, day.date, name))} />
                </div>
                {day.photos.length > 0 && editablePhotos(day.photos)}
                {addPhotosButton(day.date)}
              </>
            ) : (
              <>
                {day.places.length > 0 && <p className="flex items-start gap-2 text-sm font-medium"><MapPin size={15} className="mt-0.5 flex-shrink-0" style={{ color: "var(--gold)" }} /><span>{routeLabel(day.places)}</span></p>}
                {day.notes.trim()
                  ? <p className="whitespace-pre-wrap text-sm leading-6">{day.notes}</p>
                  : <p className="text-sm" style={labelStyle}>{planning ? "No plan for this day yet. Tap Edit to add one." : "No diary for this day yet. Tap Edit to write one."}</p>}
                {day.photos.length > 0 && readOnlyPhotos(day.photos)}
                {day.photos.length > 0 && onPlayDay && (
                  <button type="button" onClick={() => onPlayDay(day.date)} className="flex h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold" style={{ background: "var(--gold-light)", color: "var(--ink)" }}>
                    <Play size={14} fill="currentColor" /> Play this day
                  </button>
                )}
              </>
            )}
          </div>
        )}
      </div>
    );
  };

  if (captureDate) {
    const day = days.find(item => item.date === captureDate);
    if (!day) return null;
    return (
      <section className="space-y-4 mx-auto max-w-xl">
        {diary(day)}
        <div className="grid grid-cols-3 gap-2">
          {day.photos.map(photo => (
            <img key={photo.id} src={photo.thumbnailUrl || photo.url} alt={photo.caption}
              className="aspect-square w-full rounded-xl object-cover" />
          ))}
        </div>
        {addPhotosButton(day.date)}
      </section>
    );
  }

  return (
    <section className="mt-6" aria-label="Days">
      <div className="mb-3 flex items-center justify-between">
        <h2>Days · {days.length}{truncated ? "+" : ""}</h2>
        <span className="text-xs" style={labelStyle}>{countLabel(trip.photos.length, "photo")}</span>
      </div>

      <div className="space-y-3">
        {days.map(renderDay)}

        {otherPhotos.length > 0 && (
          <div className="overflow-hidden rounded-2xl" style={{ background: "var(--card)" }}>
            {folderHeader("other", open.has("other"), "Other dates", `${countLabel(otherPhotos.length, "photo")} outside this trip’s dates`, otherPhotos)}
            {open.has("other") && (
              <div className="border-t p-3" style={{ borderColor: "var(--border)" }}>
                {editing ? editablePhotos(otherPhotos) : readOnlyPhotos(otherPhotos)}
              </div>
            )}
          </div>
        )}
      </div>

      {truncated && <p className="mt-3 text-xs" style={labelStyle}>Very long trips show their first {days.length} days here.</p>}

      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={addDay}
          disabled={busy}
          className="flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl border font-semibold disabled:opacity-50"
          style={{ borderColor: "var(--line)", color: "var(--ink)" }}
        >
          <Plus size={17} /> Add another day
        </button>
        {editing && canRemoveLastDay(trip) && (
          <button
            type="button"
            onClick={() => onChange(removeLastDay(trip))}
            className="flex h-12 items-center justify-center gap-2 rounded-xl border px-4 text-sm font-semibold"
            style={inputStyle}
            aria-label="Remove the last day"
          >
            <Trash2 size={16} /> Last day
          </button>
        )}
      </div>
    </section>
  );
}
