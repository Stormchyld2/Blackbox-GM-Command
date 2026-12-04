import type { Store } from "./profiles";

/**
 * Maps (docs/BLACKBOX-OS-MAPS.md), personal part. Two kinds of map open in the same viewer: maps the GM shared (the clean
 * image plus whatever pins the GM chose to show) and maps the player brought (a file or a photo of a paper map). A map's
 * image is never changed. The player's own markers, notes and routes are stored apart from it, keyed by the map, so
 * a GM update to a shared map replaces the image and the GM's pins without touching the player's annotations.
 * Annotations are private to this character on this device. Files live in IndexedDB (lib/blobs.ts).
 */
export const MAPS_PREFIX = "bb-os-maps:";
export const MAX_MAP_BYTES = 12 * 1024 * 1024;
export const MAX_MARKERS = 300;
export const MAX_ROUTE_POINTS = 200;
export const UNFILED = "";

export interface PersonalMap { id: string; name: string; folder: string; mime: string; size: number; source: "import" | "capture"; created: number }
export interface Marker { id: string; x: number; y: number; label: string; note: string }
export interface RoutePoint { x: number; y: number }
export interface Route { id: string; name: string; points: RoutePoint[] }
export interface MapBook { version: 1; folders: string[]; maps: PersonalMap[]; markers: Record<string, Marker[]>; routes: Record<string, Route[]> }

export const mapsKey = (scope: string) => MAPS_PREFIX + scope;
/** The key annotations are stored under: shared maps and personal maps cannot collide. */
export const sharedKey = (id: string) => "s:" + id;
export const personalKey = (id: string) => "p:" + id;
export const emptyMapBook = (): MapBook => ({ version: 1, folders: [], maps: [], markers: {}, routes: {} });
const str = (v: unknown) => (typeof v === "string" ? v : "");
const frac = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.5);

export function loadMapBook(store: Store, scope: string): MapBook {
  try {
    const raw = JSON.parse(store.getItem(mapsKey(scope)) ?? "null") as Partial<MapBook> | null;
    if (!raw || !Array.isArray(raw.maps)) return emptyMapBook();
    const markers: MapBook["markers"] = {};
    for (const [k, v] of Object.entries(raw.markers ?? {})) if (Array.isArray(v)) markers[k] = v.filter((m) => m && typeof m.id === "string").slice(0, MAX_MARKERS).map((m) => ({ id: m.id, x: frac(m.x), y: frac(m.y), label: str(m.label), note: str(m.note) }));
    const routes: MapBook["routes"] = {};
    for (const [k, v] of Object.entries(raw.routes ?? {})) if (Array.isArray(v)) routes[k] = v.filter((r) => r && typeof r.id === "string" && Array.isArray(r.points)).slice(0, 50).map((r) => ({ id: r.id, name: str(r.name), points: r.points.slice(0, MAX_ROUTE_POINTS).map((p: RoutePoint) => ({ x: frac(p?.x), y: frac(p?.y) })) }));
    return {
      version: 1, folders: Array.isArray(raw.folders) ? raw.folders.filter((f) => typeof f === "string" && f.trim()) : [],
      maps: raw.maps.filter((m) => m && typeof m.id === "string").map((m) => ({ id: m.id, name: str(m.name), folder: str(m.folder), mime: str(m.mime), size: Number(m.size) || 0, source: m.source === "capture" ? "capture" as const : "import" as const, created: Number(m.created) || 0 })),
      markers, routes,
    };
  } catch { return emptyMapBook(); }
}
export function saveMapBook(store: Store, scope: string, b: MapBook): boolean {
  try { store.setItem(mapsKey(scope), JSON.stringify(b)); return true; } catch { return false; }
}

let counter = 0;
export const newMapId = (prefix = "mp", now = Date.now()) => `${prefix}${now.toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Checks a picked file before anything is stored. Returns what is wrong, or "". Any picture is accepted: no era or size-of-map limits. */
export function checkMapFile(f: { size: number; type: string }): string {
  if (!f.size) return "That file is empty.";
  if (f.size > MAX_MAP_BYTES) return `That file is larger than ${MAX_MAP_BYTES / 1024 / 1024} MB. Pick a smaller one or reduce the photo size.`;
  if (!f.type.startsWith("image/")) return "Pick a picture of a map (a photo or an image file).";
  return "";
}

export function addMap(b: MapBook, m: Omit<PersonalMap, "created"> & { created?: number }): PersonalMap {
  const rec: PersonalMap = { ...m, created: m.created ?? Date.now() };
  b.maps.unshift(rec);
  return rec;
}
/** Puts a picture the player received (for example a map a friend shared) into their own maps. Returns the new id, or an error text. */
export async function addMapFromBlob(store: Store, scope: string, blobs: { put(id: string, b: Blob): Promise<void>; delete(id: string): Promise<void> }, blob: Blob, name: string): Promise<{ id: string } | { error: string }> {
  const bad = checkMapFile({ size: blob.size, type: blob.type });
  if (bad) return { error: bad };
  const id = newMapId();
  try { await blobs.put(id, blob); } catch { return { error: "This device could not store the map. Free some space and try again." }; }
  const book = loadMapBook(store, scope);
  addMap(book, { id, name: name.trim() || "Shared map", folder: "", mime: blob.type, size: blob.size, source: "import" });
  if (!saveMapBook(store, scope, book)) { try { await blobs.delete(id); } catch { /* nothing more to do */ } return { error: "This device could not save your maps. Free some space and try again." }; }
  return { id };
}

/** The text that goes with a shared map: the player's note and, if chosen, their own markers as plain text. */
export function shareText(note: string, markers: Marker[], includeMarkers: boolean): string {
  const lines = [note.trim()];
  if (includeMarkers && markers.length) lines.push("", "Markers:", ...markers.map((m, i) => `${i + 1}. ${m.label || "Unnamed"} (${Math.round(m.x * 100)}%, ${Math.round(m.y * 100)}%)${m.note ? `: ${m.note}` : ""}`));
  return lines.join("\n").trim().slice(0, 4000);
}

export function deleteMap(b: MapBook, id: string) {
  b.maps = b.maps.filter((m) => m.id !== id);
  delete b.markers[personalKey(id)];
  delete b.routes[personalKey(id)];
}
export function addMapFolder(b: MapBook, name: string): string {
  const n = name.trim();
  if (!n) return "Give the folder a name.";
  if (b.folders.some((f) => f.toLowerCase() === n.toLowerCase())) return "That folder already exists.";
  b.folders.push(n);
  return "";
}
export function deleteMapFolder(b: MapBook, name: string) {
  b.folders = b.folders.filter((f) => f !== name);
  for (const m of b.maps) if (m.folder === name) m.folder = UNFILED;
}
export function visibleMaps(b: MapBook, folder: string | null, query: string): PersonalMap[] {
  const q = query.trim().toLowerCase();
  return b.maps.filter((m) => (folder === null || m.folder === folder) && (!q || m.name.toLowerCase().includes(q))).sort((a, c) => c.created - a.created);
}

export function addMarker(b: MapBook, key: string, x: number, y: number): Marker | undefined {
  // Read the list back after assigning it: on a reactive book the assigned array is copied, so pushing to the original is lost.
  b.markers[key] ??= [];
  const list = b.markers[key]!;
  if (list.length >= MAX_MARKERS) return undefined;
  list.push({ id: newMapId("k"), x: frac(x), y: frac(y), label: "", note: "" });
  return list[list.length - 1];
}
export const removeMarker = (b: MapBook, key: string, id: string) => { b.markers[key] = (b.markers[key] ?? []).filter((m) => m.id !== id); };
export function addRoute(b: MapBook, key: string, name = ""): Route {
  b.routes[key] ??= [];
  const list = b.routes[key]!;
  list.push({ id: newMapId("r"), name, points: [] });
  return list[list.length - 1]!;
}
export function addRoutePoint(r: Route, x: number, y: number): boolean {
  if (r.points.length >= MAX_ROUTE_POINTS) return false;
  r.points.push({ x: frac(x), y: frac(y) });
  return true;
}
export const removeRoute = (b: MapBook, key: string, id: string) => { b.routes[key] = (b.routes[key] ?? []).filter((r) => r.id !== id); };

/** A tap's place on the map as a fraction of the image, from its position in the map's own (untransformed) box. */
export const fractionAt = (offsetX: number, offsetY: number, width: number, height: number) => ({ x: width > 0 ? Math.min(1, Math.max(0, offsetX / width)) : 0.5, y: height > 0 ? Math.min(1, Math.max(0, offsetY / height)) : 0.5 });

export interface ViewState { zoom: number; rot: number; x: number; y: number }
export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 8;
export const initialView = (): ViewState => ({ zoom: 1, rot: 0, x: 0, y: 0 });
export const zoomBy = (v: ViewState, factor: number): ViewState => ({ ...v, zoom: Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, +(v.zoom * factor).toFixed(4))) });
export const rotateBy = (v: ViewState, deg: number): ViewState => ({ ...v, rot: (((v.rot + deg) % 360) + 360) % 360 });
export const panBy = (v: ViewState, dx: number, dy: number): ViewState => ({ ...v, x: v.x + dx, y: v.y + dy });
export const viewCss = (v: ViewState) => `translate(${v.x}px, ${v.y}px) rotate(${v.rot}deg) scale(${v.zoom})`;
