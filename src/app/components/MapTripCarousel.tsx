import { useLayoutEffect, useRef } from "react";
import { Image } from "lucide-react";
import type { Trip } from "../types/domain";
import { tripStatus } from "../lib/trip-days";

const dates = new Intl.DateTimeFormat("en-GB", {
  day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
});

export function MapTripCarousel({ trips, selected, onSelect, onOpen, onInteract, interaction }: {
  trips: Trip[];
  selected: Trip;
  onSelect: (trip: Trip) => void;
  onOpen: (trip: Trip) => void;
  onInteract: () => void;
  interaction: { current: number };
}) {
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; left: number } | null>(null);
  const manual = useRef<number | undefined>(undefined);
  const timer = useRef<number | undefined>(undefined);

  useLayoutEffect(() => {
    const row = track.current!;
    const center = () => {
      const card = row.querySelector<HTMLElement>(".selected");
      if (!card) return;
      manual.current = undefined;
      row.classList.remove("dragging");
      row.scrollTo({
        left: card.offsetLeft + (card.offsetWidth - row.clientWidth) / 2,
        behavior: "instant",
      });
    };
    center();
    const observer = new ResizeObserver(center);
    observer.observe(row);
    return () => observer.disconnect();
  }, [selected.id, trips.length]);

  useLayoutEffect(() => {
    const row = track.current!;
    const wheel = (event: WheelEvent) => {
      if (trips.length < 2 || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      onInteract();
      manual.current = interaction.current;
      row.classList.add("dragging");
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      row.scrollLeft += delta * (event.deltaMode === 1 ? 16 : 1);
      settle(row);
    };
    row.addEventListener("wheel", wheel, { passive: false });
    return () => {
      row.removeEventListener("wheel", wheel);
    };
  });

  useLayoutEffect(() => () => clearTimeout(timer.current), [selected.id, trips.length]);

  function settle(row: HTMLDivElement) {
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      row.classList.remove("dragging");
      if (manual.current !== interaction.current || drag.current) return;
      manual.current = undefined;
      const middle = row.scrollLeft + row.clientWidth / 2;
      const cards = Array.from(row.children) as HTMLElement[];
      const distance = (card: HTMLElement) => Math.abs(card.offsetLeft + card.offsetWidth / 2 - middle);
      const nearest = cards.reduce((a, b) => distance(a) < distance(b) ? a : b);
      const next = trips[cards.indexOf(nearest)];
      if (next && next.id !== selected.id) onSelect(next);
    }, 140);
  }

  return (
    <div role="region" aria-roledescription="carousel" aria-label="Saved trips">
      <div
        className="track"
        ref={track}
        onPointerDown={(event) => {
          onInteract();
          manual.current = interaction.current;
          drag.current = null;
          if (event.pointerType === "mouse" && event.button === 0 && trips.length > 1) {
            drag.current = { x: event.clientX, left: event.currentTarget.scrollLeft };
          }
        }}
        onPointerMove={(event) => {
          if (!drag.current || !event.buttons || manual.current !== interaction.current) return;
          const row = event.currentTarget;
          const distance = drag.current.x - event.clientX;
          if (!row.hasPointerCapture(event.pointerId)) {
            if (Math.abs(distance) < 5) return;
            row.setPointerCapture(event.pointerId);
            row.classList.add("dragging");
          }
          row.scrollLeft = drag.current.left + distance;
        }}
        onPointerUp={(event) => {
          drag.current = null;
          event.currentTarget.classList.remove("dragging");
          if (manual.current === interaction.current) settle(event.currentTarget);
        }}
        onPointerCancel={(event) => {
          drag.current = null;
          event.currentTarget.classList.remove("dragging");
        }}
        onScroll={(event) => {
          if (manual.current === interaction.current && !drag.current) settle(event.currentTarget);
        }}
        onKeyDown={(event) => {
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          event.preventDefault();
          const next = trips[trips.indexOf(selected) + (event.key === "ArrowLeft" ? -1 : 1)];
          if (next) {
            onSelect(next);
            (event.currentTarget.children[trips.indexOf(next)] as HTMLElement).focus();
          }
        }}
      >
        {trips.map((trip) => {
          const range = dates.formatRange(new Date(trip.startDate), new Date(trip.endDate));
          const cover = trip.coverImage || trip.photos[0]?.url;
          const count = trip.photos.length;
          return (
            <button
              key={trip.id}
              className={trip === selected ? "card selected" : "card"}
              aria-current={trip === selected}
              aria-label={`Open album for ${trip.title}, ${trip.country}, ${range}`}
              onClick={() => onOpen(trip)}
            >
              <span className="card-fallback" />
              {cover && <img src={cover} alt="" draggable={false} onError={event => { event.currentTarget.hidden = true; }} />}
              <span className="card-shade" />
              <span className="card-top">
                <span className="card-dates">{range}</span>
                <span className="card-mood" aria-hidden="true">{trip.mood}</span>
              </span>
              <span className="card-bottom">
                <span className="card-name">{trip.title}</span>
                <span className="card-photos">
                  {tripStatus(trip) === "upcoming" ? "Upcoming" : <><Image size={13} />{count} {count === 1 ? "photo" : "photos"}</>}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
