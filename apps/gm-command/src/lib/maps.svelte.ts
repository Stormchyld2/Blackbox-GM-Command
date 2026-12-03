/**
 * Maps. A map is one imported image plus numbered pins that point at NPCs,
 * locations, factions, a free note, or another (child) map. Map records live
 * in their own local-storage key and the images in the same on-device image
 * store the handouts use (lib/handoutImages.ts), so this stays separate from
 * the Campaign tab's data. A campaign export embeds the maps and their images.
 *
 * Privacy (GUARDRAILS 6, 7): pins and pin notes are drawn over the image in
 * the GM's window only. Casting sends the raw image bytes, so a cast map is
 * always the clean map, and a hidden map cannot be cast at all.
 */
import { normalizeFog, type Fog, type FogRect, MAX_FOG_RECTS } from "@blackbox/engines";
import { renderFogged } from "./fogImage";
import { imageBlob } from "./handoutImages";
import { cast } from "./cast.svelte";
import { isEra, type EraId } from "./era";
import { addImage, removeImage } from "./handoutImages";
import { readJson, writeJson } from "./storage";

export const MAPS_KEY = "blackbox-gm-command:maps";
export const MAPS_VERSION = 1;
export const MAX_MAPS = 100;
export const MAX_PINS_PER_MAP = 200;
export const MAX_TAGS_PER_MAP = 12;

export const PIN_KINDS = ["npc", "location", "faction", "note", "map"] as const;
export type PinKind = (typeof PIN_KINDS)[number];
export const PIN_KIND_LABEL: Record<PinKind, string> = { npc: "NPC", location: "Location", faction: "Faction", note: "Note", map: "Child map" };

/** What a pin is for. Drawn as a shape and a colour so it reads without relying on colour alone. Separate from the link kind. */
export const PIN_CATEGORIES = ["general", "location", "danger", "clue", "shop", "objective"] as const;
export type PinCategory = (typeof PIN_CATEGORIES)[number];
export const PIN_CATEGORY_LABEL: Record<PinCategory, string> = { general: "General", location: "Location", danger: "Danger", clue: "Clue", shop: "Shop", objective: "Objective" };

export interface MapPin {
  id: string;
  /** The number drawn on the pin. */
  n: number;
  /** Position as a fraction of the image, 0 to 1. */
  x: number;
  y: number;
  label: string;
  kind: PinKind;
  category: PinCategory;
  /** Id of the NPC, location, faction or child map. Empty for a plain note. */
  targetId: string;
  /** GM-only text. Never leaves the GM's window. */
  note: string;
  /** A GM-only pin can be hidden from the screen with one toggle. Neither kind is ever cast. */
  gmOnly: boolean;
  /** Show this pin (label and place only) on the copies of this map that players hold. Off by default; the note and link are never sent. */
  showPlayers: boolean;
}
export interface MapRecord {
  id: string;
  name: string;
  /** Where the image came from and its licence, e.g. "OpenStreetMap contributors (ODbL)". */
  source: string;
  revealed: boolean;
  revealedAt: string;
  /** Live Map: the one map the GM is showing to the table now. At most one map is live, and only a revealed map can be. */
  live: boolean;
  /** Fog of war: with it on, players get the map with every covered area painted over, and pins in covered ground are not sent. */
  fog: Fog;
  /** Who holds this map once it is revealed: blank is the whole party, otherwise character names or ids separated by commas. */
  to: string;
  /** Free tags for finding the map later. Lowercase, no commas. */
  tags: string[];
  /** The era this map belongs to, or "" for every era. */
  era: EraId | "";
  /** Id of the image in the on-device image store. Empty until one is added. */
  imageId: string;
  pins: MapPin[];
}

const uid = () => Math.random().toString(36).slice(2, 10);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const clamp01 = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.5);

export function normalizePin(raw: unknown, fallbackN: number): MapPin {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const kind = PIN_KINDS.find((k) => k === r.kind) ?? "note";
  return {
    id: str(r.id) || uid(),
    n: typeof r.n === "number" && Number.isFinite(r.n) && r.n >= 1 ? Math.floor(r.n) : fallbackN,
    x: clamp01(r.x),
    y: clamp01(r.y),
    label: str(r.label),
    kind,
    category: PIN_CATEGORIES.find((c) => c === r.category) ?? "general",
    targetId: kind === "note" ? "" : str(r.targetId),
    note: str(r.note),
    gmOnly: r.gmOnly === true,
    showPlayers: r.showPlayers === true && r.gmOnly !== true,
  };
}
/** Tidy a tag: lowercase, single spaces, no commas. Empty when nothing is left. */
export const cleanTag = (t: unknown) => str(t).toLowerCase().replace(/[,\n]/g, " ").replace(/\s+/g, " ").trim().slice(0, 30);
export function cleanTags(raw: unknown): string[] {
  const list = Array.isArray(raw) ? raw : [];
  return [...new Set(list.map(cleanTag).filter(Boolean))].slice(0, MAX_TAGS_PER_MAP);
}

export function normalizeMap(raw: unknown): MapRecord {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const pins = (Array.isArray(r.pins) ? r.pins : []).filter((p) => p && typeof p === "object").slice(0, MAX_PINS_PER_MAP);
  const imageId = str(r.imageId);
  return {
    id: str(r.id) || uid(),
    name: str(r.name),
    source: str(r.source),
    revealed: r.revealed === true,
    revealedAt: str(r.revealedAt),
    live: r.live === true && r.revealed === true,
    to: str(r.to).slice(0, 400),
    fog: normalizeFog(r.fog),
    tags: cleanTags(r.tags),
    era: isEra(r.era) ? r.era : "",
    imageId: /^[a-z0-9-]{1,64}$/i.test(imageId) ? imageId : "",
    pins: pins.map((p, i) => normalizePin(p, i + 1)),
  };
}
export function normalizeMaps(raw: unknown): MapRecord[] {
  const list = Array.isArray(raw) ? raw : raw && typeof raw === "object" && Array.isArray((raw as { maps?: unknown }).maps) ? (raw as { maps: unknown[] }).maps : [];
  return list.filter((m) => m && typeof m === "object").slice(0, MAX_MAPS).map(normalizeMap);
}

class MapStore {
  list = $state<MapRecord[]>(normalizeMaps(readJson(MAPS_KEY)));
  /** The map being looked at, and the maps visited on the way to it (for Back). */
  currentId = $state<string | null>(null);
  trail = $state<string[]>([]);
  error = $state("");

  get current(): MapRecord | undefined {
    return this.list.find((m) => m.id === this.currentId) ?? undefined;
  }
  byId(id: string) {
    return this.list.find((m) => m.id === id);
  }
  /** Maps no pin points at: the top level. Child maps are listed under their parents. */
  get roots(): MapRecord[] {
    const children = new Set(this.list.flatMap((m) => m.pins.filter((p) => p.kind === "map").map((p) => p.targetId)));
    return this.list.filter((m) => !children.has(m.id));
  }
  /** Every tag in use, most used first. */
  get allTags(): string[] {
    const n = new Map<string, number>();
    for (const m of this.list) for (const t of m.tags) n.set(t, (n.get(t) ?? 0) + 1);
    return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t);
  }
  childrenOf(id: string): MapRecord[] {
    const seen = new Set<string>();
    const out: MapRecord[] = [];
    for (const p of this.byId(id)?.pins ?? []) {
      const c = p.kind === "map" && p.targetId !== id ? this.byId(p.targetId) : undefined;
      if (c && !seen.has(c.id)) {
        seen.add(c.id);
        out.push(c);
      }
    }
    return out;
  }
  imageIds(): string[] {
    return this.list.map((m) => m.imageId).filter(Boolean);
  }

  private save() {
    writeJson(MAPS_KEY, { version: MAPS_VERSION, maps: this.list });
  }
  private patch(id: string, f: (m: MapRecord) => MapRecord) {
    this.list = this.list.map((m) => (m.id === id ? f(m) : m));
    this.save();
  }

  // ---- navigation -----------------------------------------------------------
  select(id: string | null) {
    this.currentId = id;
    this.trail = [];
    this.error = "";
  }
  /** Open a child map from a pin, remembering where we came from. */
  open(id: string) {
    if (!this.byId(id)) return;
    if (this.currentId && this.currentId !== id) this.trail = [...this.trail, this.currentId];
    this.currentId = id;
    this.error = "";
  }
  back() {
    const prev = this.trail.at(-1);
    if (!prev) return;
    this.trail = this.trail.slice(0, -1);
    this.currentId = prev;
  }

  // ---- maps -----------------------------------------------------------------
  add(name = ""): string | null {
    if (this.list.length >= MAX_MAPS) {
      this.error = `A campaign holds at most ${MAX_MAPS} maps.`;
      return null;
    }
    const m = normalizeMap({ id: uid(), name: name || `Map ${this.list.length + 1}` });
    this.list = [...this.list, m];
    this.save();
    this.select(m.id);
    return m.id;
  }
  edit(id: string, patch: Partial<Pick<MapRecord, "name" | "source" | "revealed" | "era" | "to">>) {
    this.patch(id, (m) => {
      const next = { ...m, ...patch };
      if (patch.revealed === true && !m.revealedAt) next.revealedAt = new Date().toISOString().slice(0, 10);
      if (patch.revealed === false) { next.revealedAt = ""; next.live = false; }
      return next;
    });
  }
  /** Make one map the live map (or none). Going live reveals nothing by itself: a hidden map is refused. */
  setLive(id: string | null): string {
    if (id) {
      const m = this.byId(id);
      if (!m) return "That map is gone.";
      if (!m.revealed) return "Reveal this map to players before making it live.";
      if (!m.imageId) return "Add an image to this map first.";
    }
    this.list = this.list.map((m) => ({ ...m, live: m.id === id }));
    this.save();
    return "";
  }
  setFog(id: string, enabled: boolean) { this.patch(id, (m) => ({ ...m, fog: { ...m.fog, enabled } })); }
  /** Uncover an area. Returns false when the map already holds as many uncovered areas as it can. */
  revealArea(id: string, rect: FogRect): boolean {
    const m = this.byId(id);
    if (!m || m.fog.rects.length >= MAX_FOG_RECTS) return false;
    this.patch(id, (mm) => ({ ...mm, fog: normalizeFog({ ...mm.fog, rects: [...mm.fog.rects, rect] }) }));
    return true;
  }
  coverArea(id: string, index: number) { this.patch(id, (m) => ({ ...m, fog: { ...m.fog, rects: m.fog.rects.filter((_, i) => i !== index) } })); }
  coverAll(id: string) { this.patch(id, (m) => ({ ...m, fog: { ...m.fog, rects: [] } })); }
  addTag(id: string, tag: string) {
    const t = cleanTag(tag);
    if (!t) return;
    this.patch(id, (m) => ({ ...m, tags: cleanTags([...m.tags, t]) }));
  }
  removeTag(id: string, tag: string) {
    this.patch(id, (m) => ({ ...m, tags: m.tags.filter((t) => t !== tag) }));
  }
  /** Put an image on a map, replacing (and deleting) the old one. */
  async setImage(id: string, file: File): Promise<boolean> {
    this.error = "";
    const r = await addImage(file);
    if ("error" in r) {
      this.error = r.error;
      return false;
    }
    const old = this.byId(id)?.imageId;
    this.patch(id, (m) => ({ ...m, imageId: r.id }));
    if (old) await removeImage(old);
    return true;
  }
  async remove(id: string) {
    const m = this.byId(id);
    if (!m) return;
    this.list = this.list
      .filter((x) => x.id !== id)
      // A pin that pointed at the deleted map becomes a plain note.
      .map((x) => ({ ...x, pins: x.pins.map((p) => (p.kind === "map" && p.targetId === id ? { ...p, kind: "note" as const, targetId: "" } : p)) }));
    this.save();
    this.trail = this.trail.filter((t) => t !== id);
    if (this.currentId === id) this.currentId = this.trail.at(-1) ?? this.roots[0]?.id ?? null;
    if (m.imageId) await removeImage(m.imageId);
  }

  // ---- pins -----------------------------------------------------------------
  addPin(mapId: string, x: number, y: number): string | null {
    const m = this.byId(mapId);
    if (!m) return null;
    if (m.pins.length >= MAX_PINS_PER_MAP) {
      this.error = `A map holds at most ${MAX_PINS_PER_MAP} pins.`;
      return null;
    }
    const pin = normalizePin({ id: uid(), n: Math.max(0, ...m.pins.map((p) => p.n)) + 1, x, y }, 1);
    this.patch(mapId, (mm) => ({ ...mm, pins: [...mm.pins, pin] }));
    return pin.id;
  }
  editPin(mapId: string, pinId: string, patch: Partial<Omit<MapPin, "id" | "n">>) {
    this.patch(mapId, (m) => ({
      ...m,
      pins: m.pins.map((p) => {
        if (p.id !== pinId) return p;
        const next = normalizePin({ ...p, ...patch }, p.n);
        // Changing the kind drops a target that no longer fits.
        if (patch.kind && patch.kind !== p.kind && patch.targetId === undefined) next.targetId = "";
        // A pin cannot open its own map.
        if (next.kind === "map" && next.targetId === m.id) next.targetId = "";
        return next;
      }),
    }));
  }
  removePin(mapId: string, pinId: string) {
    this.patch(mapId, (m) => ({ ...m, pins: m.pins.filter((p) => p.id !== pinId) }));
  }

  // ---- campaign file --------------------------------------------------------
  /** Add the maps to an exported campaign file's JSON text. */
  embed(json: string): string {
    if (!this.list.length) return json;
    const data = JSON.parse(json) as Record<string, unknown>;
    return JSON.stringify({ ...data, maps: { version: MAPS_VERSION, maps: this.list } }, null, 2);
  }
  /** Restore the maps in a campaign file, if it has any. Returns how many. The images are restored separately by importImages. */
  importFrom(text: string): number {
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      return 0;
    }
    const raw = (data as { maps?: unknown } | null)?.maps;
    const next = normalizeMaps(raw);
    if (!writeJson(MAPS_KEY, { version: MAPS_VERSION, maps: next })) throw new Error("Could not save imported maps.");
    this.list = next;
    this.select(this.roots[0]?.id ?? null);
    return this.list.length;
  }
}

export const maps = new MapStore();

export interface MapFilter {
  text: string;
  tags: string[];
  /** Show only maps for this era, plus maps that belong to every era. */
  era: EraId | "";
}
/** Does a map pass the list filter? Words must all appear in the name, source or tags; every chosen tag must be on the map. */
export function mapMatches(m: MapRecord, f: MapFilter): boolean {
  if (f.era && m.era && m.era !== f.era) return false;
  if (f.tags.some((t) => !m.tags.includes(t))) return false;
  const hay = [m.name, m.source, ...m.tags].join(" ").toLowerCase();
  return f.text.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
}

/** Why a map cannot be cast right now, or null when it can. */
export function castProblem(m: MapRecord | undefined): string | null {
  if (!m) return "That map is gone.";
  if (!m.imageId) return "Add an image to this map first.";
  if (!m.revealed) return "This map is hidden. Reveal it to players before casting it.";
  return null;
}

/** Cast the clean map image (no pins, no notes) to the second display. A hidden map is refused. */
export async function castMap(id: string): Promise<boolean> {
  const m = maps.byId(id);
  const problem = castProblem(m);
  if (problem || !m) {
    cast.error = problem ?? "";
    return false;
  }
  cast.error = "";
  if (m.fog.enabled) {
    // The cast display gets the fogged picture, never the clean one.
    const clean = await imageBlob(m.imageId);
    const fogged = clean ? await renderFogged(clean, m.fog) : null;
    if (!fogged) { cast.error = "The fogged picture could not be drawn. The map was not cast."; return false; }
    await cast.showBlob(m.name || "Map", fogged);
  } else {
    await cast.showImage(m.imageId, m.name || "Map");
  }
  if (cast.error) return false;
  // Casting is a reveal: record it, like a cast handout.
  if (!m.revealedAt) maps.edit(m.id, { revealed: true });
  return true;
}
