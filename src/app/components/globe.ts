import { geoArea, geoContains, geoDistance, geoGraticule, geoInterpolate, geoOrthographic, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import { countryName, resolveCountryId } from "../data/countries";
import { anchors } from "../data/globe-anchors";
import { topology } from "../data/globe-topology";

export interface GlobeProps {
  visitedIds: string[];
  plannedIds?: string[];
  bucketListIds?: string[];
  styleName: "Atlas" | "Earth" | "Night";
  cityMarkers?: Array<{ id: string; city: string; latitude: number; longitude: number }>;
  onCountryClick(id: string, name: string): void;
  onCityClick?(id: string): void;
  onInteract?(): void;
}

type Point = [number, number];
const countries = feature(topology, topology.objects.countries).features;
const areas = new Map(countries.map(f => [String(f.id), geoArea(f)]));
const grid = geoGraticule().step([15, 15])();
const radians = Math.PI / 180;
const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x));

function locate(longitude: number, latitude: number) {
  if (!(Math.abs(longitude) <= 180 && Math.abs(latitude) <= 90)) return null;
  const country = countries.find(f => geoContains(f, [longitude, latitude]));
  return country ? String(country.id) : null;
}

export function mountGlobe(canvas: HTMLCanvasElement, initial: GlobeProps) {
  const c = canvas.getContext("2d")!;
  const projection = geoOrthographic().precision(.35).translate([0, 0]);
  const path = geoPath(projection, c);
  const texture = new Image();
  const bitmap = document.createElement("canvas");
  const ctx = bitmap.getContext("2d")!;
  let pixels: Uint8ClampedArray | undefined;
  let props = initial;
  let selected: string | null = null;
  let center: Point = [135, 35];
  let scale = 1;
  let w = 0, h = 0, r = 0;
  let frame = 0, animation = 0;
  const visible = (point: Point) => geoDistance(center, point) < Math.PI / 2;
  const pointers = new Map<number, Point>();
  const markers = new Map<string, Point>();

  function refresh() {
    if (!frame) frame = requestAnimationFrame(draw);
  }

  function loadEarth() {
    if (texture.src) return;
    texture.onload = () => {
      bitmap.width = texture.width;
      bitmap.height = texture.height;
      ctx.drawImage(texture, 0, 0);
      pixels = ctx.getImageData(0, 0, texture.width, texture.height).data;
      refresh();
    };
    texture.src = new URL("../data/globe-earth.jpg", import.meta.url).href;
  }

  function earth() {
    if (!pixels) return;
    // Inverse orthographic sampling of the equirectangular texture.
    const limit = pointers.size || animation ? 480 : 1440;
    const size = Math.min(limit, Math.ceil(2 * r * devicePixelRatio));
    if (bitmap.width !== size) bitmap.width = bitmap.height = size;
    const image = ctx.createImageData(size, size);
    const lat = center[1] * radians;
    const sin = Math.sin(lat), cos = Math.cos(lat);
    const width = texture.width, height = texture.height;
    for (let j = 0; j < size; j++) {
      const y = 1 - (2 * j + 1) / size;
      for (let i = 0; i < size; i++) {
        const x = (2 * i + 1) / size - 1;
        const z2 = 1 - x*x - y*y;
        if (z2 < 0) continue;
        const z = Math.sqrt(z2);
        const lon = Math.atan2(x, z*cos - y*sin) / radians + center[0];
        const row = Math.acos(clamp(y*cos + z*sin, -1, 1)) * height / Math.PI;
        const col = ((lon + 540) % 360) * width / 360;
        const offset = 4 * (Math.min(height-1, Math.floor(row)) * width + Math.floor(col));
        const dst = 4 * (j * size + i);
        image.data[dst] = pixels[offset];
        image.data[dst+1] = pixels[offset+1];
        image.data[dst+2] = pixels[offset+2];
        image.data[dst+3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
    c.drawImage(bitmap, -r, -r, 2*r, 2*r);
  }

  function gradient(x: number, y: number, radius: number, stops: Array<[number, string]>) {
    const g = c.createRadialGradient(x*r, y*r, 0, x*r, y*r, radius*r);
    for (const [at, color] of stops) g.addColorStop(at, color);
    return g;
  }

  function dot(x: number, y: number, radius: number, color: string) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, radius, 0, Math.PI*2);
    c.fill();
    c.strokeStyle = "#fff9ea";
    c.lineWidth = 1.6;
    c.stroke();
  }

  function label(id: string) {
    const point = anchors[id];
    if (!visible(point)) return;
    const [x, y] = projection(point)!;
    if (Math.abs(x) > w/2 || Math.abs(y) > h/2) return;
    const name = countryName(id);
    c.font = "600 14px system-ui, sans-serif";
    const width = Math.min(w - 12, c.measureText(name).width + 30);
    const left = clamp(x - width/2, 6-w/2, w/2-width-6);
    const top = y < 60-h/2 ? y+20 : y-54;
    c.strokeStyle = "#103e3b";
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x, top+17);
    c.stroke();
    dot(x, y, 5, "#103e3b");
    c.save();
    c.shadowColor = "#00282145";
    c.shadowBlur = 10;
    c.shadowOffsetY = 4;
    c.beginPath();
    c.roundRect(left, top, width, 34, 17);
    c.fill();
    c.restore();
    c.fillStyle = "#fffdf5";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(name, left+width/2, top+17, width-20);
  }

  function draw() {
    frame = 0;
    if (w < 32 || h < 32) return;
    r = Math.min(w, h) * .47 * scale;
    const night = props.styleName === "Night";
    projection.scale(r).rotate([-center[0], -center[1]]);
    c.setTransform(canvas.width/w, 0, 0, canvas.height/h, canvas.width/2, canvas.height/2);
    c.clearRect(-w/2, -h/2, w, h);
    c.save();
    c.beginPath();
    c.arc(0, 0, r, 0, Math.PI*2);
    c.shadowColor = "#113a3940";
    c.shadowOffsetY = r*.045;
    c.shadowBlur = r*.09;
    c.fillStyle = gradient(-.35, -.45, 1.6, night ?
      [[0,"#284463"],[.6,"#10243d"],[1,"#071425"]] :
      [[0,"#aadbd9"],[.55,"#67b5bf"],[1,"#247b92"]]);
    c.fill();
    c.clip();
    c.shadowColor = "transparent";
    if (props.styleName === "Earth") earth();
    c.beginPath();
    path(grid);
    c.strokeStyle = night ? "#92cfea38" : "#f4fffe57";
    c.lineWidth = .65;
    c.stroke();
    c.lineJoin = "round";
    for (const f of countries) {
      const id = String(f.id);
      const visited = props.visitedIds.includes(id);
      const active = selected === id;
      const planned = props.plannedIds?.includes(id);
      const saved = props.bucketListIds?.includes(id);
      c.beginPath();
      path(f);
      if (props.styleName !== "Earth" || visited || active) {
        c.fillStyle = visited ? "#edb94f" : active ? "#2b9389" : night ? "#37566a" : "#fff9e9";
        c.fill();
      }
      c.strokeStyle = active ? "#07574f" : planned ? "#397091" : saved ? "#ad6363" :
        visited ? "#a16a25" : night ? "#6e95a1" : props.styleName === "Earth" ? "#fffde784" : "#719b98";
      c.lineWidth = active ? 2 : planned || saved ? 1.4 : visited ? 1 : .62;
      c.setLineDash(planned && !active ? [4, 2] : []);
      c.stroke();
    }
    c.fillStyle = gradient(-.4, -.5, 1.65, [[0,"#ffffff28"],[.46,"#ffffff00"],[.82,"#04334e30"],[1,"#00263477"]]);
    c.fillRect(-r,-r,2*r,2*r);
    c.fillStyle = gradient(0, 0, 1, [[0,"#134e5700"],[.85,"#134e5700"],[.98,"#00354437"],[1,"#d9fff270"]]);
    c.fillRect(-r,-r,2*r,2*r);
    c.restore();
    markers.clear();
    for (const [id, point] of Object.entries(anchors)) {
      if (!visible(point)) continue;
      const area = areas.get(id) ?? 0;
      if (area * r * r > 8) continue;
      const projected = projection(point)!;
      markers.set(id, projected);
      const visited = props.visitedIds.includes(id);
      dot(...projected, visited ? 3.5 : 2, visited ? "#edb94f" : "#187166");
    }
    if (selected) label(selected);
    for (const city of props.cityMarkers ?? []) {
      const point: Point = [city.longitude, city.latitude];
      if (visible(point)) dot(...projection(point)!, 5, "#187166");
    }
  }

  const resize = new ResizeObserver(() => {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = Math.round(w * devicePixelRatio);
    canvas.height = Math.round(h * devicePixelRatio);
    refresh();
  });
  resize.observe(canvas);

  function update(next: GlobeProps) {
    props = next;
    if (props.styleName === "Earth") loadEarth();
    refresh();
  }

  function zoom(factor: number) {
    scale = clamp(scale * factor, .65, 4);
    refresh();
  }

  function stop() {
    cancelAnimationFrame(animation);
    animation = 0;
  }

  function select(id: string | null) {
    selected = id;
    canvas.setAttribute("aria-label", (id ? countryName(id) + " selected. " : "World globe. ") +
      "Arrow keys rotate, plus and minus zoom, Enter selects the country at the center.");
    refresh();
  }

  function focusCountry(code: string) {
    const id = resolveCountryId(code);
    const target = anchors[id];
    if (!target) return;
    stop();
    select(id);
    const travel = geoInterpolate(center, target);
    const start = performance.now();
    function move(time: number) {
      const t = matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : clamp((time-start)/550, 0, 1);
      center = travel(1-(1-t)**3);
      refresh();
      animation = t < 1 ? requestAnimationFrame(move) : 0;
    }
    move(start);
  }

  function pick(point: Point, screen: Point) {
    let id = locate(...point);
    let nearest = 7;
    for (const [code, [x, y]] of markers) {
      const distance = Math.hypot(screen[0]-x, screen[1]-y);
      if (distance < nearest) {
        id = code;
        nearest = distance;
      }
    }
    if (!id) return;
    focusCountry(id);
    props.onCountryClick(id, countryName(id));
  }

  function rotate(dx: number, dy: number) {
    center = [(center[0]+dx+540)%360-180, clamp(center[1]+dy,-89.9,89.9)];
    refresh();
  }

  function interact() {
    stop();
    props.onInteract?.();
  }

  let dragged = false;
  const distance = () => {
    const [a,b] = pointers.values();
    return Math.hypot(a[0]-b[0], a[1]-b[1]);
  };
  canvas.onpointerdown = e => {
    interact();
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    dragged = pointers.size > 1;
  };
  canvas.onpointermove = e => {
    const p = pointers.get(e.pointerId);
    if (!p || !r) return;
    const dx = e.clientX-p[0], dy = e.clientY-p[1];
    if (!dragged && Math.hypot(dx,dy) < 4) return;
    dragged = true;
    const previous = pointers.size > 1 && distance();
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (previous) zoom(distance()/previous);
    else if (pointers.size === 1) rotate(-dx/r/radians, dy/r/radians);
  };
  canvas.onpointerup = canvas.onpointercancel = e => {
    if (!pointers.delete(e.pointerId)) return;
    refresh();
    if (dragged || e.type !== "pointerup") return;
    const box = canvas.getBoundingClientRect();
    const x = e.clientX-box.left-w/2, y = e.clientY-box.top-h/2;
    if (Math.hypot(x,y) > r) return;
    for (const city of props.cityMarkers ?? []) {
      const point: Point = [city.longitude, city.latitude];
      if (!visible(point)) continue;
      const [cx, cy] = projection(point)!;
      if (Math.hypot(cx-x, cy-y) <= 12) {
        props.onCityClick?.(city.id);
        return;
      }
    }
    pick(projection.invert!([x,y])!, [x, y]);
  };
  const wheel = (e: WheelEvent) => {
    e.preventDefault();
    interact();
    zoom(Math.exp(-e.deltaY*.002));
  };
  canvas.addEventListener("wheel", wheel, { passive: false });
  canvas.onkeydown = e => {
    const directions: Record<string, Point> = { ArrowLeft:[-10,0], ArrowRight:[10,0], ArrowUp:[0,10], ArrowDown:[0,-10] };
    const direction = directions[e.key];
    if (!direction && !["Enter", "+", "=", "-"].includes(e.key)) return;
    e.preventDefault();
    interact();
    if (direction) rotate(...direction);
    else if (e.key === "Enter") pick(center, [0, 0]);
    else zoom(e.key === "-" ? 1/1.2 : 1.2);
  };

  select(null);
  update(initial);
  return {
    update, focusCountry, locate,
    zoomIn: () => zoom(1.2),
    zoomOut: () => zoom(1/1.2),
    reset() {
      stop();
      scale = 1;
      center = [135, 35];
      select(null);
    },
    destroy() {
      stop();
      cancelAnimationFrame(frame);
      resize.disconnect();
      texture.onload = null;
      canvas.removeEventListener("wheel", wheel);
      canvas.onkeydown = canvas.onpointerdown = canvas.onpointermove = canvas.onpointerup = canvas.onpointercancel = null;
    },
  };
}
