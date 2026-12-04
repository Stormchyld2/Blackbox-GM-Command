/**
 * The campaign's record collections (Tier 1 and 2). One spec per collection
 * drives the full-page editor in the Campaign tab AND the compact modals and
 * pinned columns on the GM Screen, so both are views of the same data.
 *
 * Rules-derived choices (NPC archetypes and tiers, attitude levels) are read
 * from the verified reference data in @blackbox/rules, never typed here.
 */
import {
  BAND_PENALTY,
  INTENSITY,
  OUTCOME_LABELS,
  STANDING_BANDS,
  STANDING_MAX,
  STANDING_MIN,
  STANDING_START,
  injuryPenalty,
  clampStress,
  isValidStanding,
  resilience,
  stressBand,
  stressGained,
  thresholds,
  standingBand,
  type InjurySeverity,
  type Intensity,
  type Outcome,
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
  | "handouts"
  | "markets"
  | "missions";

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
  /** Buttons under a record. `run` returns the changes to apply, or null for none. */
  actions?: { id: string; label: string; run: (item: Item) => Partial<Item> | null }[];
}

const sectionOf = (modal: string, id: string) => reference.modals.find((m) => m.id === modal)!.sections.find((s) => s.id === id)!;
const opts = (values: string[]): Option[] => values.map((v) => ({ value: v, label: v }));

/** F16 attitude bands (Hostile to Supportive), read from the verified GM-07 data. */
export const ATTITUDES: string[] = STANDING_BANDS.map((b) => b.label);
const archetypeRows = sectionOf("npcs", "archetypes").tables[0].rows; // [ID, Archetype, lead skill, disposition]
const tierRows = sectionOf("npcs", "tiers").tables[0].rows; // [Tier, lead target, support target]
export const TIERS: string[] = tierRows.map((r) => r[0]);


const scarcityRows = sectionOf("economy", "scarcity").tables[0].rows; // [Market scarcity, price guidance, availability]
const SCARCITY = scarcityRows.map((r) => r[0]);

export const INJURIES: InjurySeverity[] = ["none", "minor", "moderate", "severe", "critical"];  // same scale as the sheet package
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** GM-04 recovery table, read from the verified data: [situation, reduction]. The number is the first "−N" in the reduction text. */
const recoveryRows = reference.panels.find((p) => p.id === "stress")!.sections.find((x) => x.id === "stress-recovery")!.tables[0].rows;
const recoveryAmount = (row: string[] | undefined) => {
  const m = /[−-]\s?(\d+)/.exec(row?.[1] ?? "");
  return m ? Number(m[1]) : 0;
};
const recoveryRow = (word: string) => recoveryRows.find((r) => r[0].toLowerCase().includes(word));
function recover(id: string, label: string, word: string, note: string) {
  return {
    id,
    label: `${label} (${-recoveryAmount(recoveryRow(word))})`,
    run: (i: Item): Partial<Item> | null => {
      const amount = recoveryAmount(recoveryRow(word));
      if (!amount) return null;
      const before = num(i.stress);
      const after = clampStress(before - amount);
      const p = stressP(i);
      const band = p > 0 ? ` (${bandName(stressBand(after, thresholds(p)))})` : "";
      const line = `${new Date().toISOString().slice(0, 10)} ${label}: -${amount}. Stress ${before} to ${after}${band}. ${note}`.trim();
      return { stress: after, stressLog: [str(i.stressLog), line].filter(Boolean).join("\n") };
    },
  };
}
const INTENSITIES = Object.keys(INTENSITY) as Intensity[];
const OUTCOMES = Object.keys(OUTCOME_LABELS) as Outcome[];
const bandName = (b: string) => cap(b);
const stressP = (i: Item) => (num(i.wil) > 0 && num(i.con) > 0 ? resilience(num(i.wil), num(i.con)) : 0);
/** Fast GM stress record (GM-04): thresholds from P, the current band, and what applying the event would do. */
function stressHints(i: Item): string[] {
  const p = stressP(i);
  const out: string[] = [];
  if (p > 0) {
    const t = thresholds(p);
    const band = stressBand(num(i.stress), t);
    out.push(`Resilience P = ${p}. Strained at ${t.strained}, pressured at ${t.pressured}, overwhelmed at ${t.overwhelmed}. Now ${bandName(band)} (${BAND_PENALTY[band]} to relevant tasks only; a band is not a blanket penalty).`);
  } else out.push("Enter WIL and CON to see this character's thresholds and band.");
  const gain = stressGained(str(i.stressIntensity) as Intensity, str(i.stressOutcome) as Outcome);
  out.push(`Applying this event adds ${gain} Stress (${str(i.stressIntensity)} intensity, ${OUTCOME_LABELS[str(i.stressOutcome) as Outcome].toLowerCase()}). Roll only for a meaningful, distinct event. Recovery buttons follow the GM-04 table; no recovery during an ongoing acute threat.`);
  return out;
}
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
      { key: "wil", label: "WIL (for stress thresholds)", type: "number", min: 0, max: 100, default: 0 },
      { key: "con", label: "CON (for stress thresholds)", type: "number", min: 0, max: 100, default: 0 },
      { key: "stressIntensity", label: "Pressure event intensity", type: "select", options: INTENSITIES.map((v) => ({ value: v, label: `${cap(v)} (${INTENSITY[v]})` })), default: "moderate" },
      { key: "stressOutcome", label: "WIL check outcome", type: "select", options: OUTCOMES.map((v) => ({ value: v, label: OUTCOME_LABELS[v] })), default: "failure" },
      { key: "stressNote", label: "Event (what happened)", type: "text", wide: true },
      { key: "stressLog", label: "Stress log", type: "long", wide: true },
      { key: "majorEvent", label: "Major event (optional)", type: "text", wide: true },
      { key: "majorTrigger", label: "Specific trigger", type: "text", wide: true },
      { key: "majorEffect", label: "One concrete effect", type: "text", wide: true },
      { key: "majorResponse", label: "Character response", type: "text", wide: true },
      { key: "majorSupport", label: "Support / review (in-world date)", type: "text", wide: true },
      { key: "notes", label: "Notes", type: "long", wide: true },
    ],
    summary: (i) => str(i.name) || "Unnamed character",
    actions: [
      {
        id: "stress-event",
        label: "Apply stress event",
        run: (i) => {
          const gain = stressGained(str(i.stressIntensity) as Intensity, str(i.stressOutcome) as Outcome);
          const before = num(i.stress);
          const after = clampStress(before + gain);
          const p = stressP(i);
          const band = p > 0 ? ` (${bandName(stressBand(after, thresholds(p)))})` : "";
          const line = `${new Date().toISOString().slice(0, 10)} ${str(i.stressNote).trim() || "Pressure event"}: ${str(i.stressIntensity)} intensity, ${OUTCOME_LABELS[str(i.stressOutcome) as Outcome].toLowerCase()}, +${gain}. Stress ${before} to ${after}${band}.`;
          return { stress: after, stressNote: "", stressLog: [str(i.stressLog), line].filter(Boolean).join("\n") };
        },
      },
      recover("stress-quiet-hour", "Quiet hour", "quiet hour", ""),
      recover("stress-sleep", "Eight-hour sleep", "eight-hour sleep", "Instead of hourly recovery for those same hours."),
      recover("stress-support", "Supportive interaction", "supportive", "Once daily, only if the appropriate skill succeeds."),
    ],
    badges: (i) => [`HP ${num(i.hp)}/${num(i.maxHp)}`, `Stress ${num(i.stress)}${stressP(i) ? " " + bandName(stressBand(num(i.stress), thresholds(stressP(i)))) : ""}`, ...(i.injury && i.injury !== "none" ? [cap(str(i.injury))] : [])],
    hints: (i) => {
      const sev = (INJURIES as string[]).includes(str(i.injury)) ? (str(i.injury) as InjurySeverity) : "none";
      const pen = injuryPenalty(sev);
      return [...(pen ? [`${cap(sev)} injury: ${pen} to directly affected tasks, applied once (F13).`] : []), ...stressHints(i)];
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
      // What the GM chooses to tell players about this NPC as a contact. Only these fields are ever sent; nothing above is.
      { key: "shareContact", label: "Share as a contact with players", type: "bool", default: false },
      { key: "contactTo", label: "Contact shared with (character names, comma separated; blank is the whole party)", type: "text", wide: true },
      { key: "contactOccupation", label: "Contact: occupation they know", type: "text" },
      { key: "contactAffiliation", label: "Contact: affiliation they know", type: "text" },
      { key: "contactReach", label: "Contact: how to reach them", type: "text", wide: true },
      { key: "contactLocation", label: "Contact: last known location", type: "text" },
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
      // Player-facing part: only these three fields are ever sent to a player, and only when sharing is on.
      { key: "shareClue", label: "Share with players", type: "bool", default: false },
      { key: "clueTo", label: "Shared with (blank is the whole party; character names separated by commas)", type: "text" },
      { key: "clueTitle", label: "Player-facing title", type: "text" },
      { key: "clueText", label: "What the players see", type: "text", wide: true, placeholder: "Write it as the characters would learn it. Nothing else of this clue is sent." },
      { key: "clueWhere", label: "Where it was found (players see this)", type: "text" },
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
      { key: "to", label: "Shared with (character names, comma separated; blank is the whole party)", type: "text", wide: true },
      { key: "body", label: "Text", type: "long", wide: true },
      // Comma-separated ids of images kept on this device (lib/handoutImages.ts).
      { key: "images", label: "Images", type: "text", hidden: true },
    ],
    summary: (i) => str(i.title) || "Untitled handout",
    badges: (i) => [...(str(i.images) ? [`${str(i.images).split(",").filter(Boolean).length} image${str(i.images).split(",").filter(Boolean).length === 1 ? "" : "s"}`] : []), i.revealed ? `Revealed${i.revealedAt ? " " + str(i.revealedAt) : ""}` : "Not revealed"],
    onEdit: (item, patch) =>
      patch.revealed === true && !item.revealedAt ? { ...patch, revealedAt: new Date().toISOString().slice(0, 10) } : patch.revealed === false ? { ...patch, revealedAt: "" } : patch,
  },
  {
    key: "markets",
    testId: "market",
    title: "Market tracker",
    singular: "market listing",
    empty: "No market listings yet.",
    fields: [
      { key: "market", label: "Market", type: "text" },
      { key: "date", label: "Era / date", type: "text" },
      { key: "tender", label: "Accepted tender", type: "text" },
      { key: "item", label: "Item", type: "text" },
      { key: "stock", label: "Stock", type: "text" },
      { key: "scarcity", label: "Scarcity", type: "select", options: SCARCITY.map((v) => ({ value: v, label: v })), default: SCARCITY[0] },
      { key: "quote", label: "Quote", type: "text" },
      { key: "access", label: "Access", type: "text" },
      { key: "counterparty", label: "Counterparty", type: "text" },
      { key: "result", label: "Trade result", type: "long", wide: true },
    ],
    summary: (i) => [str(i.item), str(i.market)].filter(Boolean).join(" · ") || "Unnamed listing",
    badges: (i) => [str(i.scarcity)].filter(Boolean),
    hints: (i) => {
      const row = scarcityRows.find((r) => r[0] === str(i.scarcity));
      return row ? [`${row[0]}: price guidance ${row[1]}. ${row[2]}. This is market guidance, not a global era-wide price change.`] : [];
    },
  },
  {
    key: "missions",
    testId: "mission",
    title: "Missions and jobs",
    singular: "job",
    empty: "No jobs yet. Add one, or let the weekly jobs appear as the calendar moves on.",
    fields: [
      { key: "title", label: "The job", type: "text", wide: true },
      { key: "status", label: "Status", type: "select", options: opts(["draft", "published", "withdrawn", "closed"]), default: "draft" },
      { key: "where", label: "Where", type: "text" },
      { key: "client", label: "Client", type: "text" },
      { key: "stakes", label: "Stakes and deadline", type: "text", wide: true },
      { key: "deadlineDay", label: "Deadline (calendar day, 0 for none)", type: "number", min: 0, max: 99999, default: 0 },
      { key: "approaches", label: "Approaches (comma separated)", type: "text", wide: true },
      { key: "pay", label: "Pay in kind (what the GM offers)", type: "text", wide: true },
      { key: "payAmount", label: "Money to pay each assigned character, optional ($)", type: "text", default: "" },
      { key: "payAccount", label: "Pay into", type: "select", options: opts(["bank", "cash"]), default: "bank" },
      { key: "summary", label: "Details players can read", type: "long", wide: true },
      { key: "audience", label: "Who sees it", type: "select", options: [{ value: "public", label: "Everyone on the board" }, { value: "targeted", label: "Only the characters named below" }], default: "public" },
      { key: "targets", label: "Characters named (names, comma separated)", type: "text", wide: true },
      { key: "outcome", label: "Outcome players can read (when closing)", type: "long", wide: true },
      { key: "gmNotes", label: "GM notes (never sent to players)", type: "long", wide: true },
      { key: "source", label: "Source", type: "select", options: opts(["gm", "generated"]), default: "gm", hidden: true },
      { key: "templateId", label: "Template", type: "text", hidden: true },
      { key: "week", label: "Week", type: "number", min: 0, max: 99999, default: 0, hidden: true },
      { key: "assigned", label: "Assigned", type: "text", hidden: true },
      { key: "declined", label: "Declined", type: "text", hidden: true },
      { key: "paidCents", label: "Paid", type: "number", min: 0, max: 100000000000, default: 0, hidden: true },
    ],
    summary: (i) => str(i.title) || "Untitled job",
    badges: (i) => [str(i.status), ...(i.source === "generated" ? ["weekly job"] : []), ...(str(i.assigned) ? [`${str(i.assigned).split(",").filter(Boolean).length} assigned`] : []), ...(i.audience === "targeted" ? ["named characters only"] : [])],
    hints: (i) => (i.status === "published" ? ["On the board now: players with sharing on can see this and apply."] : i.status === "draft" ? ["A draft is not shown to players until you publish it."] : []),
    actions: [
      { id: "publish", label: "Publish", run: (i) => (i.status === "published" ? null : { status: "published" }) },
      { id: "withdraw", label: "Withdraw", run: (i) => (i.status === "published" ? { status: "withdrawn" } : null) },
      { id: "close", label: "Close", run: (i) => (i.status === "closed" ? null : { status: "closed" }) },
    ],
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
