/**
 * Character sheets, saved on this device (separate from the campaign file).
 * The numbers come from @blackbox/engines; the sheet stores only what the
 * player chose (attributes and skill points), never a derived value.
 */
import { withTrade, withoutTrade, validateAge, type AgeTrade, RESOLVE_MAX, RESOLVE_REFRESH, agingReviewIssues, agingShifts, earnResolve, refreshResolve, spendResolve, type AgingReview, ATTRIBUTES, ATTRIBUTE_CAP, CREDIT_MODES, attributeCheckIssues, marksFromHours, resolveAttributeCheck, resolveSkillCheck, skillLines, MAX_LEVEL, SKILLS, TIERS, blankAttributes, competencyById, equipmentById, advanceIssues, conditionNames, competencyLines, effectiveLevels, occupationById, validateEntry, type Assessment, type Attribute, type Attributes, type Issue, type SkillLine, type LedgerEntry, type SettingId, type SkillAllocation, type Tier } from "@blackbox/engines";
import { readJson, writeJson } from "@blackbox/shared-ui";
import { parseOptionalRuleSwitches, type OptionalRuleSwitches } from "@blackbox/rules";
import { parseDossier, parseSheetTables, type SheetTables } from "./sheetData";
import { parseStartingStanding, type StartingStanding } from "./campaignFile";

/** Largest portrait kept with a character, in characters of its data URL (about 700 KB). */
export const PORTRAIT_MAX_CHARS = 950_000;

/** Worst-injury scale (F13). */
export const INJURIES = ["none", "minor", "moderate", "severe", "critical"] as const;


export interface HistoryEntry {
  id: string;
  date: string;
  kind: "start-play" | "gm-fix" | "assessment" | "skill-check" | "attribute-check" | "aging-review";
  /** Who: the GM for fixes and assessments. */
  by: string;
  note: string;
  /** What changed, in words. */
  changes: string[];
  /** Version of the character after this change. */
  version: number;
}

/** A skill mark (F10B): one chance to advance a general skill, earned by a scenario or by 40 hours of practice. */
export interface SkillMark {
  id: string;
  skill: string;
  source: "scenario" | "downtime";
  /** What happened (stakes or feedback), or the practice behind it. */
  evidence: string;
  date: string;
  state: "open" | "spent";
}
/** The result of resolving one mark. The increase and value after are computed from the rolls, never typed in. */
export interface SkillCheck {
  id: string;
  markId: string;
  skill: string;
  before: number;
  /** Null when the skill was already at the cap and needed no roll. */
  d100: number | null;
  d20: number | null;
  increase: number;
  after: number;
  date: string;
}
/** One attribute checkpoint (F10B): at most one per character per in-world month. */
export interface AttributeCheck {
  id: string;
  attribute: Attribute;
  month: string;
  evidence: string;
  hours: number;
  approval: string;
  before: number;
  d100: number;
  after: number;
  date: string;
}

export interface Character {
  id: string;
  name: string;
  player: string;
  occupation: string;
  /** Occupation roster entry (O-nnn) the occupational points came from, or "". */
  occupationId: string;
  /** Setting whose budgets apply (set by the occupation, editable). */
  setting: SettingId;
  /** Occupation grants left out for lack of documented history (competency IDs). */
  excluded: string[];
  /** F10B advancement in play: skill marks and their results, attribute checkpoints, and total downtime practice hours per skill. */
  marks: SkillMark[];
  skillChecks: SkillCheck[];
  attributeChecks: AttributeCheck[];
  practice: Record<string, number>;
  /** Personally acquired competency level per ID (1–5). */
  competencies: Record<string, number>;
  /** Resource tier (GM sets it per campaign), kit items left out (constrained), extra catalogue items, GM-approved items. */
  tier: Tier;
  /** Who chose the tier: the player, or the GM's campaign file (then campaignId and campaignName say which campaign). */
  tierSource: "player" | "campaign";
  campaignId: string;
  campaignName: string;
  /** Starting faction standing from the campaign file (read only; empty when the campaign sets none). Moves in play are the GM's, in GM Command. */
  startingStanding: StartingStanding[];
  /** The optional rule switches of the campaign file this character was built under (read only; empty means all defaults). */
  campaignRules: OptionalRuleSwitches;
  /** Resolve (F28A, optional module): 0 to the maximum, a play resource. Only used when the campaign turns on the individual pool. */
  resolve: number;
  /** Logged long-campaign aging reviews (F07A 2.3, optional): attribute points moved, total unchanged. */
  agingReviews: AgingReview[];
  /** Answers to the optional personal identity prompts (F07A), by prompt name. No mechanical effect. */
  identityPrompts: Record<string, string>;
  omitted: string[];
  extraItems: string[];
  approved: string[];
  /** GM build: set by the GM so this character may take restricted or rare gear and weapons without per-item approval. */
  gmBuild: boolean;
  /** Armor pieces worn, and the single armor value 0–3 applied once per hit (F12). */
  armorWorn: string[];
  armor: number;
  /** Starting cash in dollars (Blackbox Protocol); bank deposits are the rest of the funds. */
  cash: number;
  /** One plausible contact, and the access record for an employer or community facility (F07.8). */
  contact: string;
  access: string;
  /** Personal effects: not catalogued, no stats. */
  effects: string;
  concept: string;
  background: string;
  attributes: Attributes;
  skills: Record<string, SkillAllocation>;
  notes: string;
  /** Current Health and Stamina; -1 = full (never restored by recalculation, only clamped, F07.7). */
  health: number;
  stamina: number;
  /** Stress 0–100 (starts at zero, F07.7), worst current injury (F13). */
  stress: number;
  injury: string;
  /** Active conditions (F20A effect names), a tick list for the table; nothing is applied automatically. */
  conditions: string[];
  /** Starting age (F07A 2.4, 0 = not recorded) and the one age trade taken at creation (already in the attributes), if any. */
  startingAge: number;
  /** Portrait: a small picture as a data URL (imported or a built-in one), or "" for none (the frame prints empty). */
  portrait: string;
  /** Where the character came from: made in the creator, a pregen, or a Quick NPC. Pregens and NPCs print page 1 only by default. */
  origin: "pc" | "pregen" | "npc";
  /** Total starting funds in dollars; 0 = the rules' default (the GM may override per campaign). */
  startingFunds: number;
  /** Free-text dossier fields and the sheet's tables (see sheetData). */
  dossier: Record<string, string>;
  sheetTables: SheetTables;
  ageTrade: AgeTrade | null;
  /** The Party at a glance entry this sheet was added to, or "". */
  partyId: string;
  /** True once play has started: creation choices are then locked, and only the GM can fix them (with a logged note). */
  playStarted: boolean;
  /** Training ledger entries, assessments, and the levels earned by passed assessments (on top of creation levels). */
  ledger: LedgerEntry[];
  assessments: Assessment[];
  advanced: Record<string, number>;
  /** Log of play-time changes: GM fixes, passed assessments, the start of play. */
  history: HistoryEntry[];
  /** Save counter and last-save time, so two copies of one character can be compared (newer wins, never silently). */
  version: number;
  updatedAt: string;
}

const uid = () => Math.random().toString(36).slice(2, 10);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const ids = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && !!equipmentById(x)) : []);
const num = (v: unknown, fallback = 0) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : fallback);

export function blankCharacter(seed: Partial<Character> = {}): Character {
  return { id: uid(), name: "", player: "", occupation: "", occupationId: "", tier: "ordinary", tierSource: "player", campaignId: "", campaignName: "", startingStanding: [], campaignRules: {}, resolve: RESOLVE_REFRESH, agingReviews: [], identityPrompts: {}, omitted: [], extraItems: [], approved: [], gmBuild: false, armorWorn: [], armor: 0, cash: 0, contact: "", access: "", effects: "", setting: "BP", excluded: [], competencies: {}, concept: "", background: "", attributes: blankAttributes(), skills: {}, notes: "", health: -1, stamina: -1, stress: 0, injury: "none", conditions: [], startingAge: 0, portrait: "", origin: "pc", startingFunds: 0, dossier: {}, sheetTables: {}, ageTrade: null, partyId: "", playStarted: false, ledger: [], assessments: [], advanced: {}, marks: [], skillChecks: [], attributeChecks: [], practice: {}, history: [], version: 1, updatedAt: new Date().toISOString(), ...seed };
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object";
const isEntry = (v: unknown): v is LedgerEntry =>
  isObj(v) && typeof v.id === "string" && typeof v.date === "string" && typeof v.source === "string" && !!competencyById(String(v.competencyId)) && typeof v.level === "number" && typeof v.actualHours === "number" && CREDIT_MODES.some((m) => m.id === v.mode) && typeof v.evidence === "string" && typeof v.approver === "string" && typeof v.gmApproved === "boolean";
const isAssessment = (v: unknown): v is Assessment =>
  isObj(v) && typeof v.id === "string" && !!competencyById(String(v.competencyId)) && typeof v.level === "number" && typeof v.date === "string" && (v.result === "pass" || v.result === "fail") && typeof v.note === "string" && typeof v.override === "boolean";
const dateOk = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
const skillNames = new Set(SKILLS.map((s) => s.name));
const isMark = (v: unknown): v is SkillMark =>
  isObj(v) && typeof v.id === "string" && skillNames.has(String(v.skill)) && (v.source === "scenario" || v.source === "downtime") && typeof v.evidence === "string" && dateOk(v.date) && (v.state === "open" || v.state === "spent");
const isSkillCheck = (v: unknown): v is SkillCheck =>
  isObj(v) && typeof v.id === "string" && typeof v.markId === "string" && skillNames.has(String(v.skill)) && typeof v.before === "number" && (v.d100 === null || typeof v.d100 === "number") && (v.d20 === null || typeof v.d20 === "number") && typeof v.increase === "number" && typeof v.after === "number" && dateOk(v.date);
const isAttributeCheck = (v: unknown): v is AttributeCheck =>
  isObj(v) && typeof v.id === "string" && (ATTRIBUTES as readonly string[]).includes(String(v.attribute)) && typeof v.month === "string" && typeof v.evidence === "string" && typeof v.hours === "number" && typeof v.approval === "string" && typeof v.before === "number" && typeof v.d100 === "number" && typeof v.after === "number" && dateOk(v.date);
const isHistory = (v: unknown): v is HistoryEntry =>
  isObj(v) && typeof v.id === "string" && typeof v.date === "string" && (v.kind === "start-play" || v.kind === "gm-fix" || v.kind === "assessment" || v.kind === "skill-check" || v.kind === "attribute-check" || v.kind === "aging-review") && typeof v.by === "string" && typeof v.note === "string" && typeof v.version === "number";

/** Accept anything saved, keeping only known fields. */
export function normalizeCharacter(raw: unknown): Character {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>;
  const attributes = blankAttributes();
  for (const a of ATTRIBUTES) attributes[a] = num(r.attributes?.[a], attributes[a]);
  const skills: Record<string, SkillAllocation> = {};
  for (const s of SKILLS) {
    const x = r.skills?.[s.name];
    if (x) skills[s.name] = { occupational: num(x.occupational), personal: num(x.personal) };
  }
  return {
    id: str(r.id) || uid(),
    name: str(r.name), player: str(r.player), occupation: str(r.occupation), occupationId: str(r.occupationId), concept: str(r.concept),
    background: str(r.background), attributes, skills, notes: str(r.notes),
    setting: r.setting === "SL" || r.setting === "DZ" ? r.setting : "BP",
    excluded: Array.isArray(r.excluded) ? r.excluded.filter((x: unknown) => typeof x === "string") : [],
    competencies: Object.fromEntries(
      Object.entries((r.competencies && typeof r.competencies === "object" ? r.competencies : {}) as Record<string, unknown>)
        .filter(([id, lv]) => competencyById(id) && typeof lv === "number" && lv >= 1 && lv <= MAX_LEVEL)
        .map(([id, lv]) => [id, Math.round(lv as number)]),
    ),
    tier: TIERS.includes(r.tier) ? r.tier : "ordinary",
    tierSource: r.tierSource === "campaign" && str(r.campaignId) ? "campaign" : "player",
    campaignId: str(r.campaignId), campaignName: str(r.campaignName), startingStanding: parseStartingStanding(r.startingStanding), campaignRules: parseOptionalRuleSwitches(r.campaignRules),
    resolve: typeof r.resolve === "number" && Number.isFinite(r.resolve) ? Math.min(RESOLVE_MAX, Math.max(0, Math.round(r.resolve))) : RESOLVE_REFRESH,
    agingReviews: Array.isArray(r.agingReviews) ? r.agingReviews.filter((x: unknown) => isObj(x) && typeof x.id === "string" && typeof x.date === "string" && ATTRIBUTES.includes(x.from as Attribute) && ATTRIBUTES.includes(x.to as Attribute) && typeof x.points === "number" && typeof x.note === "string").map((x: AgingReview) => ({ id: x.id, date: x.date, from: x.from, to: x.to, points: Math.round(x.points), note: x.note })) : [],
    identityPrompts: Object.fromEntries(Object.entries((r.identityPrompts && typeof r.identityPrompts === "object" ? r.identityPrompts : {}) as Record<string, unknown>).filter(([k, v]) => typeof v === "string" && k.length < 60).map(([k, v]) => [k, (v as string).slice(0, 2000)])),
    omitted: ids(r.omitted), extraItems: ids(r.extraItems), approved: ids(r.approved), gmBuild: r.gmBuild === true,
    armorWorn: ids(r.armorWorn), armor: Math.min(3, Math.max(0, num(r.armor))),
    cash: Math.max(0, num(r.cash)), contact: str(r.contact), access: str(r.access), effects: str(r.effects),
    health: num(r.health, -1), stamina: num(r.stamina, -1), stress: Math.min(100, Math.max(0, num(r.stress))),
    injury: (INJURIES as readonly string[]).includes(r.injury) ? r.injury : "none", partyId: str(r.partyId),
    origin: r.origin === "pregen" || r.origin === "npc" ? r.origin : "pc",
    startingFunds: typeof r.startingFunds === "number" && Number.isFinite(r.startingFunds) && r.startingFunds > 0 && r.startingFunds <= 10_000_000 ? Math.round(r.startingFunds) : 0,
    dossier: parseDossier(r.dossier),
    sheetTables: parseSheetTables(r.sheetTables),
    portrait: typeof r.portrait === "string" && /^data:image\/(png|jpeg|webp|svg\+xml)[;,]/.test(r.portrait) && r.portrait.length <= PORTRAIT_MAX_CHARS ? r.portrait : "",
    startingAge: typeof r.startingAge === "number" && Number.isInteger(r.startingAge) && r.startingAge >= 0 && r.startingAge < 200 ? r.startingAge : 0,
    ageTrade: isObj(r.ageTrade) && ATTRIBUTES.includes(r.ageTrade.from as Attribute) && ATTRIBUTES.includes(r.ageTrade.to as Attribute) && r.ageTrade.from !== r.ageTrade.to && typeof r.ageTrade.points === "number" && Number.isInteger(r.ageTrade.points) && r.ageTrade.points >= 1 && r.ageTrade.points <= 5 ? { from: r.ageTrade.from as Attribute, to: r.ageTrade.to as Attribute, points: r.ageTrade.points } : null,
    conditions: Array.isArray(r.conditions) ? conditionNames.filter((n) => r.conditions.includes(n)) : [],
    playStarted: r.playStarted === true,
    ledger: Array.isArray(r.ledger) ? r.ledger.filter(isEntry).map((e: LedgerEntry) => ({ ...e })) : [],
    assessments: Array.isArray(r.assessments) ? r.assessments.filter(isAssessment).map((a: Assessment) => ({ ...a })) : [],
    advanced: Object.fromEntries(Object.entries((r.advanced && typeof r.advanced === "object" ? r.advanced : {}) as Record<string, unknown>).filter(([id, lv]) => competencyById(id) && typeof lv === "number" && lv >= 1 && lv <= MAX_LEVEL).map(([id, lv]) => [id, Math.round(lv as number)])),
    marks: Array.isArray(r.marks) ? r.marks.filter(isMark).map((m: SkillMark) => ({ ...m })) : [],
    skillChecks: Array.isArray(r.skillChecks) ? r.skillChecks.filter(isSkillCheck).map((x: SkillCheck) => ({ ...x })) : [],
    attributeChecks: Array.isArray(r.attributeChecks) ? r.attributeChecks.filter(isAttributeCheck).map((x: AttributeCheck) => ({ ...x })) : [],
    practice: Object.fromEntries(Object.entries((r.practice && typeof r.practice === "object" ? r.practice : {}) as Record<string, unknown>).filter(([s, h]) => skillNames.has(s) && typeof h === "number" && h > 0).map(([s, h]) => [s, Math.floor(h as number)])),
    history: Array.isArray(r.history) ? r.history.filter(isHistory).map((h: HistoryEntry) => ({ ...h, changes: Array.isArray(h.changes) ? h.changes.filter((x) => typeof x === "string") : [] })) : [],
    version: Math.max(1, num(r.version, 1)), updatedAt: str(r.updatedAt) || new Date(0).toISOString(),
  };
}

/** Every competency level the character has now: creation levels plus levels earned by passed assessments. */
export function levelsOf(c: Character): Record<string, number> {
  const lines = competencyLines({ grants: occupationById(c.occupationId)?.grants ?? [], excluded: c.excluded, personal: c.competencies });
  return Object.fromEntries(effectiveLevels(lines, c.advanced).map((l) => [l.id, l.level]));
}

const today = () => new Date().toISOString().slice(0, 10);

/** Points earned in play per skill, from the results of skill checkpoints (F10B). */
export function skillGainsOf(c: Character): Record<string, number> {
  const out: Record<string, number> = {};
  for (const k of c.skillChecks) if (k.increase > 0) out[k.skill] = (out[k.skill] ?? 0) + k.increase;
  return out;
}
/** Attribute points earned in play: one per successful attribute checkpoint. */
export function attributeGainsOf(c: Character): Partial<Record<Attribute, number>> {
  const out: Partial<Record<Attribute, number>> = {};
  for (const k of c.attributeChecks) if (k.after > k.before) out[k.attribute] = (out[k.attribute] ?? 0) + (k.after - k.before);
  return out;
}
/** The attributes as they stand now: the creation scores plus what checkpoints earned (ceiling 100). Skill bases and derived statistics follow these. */
export function effectiveAttributesOf(c: Character): Attributes {
  const gains = attributeGainsOf(c);
  const out = { ...c.attributes };
  const shifts = agingShifts(c.agingReviews);
  for (const a of ATTRIBUTES) out[a] = Math.min(ATTRIBUTE_CAP, Math.max(1, c.attributes[a] + (gains[a] ?? 0) + (shifts[a] ?? 0)));
  return out;
}
/** The skill lines as they stand now (creation points, attribute rises and checkpoint gains). */
export function currentSkillLines(c: Character): SkillLine[] {
  return skillLines(effectiveAttributesOf(c), c.skills, skillGainsOf(c));
}
/** Open marks in the order they must be resolved: oldest first (F10B section 2). */
export function openMarks(c: Character): SkillMark[] {
  return c.marks.map((m, i) => ({ m, i })).filter(({ m }) => m.state === "open").sort((a, b) => (a.m.date < b.m.date ? -1 : a.m.date > b.m.date ? 1 : a.i - b.i)).map(({ m }) => m);
}

export class CharacterStore {
  list = $state<Character[]>([]);
  constructor(private readonly key: string) {
    this.list = ((readJson<unknown[]>(key) ?? []) as unknown[]).map(normalizeCharacter);
  }
  selectedId = $state("");

  get selected(): Character | undefined {
    return this.list.find((c) => c.id === this.selectedId) ?? this.list[0];
  }
  private save() {
    writeJson(this.key, this.list);
  }
  add(seed: Partial<Character> = {}): string {
    const c = blankCharacter({ name: `Character ${this.list.length + 1}`, ...seed });
    this.list = [...this.list, c];
    this.selectedId = c.id;
    this.save();
    return c.id;
  }
  edit(id: string, patch: Partial<Character>) {
    this.list = this.list.map((c) => (c.id === id ? { ...c, ...patch, version: c.version + 1, updatedAt: new Date().toISOString() } : c));
    this.save();
  }
  setAttribute(id: string, key: keyof Attributes, value: number) {
    const c = this.list.find((x) => x.id === id);
    if (c) this.edit(id, { attributes: { ...c.attributes, [key]: Math.round(value) } });
  }
  setDossier(id: string, key: string, value: string) {
    const c = this.list.find((x) => x.id === id);
    if (!c) return;
    const next = { ...c.dossier };
    if (value.trim()) next[key] = value.slice(0, 2000);
    else delete next[key];
    this.edit(id, { dossier: parseDossier(next) });
  }
  /** Replace one sheet table's rows (blank rows are dropped). */
  setSheetTable(id: string, key: string, rows: string[][]) {
    const c = this.list.find((x) => x.id === id);
    if (c) this.edit(id, { sheetTables: parseSheetTables({ ...c.sheetTables, [key]: rows }) });
  }
  /** Set or clear (empty) the portrait. Anything that is not a small image data URL is refused. */
  setPortrait(id: string, dataUrl: string): boolean {
    if (dataUrl && !(/^data:image\/(png|jpeg|webp|svg\+xml)[;,]/.test(dataUrl) && dataUrl.length <= PORTRAIT_MAX_CHARS)) return false;
    this.edit(id, { portrait: dataUrl });
    return true;
  }
  setStartingAge(id: string, age: number) {
    this.edit(id, { startingAge: Number.isFinite(age) ? Math.max(0, Math.round(age)) : 0 });
  }
  /**
   * Take the age trade (F07A 2.4): the points move between attributes (total unchanged) and the trade is recorded.
   * Returns the problems that stopped it, empty on success. A trade already taken is undone first, so there is only ever one.
   */
  setAgeTrade(id: string, trade: AgeTrade): string[] {
    const c = this.list.find((x) => x.id === id);
    if (!c) return [];
    const problems = validateAge(c.startingAge, trade).filter((f) => f.severity === "error").map((f) => f.message);
    if (!c.startingAge) return problems.length ? problems : ["Record a starting age first."];
    if (problems.length) return problems;
    const base = c.ageTrade ? withoutTrade(c.attributes, c.ageTrade) : c.attributes;
    const next = base && withTrade(base, trade);
    if (!next) return ["That trade would take an attribute outside 15 to 80."];
    this.edit(id, { attributes: next, ageTrade: { ...trade } });
    return [];
  }
  /** Take the age trade back: the points return to where they came from. */
  clearAgeTrade(id: string): string[] {
    const c = this.list.find((x) => x.id === id);
    if (!c?.ageTrade) return [];
    const back = withoutTrade(c.attributes, c.ageTrade);
    if (!back) return ["Taking the trade back would take an attribute outside 15 to 80; adjust the attributes first."];
    this.edit(id, { attributes: back, ageTrade: null });
    return [];
  }
  setSkill(id: string, skill: string, pool: keyof SkillAllocation, value: number) {
    const c = this.list.find((x) => x.id === id);
    if (!c) return;
    const cur = c.skills[skill] ?? { occupational: 0, personal: 0 };
    this.edit(id, { skills: { ...c.skills, [skill]: { ...cur, [pool]: Math.max(0, Math.round(value) || 0) } } });
  }
  /** Apply an occupation: its primary allocation replaces the occupational points. */
  setOccupation(id: string, occupationId: string, name: string, skills: Record<string, SkillAllocation>, setting: SettingId) {
    this.edit(id, { occupationId, occupation: name, skills, setting, excluded: [], omitted: [] });
  }
  setCompetency(id: string, competencyId: string, level: number) {
    const c = this.list.find((x) => x.id === id);
    if (!c) return;
    const next = { ...c.competencies };
    if (level >= 1) next[competencyId] = Math.min(MAX_LEVEL, Math.round(level));
    else delete next[competencyId];
    this.edit(id, { competencies: next });
  }
  /** Toggle an ID in one of the character's ID lists (omitted kit items, extra items, approvals). */
  toggle(id: string, key: "omitted" | "extraItems" | "approved" | "armorWorn", itemId: string) {
    const c = this.list.find((x) => x.id === id);
    if (c) this.edit(id, { [key]: c[key].includes(itemId) ? c[key].filter((x) => x !== itemId) : [...c[key], itemId] } as Partial<Character>);
  }
  /** Tick or untick an active condition (F20A). Informational only. */
  toggleCondition(id: string, name: string) {
    const c = this.list.find((x) => x.id === id);
    if (c && conditionNames.includes(name)) this.edit(id, { conditions: c.conditions.includes(name) ? c.conditions.filter((x) => x !== name) : conditionNames.filter((n) => n === name || c.conditions.includes(n)) });
  }
  /** Resolve (F28A): set directly (0 to the maximum), earn one, spend one, or the start-of-session refresh. */
  setResolve(id: string, action: "earn" | "spend" | "refresh"): string | null {
    const c = this.list.find((x) => x.id === id);
    if (!c) return "No such character.";
    if (action === "spend") {
      const n = spendResolve(c.resolve);
      if (n === null) return "No Resolve to spend.";
      this.edit(id, { resolve: n });
    } else this.edit(id, { resolve: action === "earn" ? earnResolve(c.resolve) : refreshResolve(c.resolve) });
    return null;
  }
  /** Log a long-campaign aging review (F07A 2.3): moves attribute points, never changes the total, and is a history entry. */
  logAgingReview(id: string, req: { date: string; from: Attribute; to: Attribute; points: number; note: string; ageConfirmed: boolean }): string[] {
    const c = this.list.find((x) => x.id === id);
    if (!c) return ["No such character."];
    const errors = agingReviewIssues(req, effectiveAttributesOf(c), c.agingReviews, ATTRIBUTE_CAP);
    if (errors.length) return errors;
    const review: AgingReview = { id: uid(), date: req.date, from: req.from, to: req.to, points: Math.round(req.points), note: req.note.trim() };
    const summary = `Aging review ${req.date}: ${review.points} from ${review.from} to ${review.to}. The attribute total does not change; skill bases and derived statistics follow.`;
    this.edit(id, { agingReviews: [...c.agingReviews, review], history: this.log(c, "aging-review", review.note, [summary]) });
    return [];
  }
  toggleGrant(id: string, competencyId: string) {
    const c = this.list.find((x) => x.id === id);
    if (c) this.edit(id, { excluded: c.excluded.includes(competencyId) ? c.excluded.filter((x) => x !== competencyId) : [...c.excluded, competencyId] });
  }
  private log(c: Character, kind: HistoryEntry["kind"], note: string, changes: string[]): HistoryEntry[] {
    return [...c.history, { id: uid(), date: today(), kind, by: kind === "start-play" ? "Player" : "GM", note, changes, version: c.version + 1 }];
  }
  /** Play starts: creation choices lock, and only the GM can fix them from now on. */
  startPlay(id: string) {
    const c = this.list.find((x) => x.id === id);
    if (c && !c.playStarted) this.edit(id, { playStarted: true, history: this.log(c, "start-play", "Play started; creation choices are locked.", []) });
  }
  /** Add a training ledger entry. Returns the problems; nothing is saved while there are any. */
  logTraining(id: string, entry: Omit<LedgerEntry, "id">): Issue[] {
    const c = this.list.find((x) => x.id === id);
    if (!c) return [{ severity: "error", message: "No such character." }];
    const full: LedgerEntry = { ...entry, id: uid() };
    const issues = validateEntry(full, c.ledger);
    if (issues.some((i) => i.severity === "error")) return issues;
    this.edit(id, { ledger: [...c.ledger, full] });
    return issues;
  }
  /** Remove an entry, unless its level has already been earned. */
  removeTraining(id: string, entryId: string): boolean {
    const c = this.list.find((x) => x.id === id);
    const e = c?.ledger.find((x) => x.id === entryId);
    if (!c || !e || (c.advanced[e.competencyId] ?? 0) >= e.level) return false;
    this.edit(id, { ledger: c.ledger.filter((x) => x.id !== entryId) });
    return true;
  }
  /**
   * The GM records an assessment. A pass raises the level (with a required note, and only when sequential level, hours
   * and prerequisites are met, or the GM overrides with a logged note). A failure keeps every credited hour.
   * Returns what blocked it, if anything.
   */
  assess(id: string, a: { competencyId: string; level: number; result: "pass" | "fail"; note: string; override: boolean }): string[] {
    const c = this.list.find((x) => x.id === id);
    if (!c) return ["No such character."];
    const levels = levelsOf(c);
    const blockers = advanceIssues({ competencyId: a.competencyId, currentLevel: levels[a.competencyId] ?? 0, targetLevel: a.level, entries: c.ledger, levelOf: (x) => levels[x] ?? 0 });
    if (a.result === "pass") {
      if (!a.note.trim()) return ["A passed assessment needs a note."];
      if (blockers.length && !a.override) return blockers;
      if (blockers.length && a.override && !a.note.trim()) return ["An override needs a note."];
    }
    const name = competencyById(a.competencyId)?.name ?? a.competencyId;
    const record: Assessment = { id: uid(), competencyId: a.competencyId, level: a.level, date: today(), result: a.result, note: a.note.trim(), override: a.result === "pass" && blockers.length > 0 };
    const changes = a.result === "pass" ? [`${name} raised to level ${a.level}${record.override ? " (GM override)" : ""}`] : [`${name} level ${a.level} assessment failed; hours kept`];
    this.edit(id, {
      assessments: [...c.assessments, record],
      advanced: a.result === "pass" ? { ...c.advanced, [a.competencyId]: a.level } : c.advanced,
      history: this.log(c, "assessment", record.note, changes),
    });
    return [];
  }
  /** Add a scenario mark: one chance to advance a skill used with stakes or feedback. Returns what blocked it. */
  addMark(id: string, m: { skill: string; evidence: string; date: string }): string[] {
    const c = this.list.find((x) => x.id === id);
    if (!c) return ["No such character."];
    if (!c.playStarted) return ["Advancement starts when play starts."];
    const problems = this.markProblems(m);
    if (problems.length) return problems;
    this.edit(id, { marks: [...c.marks, { id: uid(), skill: m.skill, source: "scenario", evidence: m.evidence.trim(), date: m.date, state: "open" }] });
    return [];
  }
  private markProblems(m: { skill: string; evidence: string; date: string }): string[] {
    const out: string[] = [];
    if (!skillNames.has(m.skill)) out.push("Pick one of the 30 skills.");
    if (!m.evidence.trim()) out.push("A mark needs what happened: the stakes or feedback.");
    if (!dateOk(m.date)) out.push("The date must look like 2026-11-30.");
    return out;
  }
  /**
   * Log hours of nonroutine practice in one skill. Every completed 40 hours of the total earns one downtime mark; the
   * rest carries forward. Returns what blocked it, how many marks it earned, and the hours carried.
   */
  addPractice(id: string, p: { skill: string; hours: number; evidence: string; date: string }): { errors: string[]; marks: number; carry: number } {
    const c = this.list.find((x) => x.id === id);
    if (!c) return { errors: ["No such character."], marks: 0, carry: 0 };
    if (!c.playStarted) return { errors: ["Advancement starts when play starts."], marks: 0, carry: 0 };
    const errors = this.markProblems(p);
    if (!Number.isFinite(p.hours) || p.hours <= 0) errors.push("Enter the active hours practiced.");
    if (errors.length) return { errors, marks: 0, carry: c.practice[p.skill] ?? 0 };
    const total = (c.practice[p.skill] ?? 0) + Math.floor(p.hours);
    const earned = marksFromHours(total).marks - c.marks.filter((m) => m.skill === p.skill && m.source === "downtime").length;
    const added: SkillMark[] = Array.from({ length: Math.max(0, earned) }, () => ({ id: uid(), skill: p.skill, source: "downtime" as const, evidence: `${p.evidence.trim()} (${Math.floor(p.hours)} active hours; ${total} in all)`, date: p.date, state: "open" as const }));
    this.edit(id, { practice: { ...c.practice, [p.skill]: total }, marks: [...c.marks, ...added] });
    return { errors: [], marks: added.length, carry: marksFromHours(total).carry };
  }
  /**
   * Resolve the oldest open mark with the rolls (F10B section 2). The increase and the value after come from the rolls.
   * Marks resolve in order, each against the value the last one left. Returns what blocked it, or the result in words.
   */
  resolveMark(id: string, markId: string, d100: number | null, d20: number | null): { errors: string[]; summary?: string } {
    const c = this.list.find((x) => x.id === id);
    if (!c) return { errors: ["No such character."] };
    const open = openMarks(c);
    const mark = open.find((m) => m.id === markId);
    if (!mark) return { errors: ["That mark is not open."] };
    if (open[0].id !== markId) return { errors: [`Resolve marks oldest first: ${open[0].skill} (${open[0].date}) comes first.`] };
    const before = currentSkillLines(c).find((l) => l.skill.name === mark.skill)?.total ?? 0;
    const r = resolveSkillCheck({ before, d100, d20 });
    if (r.status === "invalid") return { errors: [r.error] };
    if (r.status === "pending") return { errors: [r.need === "d100" ? "Enter the D100 roll." : `The D100 beat ${before}: enter the D20 roll for the increase.`] };
    const check: SkillCheck = { id: uid(), markId, skill: mark.skill, before, d100: r.status === "no-roll" ? null : r.d100, d20: r.status === "advanced" ? r.d20 : null, increase: r.after - before, after: r.after, date: today() };
    const summary = r.status === "no-roll" ? `${mark.skill} is at ${before}: no roll needed, mark spent.` : r.status === "failed" ? `${mark.skill} ${before}: D100 ${r.d100} did not beat it. Mark spent, no change.` : `${mark.skill} ${before} to ${r.after}: D100 ${r.d100}, D20 ${r.d20} gives +${r.increase}.`;
    this.edit(id, { marks: c.marks.map((m) => (m.id === markId ? { ...m, state: "spent" as const } : m)), skillChecks: [...c.skillChecks, check], history: this.log(c, "skill-check", mark.evidence, [summary]) });
    return { errors: [], summary };
  }
  /**
   * The monthly attribute checkpoint (F10B section 3). Needs GM approval, evidence, enough hours, one a month and 30 days
   * since the last. A failure uses up the month. Returns what blocked it, or the result in words.
   */
  checkAttribute(id: string, req: { attribute: string; month: string; date: string; hours: number; evidence: string; approval: string; d100: number | null }): { errors: string[]; summary?: string } {
    const c = this.list.find((x) => x.id === id);
    if (!c) return { errors: ["No such character."] };
    if (!c.playStarted) return { errors: ["Advancement starts when play starts."] };
    const errors = attributeCheckIssues(req, c.attributeChecks);
    if (errors.length) return { errors };
    const attribute = req.attribute as Attribute;
    const before = effectiveAttributesOf(c)[attribute];
    const r = resolveAttributeCheck(before, req.d100);
    if (r.status === "invalid") return { errors: [r.error] };
    if (r.status === "pending") return { errors: ["Enter the D100 roll."] };
    const check: AttributeCheck = { id: uid(), attribute, month: req.month, evidence: req.evidence.trim(), hours: Math.round(req.hours), approval: req.approval.trim(), before, d100: r.d100, after: r.after, date: req.date };
    const summary = r.status === "advanced" ? `${attribute} ${before} to ${r.after}: D100 ${r.d100} beat ${before}. Skill bases and derived statistics follow; current Health, Stamina and stress are not refilled.` : `${attribute} stays ${before}: D100 ${r.d100} did not beat it. The month's checkpoint is used and this evidence cannot be reused.`;
    this.edit(id, { attributeChecks: [...c.attributeChecks, check], history: this.log(c, "attribute-check", `${check.evidence} (${check.hours} h, approved by ${check.approval})`, [summary]) });
    return { errors: [], summary };
  }
  /** A GM fix after play started: any change to the character, with a required note and a record of what changed. */
  gmFix(id: string, note: string, patch: Partial<Character>, changes: string[]): string[] {
    const c = this.list.find((x) => x.id === id);
    if (!c) return ["No such character."];
    if (!note.trim()) return ["A GM fix needs a note: what changed and why."];
    this.edit(id, { ...patch, history: this.log(c, "gm-fix", note.trim(), changes) });
    return [];
  }
  /** Bring in an imported character: as a copy under a new ID, or replacing the one with the same ID. Callers ask first. */
  importCharacter(incoming: Character, mode: "replace" | "copy"): string {
    if (mode === "replace" && this.list.some((c) => c.id === incoming.id)) {
      this.list = this.list.map((c) => (c.id === incoming.id ? incoming : c));
      this.selectedId = incoming.id;
      this.save();
      return incoming.id;
    }
    const copy = this.list.some((c) => c.id === incoming.id) ? { ...incoming, id: uid(), name: `${incoming.name || "Character"} (imported copy)`, partyId: "" } : incoming;
    this.list = [...this.list, copy];
    this.selectedId = copy.id;
    this.save();
    return copy.id;
  }
  remove(id: string) {
    this.list = this.list.filter((c) => c.id !== id);
    this.save();
  }
}
export const createCharacterStore = (key: string) => new CharacterStore(key);
