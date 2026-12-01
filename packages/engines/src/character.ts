/**
 * Character sheet maths (F07.2 attribute allocation, F07.7 derived statistics,
 * F09 skills). Pure functions.
 *
 * Creation limits and the 30-skill governing-attribute table are read from the
 * verified rules data in @blackbox/rules, never typed here; the module throws
 * on load if the source text changes shape. The derived-stat formulas are code
 * (they are formulas, not data) and are cross-checked against the GM-05 table
 * and the F07 fixtures in the tests.
 */
import { dataSet, modal, reference, type OccupationEntry, type SettingId } from "@blackbox/rules";

export const ATTRIBUTES = ["STR", "CON", "DEX", "INT", "PER", "WIL", "PRE"] as const;
export type Attribute = (typeof ATTRIBUTES)[number];
export type Attributes = Record<Attribute, number>;

const need = <T>(v: T | null | undefined, what: string): T => {
  if (v === null || v === undefined) throw new Error(`Character rules changed shape: ${what}`);
  return v;
};

const data = dataSet("character");
const creation = need(data.sections.find((s) => s.id === "creation"), "creation section");
const items = creation.lists[0].items;
const find = (re: RegExp, what: string) => need(items.map((i) => re.exec(i)).find(Boolean), what)!;

const attrItem = need(items.find((i) => i.startsWith("Attributes:")), "attribute bullet");
for (const a of ATTRIBUTES) if (!attrItem.includes(a)) throw new Error(`Character rules changed shape: attribute ${a}`);
const attr = need(/Start each at (\d+), distribute (\d+) additional points, reclaim up to (\d+) per attribute at 1:1\. Final total exactly (\d+), each (\d+)–(\d+)\. .*Natural ceiling (\d+)/.exec(attrItem), "attribute rules");
export const CREATION = {
  start: Number(attr[1]),
  distribute: Number(attr[2]),
  reclaimPerAttribute: Number(attr[3]),
  total: Number(attr[4]),
  min: Number(attr[5]),
  max: Number(attr[6]),
  naturalCeiling: Number(attr[7]),
} as const;
const sk = find(/Occupational total (\d+)[:.].*Combined occupational cap (\d+) per skill.*Personal general pool (\d+), maximum (\d+) per skill; underlying creation cap (\d+)/, "skill pools");
export const SKILL_RULES = {
  occupationalTotal: Number(sk[1]),
  occupationalCapPerSkill: Number(sk[2]),
  personalPool: Number(sk[3]),
  personalMaxPerSkill: Number(sk[4]),
  creationCap: Number(sk[5]),
} as const;

export interface Skill {
  name: string;
  attribute: Attribute;
}
const table = need(data.sections.find((s) => s.id === "skills"), "skills section").tables[0];
export const SKILLS: Skill[] = table.rows.map(([name, a]) => {
  if (!(ATTRIBUTES as readonly string[]).includes(a)) throw new Error(`Character rules changed shape: skill ${name} governed by "${a}"`);
  return { name, attribute: a as Attribute };
});
if (SKILLS.length !== 30) throw new Error(`Character rules changed shape: expected 30 skills, found ${SKILLS.length}`);

export function blankAttributes(): Attributes {
  return Object.fromEntries(ATTRIBUTES.map((a) => [a, CREATION.start])) as Attributes;
}

export interface Finding {
  severity: "error" | "warning";
  message: string;
}

/** F07.2: legal allocation = each 15–80, total exactly 350, reclaim ≤ 15 below start. */
export function validateAttributes(a: Attributes): Finding[] {
  const out: Finding[] = [];
  for (const k of ATTRIBUTES) {
    const v = a[k];
    if (!Number.isInteger(v)) out.push({ severity: "error", message: `${k} must be a whole number.` });
    else if (v < CREATION.min || v > CREATION.max) out.push({ severity: "error", message: `${k} ${v} is outside ${CREATION.min}–${CREATION.max}.` });
  }
  const total = ATTRIBUTES.reduce((n, k) => n + a[k], 0);
  if (total !== CREATION.total) out.push({ severity: "error", message: `Attributes total ${total}; they must total exactly ${CREATION.total} (${total > CREATION.total ? `${total - CREATION.total} over` : `${CREATION.total - total} left to spend`}).` });
  return out;
}

export const attributeTotal = (a: Attributes) => ATTRIBUTES.reduce((n, k) => n + a[k], 0);

export interface Derived {
  health: number;
  stamina: number;
  resilience: number;
  initiative: number;
  movementIndex: number;
  walkPerRound: number;
  carryKg: number;
  recovery: number;
}

/** F07.7 / GM-05. Effective attributes in, no rounding beyond the stated floors. */
export function derive(a: Attributes): Derived {
  const movementIndex = Math.floor((a.STR + a.DEX + a.CON) / 3);
  return {
    health: Math.max(1, Math.floor((a.STR + a.CON) / 10)),
    stamina: Math.floor((a.CON + a.WIL) / 2),
    resilience: Math.floor((a.WIL + a.CON) / 2),
    initiative: Math.floor((a.DEX + a.PER) / 2),
    movementIndex,
    walkPerRound: Math.max(1, Math.floor(movementIndex / 5)),
    carryKg: a.STR * 0.5,
    recovery: Math.floor((2 * a.CON + a.WIL) / 3),
  };
}

/** The GM-05 derived-stat formulas as published, for display next to each value. */
export const DERIVED_FORMULAS: Record<keyof Derived, string> = (() => {
  const rows = need(modal("npcs")?.sections.find((s) => s.id === "derived"), "GM-05 derived table").tables[0].rows;
  const get = (label: string) => need(rows.find(([stat]) => stat.toLowerCase().startsWith(label)), `derived row ${label}`)[1];
  return {
    health: get("health"),
    stamina: get("stamina"),
    resilience: get("resilience"),
    initiative: get("initiative"),
    movementIndex: get("movement index"),
    walkPerRound: get("walk"),
    carryKg: get("reference carry"),
    recovery: get("recovery"),
  };
})();

/** Base of a skill: half the governing attribute, rounded down. */
export const skillBase = (a: Attributes, skill: Skill) => Math.floor(a[skill.attribute] / 2);

export interface SkillAllocation {
  occupational: number;
  personal: number;
}

export interface SkillLine {
  skill: Skill;
  base: number;
  occupational: number;
  personal: number;
  /** Points earned in play from skill checkpoints (F10B); zero for a character still being created. */
  gained: number;
  total: number;
}

/**
 * The 30 skill lines. `gains` are points earned from skill checkpoints (F10B); they sit on top of the creation
 * total, which keeps the creation caps. A skill never passes 99 once it has gained. Leave `gains` out while creating.
 */
export function skillLines(a: Attributes, alloc: Record<string, SkillAllocation | undefined>, gains: Record<string, number> = {}): SkillLine[] {
  return SKILLS.map((skill) => {
    const x = alloc[skill.name] ?? { occupational: 0, personal: 0 };
    const base = skillBase(a, skill);
    const gained = gains[skill.name] ?? 0;
    const created = base + x.occupational + x.personal;
    return { skill, base, occupational: x.occupational, personal: x.personal, gained, total: gained > 0 ? Math.min(99, created + gained) : created };
  });
}

/**
 * F07.4: pools, per-skill caps and the creation ceiling. `oneSkillCap` is the age allowance (F07A 2.4):
 * for ages 50 and over one personal skill may take that many points instead of the usual maximum.
 */
export function validateSkills(lines: SkillLine[], oneSkillCap = 0): Finding[] {
  const out: Finding[] = [];
  let occ = 0;
  let per = 0;
  let allowance = oneSkillCap > SKILL_RULES.personalMaxPerSkill ? 1 : 0;
  for (const l of lines) {
    occ += l.occupational;
    per += l.personal;
    if (l.occupational < 0 || l.personal < 0) out.push({ severity: "error", message: `${l.skill.name}: points cannot be negative.` });
    if (l.occupational > SKILL_RULES.occupationalCapPerSkill) out.push({ severity: "error", message: `${l.skill.name}: occupational ${l.occupational} exceeds the ${SKILL_RULES.occupationalCapPerSkill} cap.` });
    if (l.personal > SKILL_RULES.personalMaxPerSkill) {
      if (allowance > 0 && l.personal <= oneSkillCap) allowance--;
      else if (l.personal <= oneSkillCap) out.push({ severity: "error", message: `${l.skill.name}: personal ${l.personal} is over ${SKILL_RULES.personalMaxPerSkill}; the age allowance of ${oneSkillCap} covers one skill only.` });
      else out.push({ severity: "error", message: `${l.skill.name}: personal ${l.personal} exceeds the ${oneSkillCap > SKILL_RULES.personalMaxPerSkill ? oneSkillCap : SKILL_RULES.personalMaxPerSkill} per-skill maximum.` });
    }
    if (l.total > SKILL_RULES.creationCap) out.push({ severity: "error", message: `${l.skill.name}: ${l.total} exceeds the creation cap of ${SKILL_RULES.creationCap}.` });
  }
  if (occ > SKILL_RULES.occupationalTotal) out.push({ severity: "error", message: `Occupational points ${occ} exceed ${SKILL_RULES.occupationalTotal}.` });
  else if (occ < SKILL_RULES.occupationalTotal) out.push({ severity: "warning", message: `${SKILL_RULES.occupationalTotal - occ} occupational points unspent (pick the occupation's distribution from section 6.5).` });
  if (per > SKILL_RULES.personalPool) out.push({ severity: "error", message: `Personal points ${per} exceed the ${SKILL_RULES.personalPool} pool.` });
  else if (per < SKILL_RULES.personalPool) out.push({ severity: "warning", message: `${SKILL_RULES.personalPool - per} personal points unspent.` });
  return out;
}

// ---- occupations (F07.4, F08; notes/OCCUPATION-PACKAGES.md) ----------------

export type { SettingId };
export const OCCUPATIONS: OccupationEntry[] = reference.occupations;
export const SETTING_NAMES: Record<SettingId, string> = { BP: "Blackbox Protocol", SL: "Signal Lost", DZ: "Dead Zone" };

/** Primary budgets per setting, read from the F07 reconciliation bullet ("BP primary 100 (…); SL primary 80 …; DZ primary 60 …"). */
export const PRIMARY_BUDGET: Record<SettingId, number> = (() => {
  const text = need(items.find((i) => i.startsWith("General skills:")), "general skills bullet");
  const m = need(/BP primary (\d+) \(([\d/]+)\); SL primary (\d+) \(([\d/]+)\).*?DZ primary (\d+) \(([\d/]+)\)/.exec(text), "primary budgets");
  return { BP: Number(m[1]), SL: Number(m[3]), DZ: Number(m[5]) };
})();

export const occupationById = (id: string) => OCCUPATIONS.find((o) => o.id === id);

/** Occupational points of an occupation's suggested primary allocation, by skill. */
export function primaryAllocation(o: OccupationEntry): Record<string, number> {
  return Object.fromEntries(o.primary);
}

/** Replace occupational points with the occupation's primary allocation; personal points are kept. */
export function applyOccupation(alloc: Record<string, SkillAllocation>, o: OccupationEntry): Record<string, SkillAllocation> {
  const out: Record<string, SkillAllocation> = {};
  for (const s of SKILLS) {
    const personal = alloc[s.name]?.personal ?? 0;
    const occupational = primaryAllocation(o)[s.name] ?? 0;
    if (personal || occupational) out[s.name] = { occupational, personal };
  }
  return out;
}

/** Occupational points still to place by hand (secondary backgrounds for Signal Lost and Dead Zone, or a custom background). */
export const secondaryRemaining = (alloc: Record<string, SkillAllocation>) =>
  SKILL_RULES.occupationalTotal - Object.values(alloc).reduce((n, x) => n + (x?.occupational ?? 0), 0);

// ---- competencies (F07.5, F09; notes/SKILL-NOTES.md) -----------------------

import type { CompetencyEntry } from "@blackbox/rules";

export const COMPETENCIES: CompetencyEntry[] = reference.competencies;
export const competencyById = (id: string) => COMPETENCIES.find((c) => c.id === id);

const compText = need(items.find((i) => i.startsWith("Competencies:")), "competencies bullet");
// The formulas below are code; these phrases must still be in the rules text or the module refuses to load.
for (const phrase of ["c×[M(L)-M(O)]", "M(0)=0", "M(L)=2^(L-1)", "B(L)=5×max(0,L−1)", "CDR=sum(100×c×(2^L−1))", "unspent competency points expire"]) {
  if (!compText.includes(phrase)) throw new Error(`Character rules changed shape: competency rule "${phrase}" not found`);
}
const budgets = need(/Budget BP(\d+)\/SL(\d+)\/DZ(\d+)/.exec(compText), "competency budgets");
/** Personal competency points per setting. */
export const COMPETENCY_BUDGET: Record<SettingId, number> = { BP: Number(budgets[1]), SL: Number(budgets[2]), DZ: Number(budgets[3]) };
export const MAX_LEVEL = 5;
export const ROMAN_LEVELS = ["—", "I", "II", "III", "IV", "V"];

/** M(0) = 0, M(L) = 2^(L−1). */
export const levelCost = (level: number) => (level <= 0 ? 0 : 2 ** (level - 1));
/** Personal cost of raising a competency of complexity c from occupational level O to level L: c × [M(L) − M(O)]. */
export const personalCost = (c: number, level: number, occupational = 0) => c * (levelCost(level) - levelCost(occupational));
/** Contextual task bonus B(L) = 5 × max(0, L − 1). Highest applicable only, never summed. */
export const competencyBonus = (level: number) => 5 * Math.max(0, level - 1);
/** CDR of one acquired competency: 100 × c × (2^L − 1). Non-spendable. */
export const competencyCdr = (c: number, level: number) => (level <= 0 ? 0 : 100 * c * (2 ** level - 1));

export interface CompetencyChoices {
  /** Occupational grants [id, level] from the chosen occupation. */
  grants: [string, number][];
  /** Grants left out for lack of documented history. */
  excluded: string[];
  /** Personal acquired level per competency ID. */
  personal: Record<string, number>;
}

export interface CompetencyLine {
  id: string;
  competency?: CompetencyEntry;
  /** Occupational level O after merging duplicates (highest, never added). */
  occupational: number;
  /** Acquired level L = max(O, personal). */
  level: number;
  cost: number;
  cdr: number;
  bonus: number;
}

export function competencyLines(choices: CompetencyChoices): CompetencyLine[] {
  const occ = new Map<string, number>();
  for (const [id, level] of choices.grants) if (!choices.excluded.includes(id)) occ.set(id, Math.max(occ.get(id) ?? 0, level));
  const ids = [...new Set([...occ.keys(), ...Object.keys(choices.personal)])];
  return ids.map((id) => {
    const competency = competencyById(id);
    const O = occ.get(id) ?? 0;
    const L = Math.max(O, choices.personal[id] ?? 0);
    const c = competency?.complexity ?? 0;
    return { id, competency, occupational: O, level: L, cost: personalCost(c, L, O), cdr: competencyCdr(c, L), bonus: competencyBonus(L) };
  });
}

export const competencyTotals = (lines: CompetencyLine[]) => ({
  spent: lines.reduce((n, l) => n + l.cost, 0),
  cdr: lines.reduce((n, l) => n + l.cdr, 0),
});

/** F07.5: budget, levels, approvals and the access and prerequisite text to check at the table. */
export function validateCompetencies(lines: CompetencyLine[], setting: SettingId): Finding[] {
  const out: Finding[] = [];
  for (const l of lines) {
    const name = l.competency?.name ?? l.id;
    if (!l.competency) out.push({ severity: "error", message: `${l.id} is not a competency in the catalogue.` });
    if (!Number.isInteger(l.level) || l.level < 0 || l.level > MAX_LEVEL) out.push({ severity: "error", message: `${name}: level must be 1–${MAX_LEVEL}.` });
    const personal = l.level > l.occupational;
    if (personal && l.level >= 4) out.push({ severity: "warning", message: `${name} ${ROMAN_LEVELS[l.level]}: personal level IV or V needs documented history and GM approval.` });
    // Supporting prerequisites are checked by prerequisiteFindings (training.ts), which needs the other competencies held.
    if (personal && l.competency?.access.startsWith("occupational")) out.push({ severity: "warning", message: `${name}: occupational/qualification access needs a credible qualification or equivalent route.` });
  }
  const { spent } = competencyTotals(lines);
  const budget = COMPETENCY_BUDGET[setting];
  if (spent > budget) out.push({ severity: "error", message: `Competency points ${spent} exceed the ${SETTING_NAMES[setting]} budget of ${budget}.` });
  else if (spent < budget) out.push({ severity: "warning", message: `${budget - spent} competency points unspent (unspent points expire).` });
  return out;
}

// ---- competency capacity (CCDD-12) -----------------------------------------

const ccdd = need(dataSet("ccdd").sections.find((x) => x.id === "slots"), "CCDD section");
const ccddText = ccdd.notes.join(" ");
const baseSlots = need(/S\(E\): base active slots (\d+),(\d+),(\d+)/.exec(ccddText), "base slots");
const retraining = need(/career retraining project limit (\d+),(\d+),(\d+)/.exec(ccddText), "retraining limit");
/** Base active learning slots S(E) and career retraining limit R(E) per setting. */
export const BASE_SLOTS: Record<SettingId, number> = { BP: Number(baseSlots[1]), SL: Number(baseSlots[2]), DZ: Number(baseSlots[3]) };
export const RETRAINING_LIMIT: Record<SettingId, number> = { BP: Number(retraining[1]), SL: Number(retraining[2]), DZ: Number(retraining[3]) };

const thresholdTable = need(ccdd.tables[1], "threshold table");
if (thresholdTable.columns[0] !== "Threshold inclusive" || thresholdTable.columns[1] !== "Extra slots") throw new Error("Character rules changed shape: CDR threshold table columns");
/** [CDR threshold, extra slots], ascending. */
export const SLOT_THRESHOLDS: [number, number][] = thresholdTable.rows.map(([t, k]) => [Number(t.replace(/,/g, "")), Number(k)]);

/** The CDR base per complexity (100 × c) in the CCDD table, checked against the formula used by competencyCdr. */
for (const [c, , , base] of ccdd.tables[0].rows.filter((r) => r.length === 4 && /^[1-7]$/.test(r[0]))) {
  if (Number(base) !== 100 * Number(c)) throw new Error(`Character rules changed shape: CDR base for complexity ${c} is ${base}, not ${100 * Number(c)}`);
}

export interface Capacity {
  /** Extra slots K(CDR). */
  extra: number;
  /** Active learning slots S(E) + K. */
  capacity: number;
  /** Next CDR threshold, or null at the maximum. */
  next: number | null;
  remaining: number;
  /** Progress inside the current band, 0–100 (100 at the maximum). */
  progress: number;
  retrainingLimit: number;
}

export function capacityFor(cdr: number, setting: SettingId): Capacity {
  let current = SLOT_THRESHOLDS[0];
  for (const t of SLOT_THRESHOLDS) if (t[0] <= cdr) current = t;
  const next = SLOT_THRESHOLDS.find(([t]) => t > cdr) ?? null;
  return {
    extra: current[1],
    capacity: BASE_SLOTS[setting] + current[1],
    next: next ? next[0] : null,
    remaining: next ? Math.max(0, next[0] - cdr) : 0,
    progress: next ? ((cdr - current[0]) / (next[0] - current[0])) * 100 : 100,
    retrainingLimit: RETRAINING_LIMIT[setting],
  };
}
