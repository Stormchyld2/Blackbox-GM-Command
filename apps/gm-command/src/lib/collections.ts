/**
 * The campaign's record collections (Tier 1 and 2). One spec per collection
 * drives the full-page editor in the Campaign tab AND the compact modals and
 * pinned columns on the GM Screen, so both are views of the same data.
 *
 * Rules-derived choices (NPC archetypes and tiers, attitude levels) are read
 * from the verified reference data in @blackbox/rules, never typed here.
 */
import {
  STANDING_BANDS,
  STANDING_MAX,
  STANDING_MIN,
  STANDING_START,
  injuryPenalty,
  isValidStanding,
  standingBand,
  type InjurySeverity,
} from "@blackbox/engines";
import { reference } from "@blackbox/rules";

export type Value = string | number | boolean;
export type Item = { id: string } & Record<string, Value>;

export type CollectionKey =
  | "prep"
  | "sessions"
  | "pcs"
  | "npcs"
  | "locations"
  | "clues"
  | "threads"
  | "events"
  | "handouts";

export type FieldType = "text" | "long" | "select" | "number" | "date" | "bool";
export interface Option {
  value: string;
  label: string;
}
export interface Field {
  key: string;
  label: string;
  type: FieldType;
  options?: Option[];
  min?: number;
  max?: number;
  default?: Value;
  wide?: boolean;
  placeholder?: string;
  /** Stored with the record but not drawn as a form field (the editor shows it another way). */
  hidden?: boolean;
}
export interface CollectionSpec {
  key: CollectionKey;
  /** Prefix for test ids: add-<testId>, <testId>-row. */
  testId: string;
  title: string;
  singular: string;
  empty: string;
  fields: Field[];
  summary: (item: Item) => string;
  badges?: (item: Item) => string[];
  hints?: (item: Item) => string[];
  warnings?: (items: Item[]) => string[];
  /** Extra changes to apply when a field is edited (for example a reveal date). */
  onEdit?: (item: Item, patch: Partial<Item>) => Partial<Item>;
}

const sectionOf = (modal: string, id: string) => reference.modals.find((m) => m.id === modal)!.sections.find((s) => s.id === id)!;
const opts = (values: string[]): Option[] => values.map((v) => ({ value: v, label: v }));

/** F16 attitude bands (Hostile to Supportive), read from the verified GM-07 data. */
export const ATTITUDES: string[] = STANDING_BANDS.map((b) => b.label);
const archetypeRows = sectionOf("npcs", "archetypes").tables[0].rows; // [ID, Archetype, lead skill, disposition]
const tierRows = sectionOf("npcs", "tiers").tables[0].rows; // [Tier, lead target, support target]
export const TIERS: string[] = tierRows.map((r) => r[0]);

export const INJURIES: InjurySeverity[] = ["none", "minor", "moderate", "severe", "critical"];  // same scale as the sheet package
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const str = (v: Value | undefined) => (typeof v === "string" ? v : "");
const num = (v: Value | undefined) => (typeof v === "number" ? v : 0);
const VISIBILITY: Option[] = [
  { value: "gm", label: "GM only" },
  { value: "players", label: "Players know" },
];
const visBadge = (i: Item) => (i.visibility === "players" ? ["Players know"] : ["GM only"]);

export const COLLECTIONS: CollectionSpec[] = [
  {
    key: "prep",
    testId: "prep",
    title: "Next session prep",
    singular: "item",
    empty: "Nothing to prepare yet.",
    fields: [
      { key: "text", label: "To do", type: "text", wide: true },
      { key: "done", label: "Done", type: "bool", default: false },
    ],
    summary: (i) => `${i.done ? "✓ " : ""}${str(i.text)}`,
  },
  {
    key: "sessions",
    testId: "session",
    title: "Session log",
    singular: "session",
    empty: "No sessions yet.",
    fields: [
      { key: "title", label: "Title", type: "text" },
      { key: "date", label: "Date", type: "date" },
      { key: "summary", label: "What happened", type: "long", wide: true },
      { key: "loose", label: "Loose ends", type: "long", wide: true },
    ],
    summary: (i) => [str(i.title), str(i.date)].filter(Boolean).join(" · "),
  },
  {
    key: "pcs",
    testId: "pc",
    title: "Party at a glance",
    singular: "character",
    empty: "No characters yet.",
    fields: [
      { key: "name", label: "Character", type: "text" },
      { key: "player", label: "Player", type: "text" },
      { key: "hp", label: "HP now", type: "number", min: 0, max: 99, default: 0 },
      { key: "maxHp", label: "HP max", type: "number", min: 0, max: 99, default: 0 },
      { key: "stress", label: "Stress (0–100)", type: "number", min: 0, max: 100, default: 0 },
      { key: "injury", label: "Worst current injury", type: "select", options: INJURIES.map((v) => ({ value: v, label: cap(v) })), default: "none" },
      { key: "notes", label: "Notes", type: "long", wide: true },
    ],
    summary: (i) => str(i.name) || "Unnamed character",
    badges: (i) => [`HP ${num(i.hp)}/${num(i.maxHp)}`, `Stress ${num(i.stress)}`, ...(i.injury && i.injury !== "none" ? [cap(str(i.injury))] : [])],
    hints: (i) => {
      const sev = (INJURIES as string[]).includes(str(i.injury)) ? (str(i.injury) as InjurySeverity) : "none";
      const pen = injuryPenalty(sev);
      return pen ? [`${cap(sev)} injury: ${pen} to directly affected tasks, applied once (F13).`] : [];
    },
  },
  {
    key: "npcs",
    testId: "npc",
    title: "NPC roster",
    singular: "NPC",
    empty: "No NPCs yet.",
    fields: [
      { key: "name", label: "Name", type: "text" },
      {
        key: "archetype",
        label: "Archetype",
        type: "select",
        options: [{ value: "", label: "(none)" }, ...archetypeRows.map((r) => ({ value: r[0], label: `${r[0]} ${r[1]}` }))],
        default: "",
      },
      { key: "tier", label: "Skill tier", type: "select", options: opts(TIERS), default: TIERS[1] ?? "" },
      { key: "attitude", label: "Attitude", type: "select", options: opts(ATTITUDES), default: "Neutral" },
      { key: "location", label: "Where", type: "text" },
      { key: "faction", label: "Faction", type: "text" },
      { key: "factionId", label: "Linked faction", type: "text", hidden: true },
      { key: "toward", label: "Standing toward (audience)", type: "text", placeholder: "The party, a character, a place…" },
      { key: "standing", label: `Standing (${STANDING_MIN} to +${STANDING_MAX})`, type: "number", min: STANDING_MIN, max: STANDING_MAX, default: STANDING_START },
      { key: "visibility", label: "Who knows", type: "select", options: VISIBILITY, default: "gm" },
      { key: "notes", label: "Motive, boundary, leverage", type: "long", wide: true },
    ],
    summary: (i) => str(i.name) || "Unnamed NPC",
    badges: (i) => [str(i.attitude), ...(num(i.standing) !== 0 ? [`${standingBand(num(i.standing)).label} ${num(i.standing) > 0 ? "+" : ""}${num(i.standing)}`] : []), ...(i.archetype ? [str(i.archetype)] : []), ...visBadge(i)].filter(Boolean),
    warnings: (items) =>
      items
        .filter((n) => num(n.standing) !== 0 && !isValidStanding(str(n.toward)))
        .map((n) => `${str(n.name) || "An NPC"} has a standing but no audience. F16: a number with no audience is invalid.`),
    hints: (i) => {
      const a = archetypeRows.find((r) => r[0] === i.archetype);
      const t = tierRows.find((r) => r[0] === i.tier);
      if (!a || !t) return [];
      return [`${a[1]}: lead skill ${a[2]} ${t[1]}, supporting skills ${t[2]}. Usual disposition: ${a[3]} (GM-05).`];
    },
  },
  {
    key: "locations",
    testId: "location",
    title: "Locations",
    singular: "location",
    empty: "No locations yet.",
    fields: [
      { key: "name", label: "Name", type: "text" },
      { key: "parent", label: "Inside / near", type: "text" },
      { key: "description", label: "Description", type: "long", wide: true },
      { key: "notes", label: "GM notes", type: "long", wide: true },
    ],
    summary: (i) => str(i.name) || "Unnamed location",
    badges: (i) => (i.parent ? [str(i.parent)] : []),
  },
  {
    key: "clues",
    testId: "clue",
    title: "Clues and evidence",
    singular: "clue",
    empty: "No clues yet.",
    fields: [
      { key: "description", label: "Evidence", type: "text", wide: true },
      { key: "conclusion", label: "Supports conclusion", type: "text", placeholder: "What this helps the players conclude" },
      { key: "essential", label: "Essential conclusion", type: "bool", default: false },
      { key: "source", label: "Source / provenance", type: "text" },
      { key: "kind", label: "Kind", type: "select", options: opts(["Observation", "Inference", "Rumor", "Verified"]), default: "Observation" },
      { key: "reliability", label: "Reliability and why", type: "text" },
      { key: "found", label: "Found by players", type: "bool", default: false },
      { key: "visibility", label: "Who knows", type: "select", options: VISIBILITY, default: "gm" },
      { key: "links", label: "Links to other evidence", type: "text" },
    ],
    summary: (i) => str(i.description) || "Unnamed clue",
    badges: (i) => [str(i.kind), i.found ? "Found" : "Not found", ...visBadge(i)].filter(Boolean),
    warnings: (items) => {
      // GM-06: give at least two independent discovery routes to each essential conclusion.
      const routes = new Map<string, number>();
      const essential = new Set<string>();
      for (const c of items) {
        const k = str(c.conclusion).trim();
        if (k) { routes.set(k, (routes.get(k) ?? 0) + 1); if (c.essential) essential.add(k); }
      }
      return [...routes].filter(([k, n]) => essential.has(k) && n < 2).map(([k]) => `“${k}” has only one route. GM-06: provide at least two independent routes to an essential conclusion.`);
    },
  },
  {
    key: "threads",
    testId: "thread",
    title: "Open threads and secrets",
    singular: "thread",
    empty: "No threads yet.",
    fields: [
      { key: "text", label: "Thread or secret", type: "text", wide: true },
      { key: "status", label: "Status", type: "select", options: opts(["Open", "Resolved"]), default: "Open" },
      { key: "visibility", label: "Who knows", type: "select", options: VISIBILITY, default: "gm" },
      { key: "notes", label: "Notes", type: "long", wide: true },
    ],
    summary: (i) => str(i.text) || "Unnamed thread",
    badges: (i) => [str(i.status), ...visBadge(i)],
  },
  {
    key: "events",
    testId: "event",
    title: "Timeline events",
    singular: "event",
    empty: "No events yet.",
    fields: [
      { key: "date", label: "In-world date", type: "text" },
      { key: "text", label: "Event", type: "text", wide: true },
      { key: "known", label: "Players know", type: "bool", default: false },
    ],
    summary: (i) => [str(i.date), str(i.text)].filter(Boolean).join(" · ") || "Unnamed event",
    badges: (i) => [i.known ? "Players know" : "GM only"],
  },
  {
    key: "handouts",
    testId: "handout",
    title: "Handouts",
    singular: "handout",
    empty: "No handouts yet.",
    fields: [
      { key: "title", label: "Title", type: "text" },
      { key: "revealed", label: "Revealed to players", type: "bool", default: false },
      { key: "body", label: "Text", type: "long", wide: true },
      // Comma-separated ids of images kept on this device (lib/handoutImages.ts).
      { key: "images", label: "Images", type: "text", hidden: true },
    ],
    summary: (i) => str(i.title) || "Untitled handout",
    badges: (i) => [...(str(i.images) ? [`${str(i.images).split(",").filter(Boolean).length} image${str(i.images).split(",").filter(Boolean).length === 1 ? "" : "s"}`] : []), i.revealed ? `Revealed${i.revealedAt ? " " + str(i.revealedAt) : ""}` : "Not revealed"],
    onEdit: (item, patch) =>
      patch.revealed === true && !item.revealedAt ? { ...patch, revealedAt: new Date().toISOString().slice(0, 10) } : patch.revealed === false ? { ...patch, revealedAt: "" } : patch,
  },
];

export const COLLECTION_BY_KEY = Object.fromEntries(COLLECTIONS.map((c) => [c.key, c])) as Record<CollectionKey, CollectionSpec>;

export function blankItem(spec: CollectionSpec, id: string, seed: Partial<Item> = {}): Item {
  const item: Item = { id };
  for (const f of spec.fields) item[f.key] = f.default ?? (f.type === "number" ? 0 : f.type === "bool" ? false : "");
  return { ...item, ...seed } as Item;
}

/** Keep only known fields, coerced to their types. */
export function normalizeItem(spec: CollectionSpec, raw: unknown, newId: () => string): Item {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const item = blankItem(spec, typeof r.id === "string" && r.id ? r.id : newId());
  for (const f of spec.fields) {
    const v = r[f.key];
    if (f.type === "bool") item[f.key] = v === true;
    else if (f.type === "number") {
      const n = typeof v === "number" && Number.isFinite(v) ? v : Number(item[f.key]);
      item[f.key] = Math.min(f.max ?? Infinity, Math.max(f.min ?? -Infinity, n));
    } else if (f.type === "select") {
      const ok = f.options?.some((o) => o.value === v);
      item[f.key] = ok ? (v as string) : (item[f.key] as string);
    } else item[f.key] = typeof v === "string" ? v : (item[f.key] as string);
  }
  if (spec.key === "handouts" && typeof r.revealedAt === "string") item.revealedAt = r.revealedAt;
  return item;
}
