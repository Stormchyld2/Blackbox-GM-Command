/**
 * Character sheets, saved on this device (separate from the campaign file).
 * The numbers come from @blackbox/engines; the sheet stores only what the
 * player chose (attributes and skill points), never a derived value.
 */
import { ATTRIBUTES, CREDIT_MODES, MAX_LEVEL, SKILLS, TIERS, blankAttributes, competencyById, equipmentById, advanceIssues, competencyLines, effectiveLevels, occupationById, validateEntry, type Assessment, type Attributes, type Issue, type LedgerEntry, type SettingId, type SkillAllocation, type Tier } from "@blackbox/engines";
import { readJson, writeJson } from "@blackbox/shared-ui";

/** Worst-injury scale (F13). */
export const INJURIES = ["none", "minor", "moderate", "severe", "critical"] as const;


export interface HistoryEntry {
  id: string;
  date: string;
  kind: "start-play" | "gm-fix" | "assessment";
  /** Who: the GM for fixes and assessments. */
  by: string;
  note: string;
  /** What changed, in words. */
  changes: string[];
  /** Version of the character after this change. */
  version: number;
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
  /** Personally acquired competency level per ID (1–5). */
  competencies: Record<string, number>;
  /** Resource tier (GM sets it per campaign), kit items left out (constrained), extra catalogue items, GM-approved items. */
  tier: Tier;
  /** Who chose the tier: the player, or the GM's campaign file (then campaignId and campaignName say which campaign). */
  tierSource: "player" | "campaign";
  campaignId: string;
  campaignName: string;
  omitted: string[];
  extraItems: string[];
  approved: string[];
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
  return { id: uid(), name: "", player: "", occupation: "", occupationId: "", tier: "ordinary", tierSource: "player", campaignId: "", campaignName: "", omitted: [], extraItems: [], approved: [], armorWorn: [], armor: 0, cash: 0, contact: "", access: "", effects: "", setting: "BP", excluded: [], competencies: {}, concept: "", background: "", attributes: blankAttributes(), skills: {}, notes: "", health: -1, stamina: -1, stress: 0, injury: "none", partyId: "", playStarted: false, ledger: [], assessments: [], advanced: {}, history: [], version: 1, updatedAt: new Date().toISOString(), ...seed };
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object";
const isEntry = (v: unknown): v is LedgerEntry =>
  isObj(v) && typeof v.id === "string" && typeof v.date === "string" && typeof v.source === "string" && !!competencyById(String(v.competencyId)) && typeof v.level === "number" && typeof v.actualHours === "number" && CREDIT_MODES.some((m) => m.id === v.mode) && typeof v.evidence === "string" && typeof v.approver === "string" && typeof v.gmApproved === "boolean";
const isAssessment = (v: unknown): v is Assessment =>
  isObj(v) && typeof v.id === "string" && !!competencyById(String(v.competencyId)) && typeof v.level === "number" && typeof v.date === "string" && (v.result === "pass" || v.result === "fail") && typeof v.note === "string" && typeof v.override === "boolean";
const isHistory = (v: unknown): v is HistoryEntry =>
  isObj(v) && typeof v.id === "string" && typeof v.date === "string" && (v.kind === "start-play" || v.kind === "gm-fix" || v.kind === "assessment") && typeof v.by === "string" && typeof v.note === "string" && typeof v.version === "number";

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
    campaignId: str(r.campaignId), campaignName: str(r.campaignName),
    omitted: ids(r.omitted), extraItems: ids(r.extraItems), approved: ids(r.approved),
    armorWorn: ids(r.armorWorn), armor: Math.min(3, Math.max(0, num(r.armor))),
    cash: Math.max(0, num(r.cash)), contact: str(r.contact), access: str(r.access), effects: str(r.effects),
    health: num(r.health, -1), stamina: num(r.stamina, -1), stress: Math.min(100, Math.max(0, num(r.stress))),
    injury: (INJURIES as readonly string[]).includes(r.injury) ? r.injury : "none", partyId: str(r.partyId),
    playStarted: r.playStarted === true,
    ledger: Array.isArray(r.ledger) ? r.ledger.filter(isEntry).map((e: LedgerEntry) => ({ ...e })) : [],
    assessments: Array.isArray(r.assessments) ? r.assessments.filter(isAssessment).map((a: Assessment) => ({ ...a })) : [],
    advanced: Object.fromEntries(Object.entries((r.advanced && typeof r.advanced === "object" ? r.advanced : {}) as Record<string, unknown>).filter(([id, lv]) => competencyById(id) && typeof lv === "number" && lv >= 1 && lv <= MAX_LEVEL).map(([id, lv]) => [id, Math.round(lv as number)])),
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
