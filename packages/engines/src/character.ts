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
  total: number;
}

export function skillLines(a: Attributes, alloc: Record<string, SkillAllocation | undefined>): SkillLine[] {
  return SKILLS.map((skill) => {
    const x = alloc[skill.name] ?? { occupational: 0, personal: 0 };
    const base = skillBase(a, skill);
    return { skill, base, occupational: x.occupational, personal: x.personal, total: base + x.occupational + x.personal };
  });
}

/** F07.4: pools, per-skill caps and the creation ceiling. */
export function validateSkills(lines: SkillLine[]): Finding[] {
  const out: Finding[] = [];
  let occ = 0;
  let per = 0;
  for (const l of lines) {
    occ += l.occupational;
    per += l.personal;
    if (l.occupational < 0 || l.personal < 0) out.push({ severity: "error", message: `${l.skill.name}: points cannot be negative.` });
    if (l.occupational > SKILL_RULES.occupationalCapPerSkill) out.push({ severity: "error", message: `${l.skill.name}: occupational ${l.occupational} exceeds the ${SKILL_RULES.occupationalCapPerSkill} cap.` });
    if (l.personal > SKILL_RULES.personalMaxPerSkill) out.push({ severity: "error", message: `${l.skill.name}: personal ${l.personal} exceeds the ${SKILL_RULES.personalMaxPerSkill} per-skill maximum.` });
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
