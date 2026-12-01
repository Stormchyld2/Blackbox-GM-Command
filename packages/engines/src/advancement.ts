/**
 * Advancement checkpoints (F10B, Proposed; F10 sections 1 and 2): skill
 * checkpoint rolls and attribute advancement. Pure functions that compute a
 * result from the rolls and refuse missing or impossible inputs; they never
 * invent a roll. The numbers (caps, D20 bands, hours and day floors) are read
 * from the verified rules text, and the module throws on load if that text
 * changes shape. All of it is marked Proposed and playtest-required upstream.
 */
import { dataSet } from "@blackbox/rules";
import { ATTRIBUTES, type Attribute } from "./character";

const adv = dataSet("advancement");
const sec = (id: string) => {
  const s = adv.sections.find((x) => x.id === id);
  if (!s) throw new Error(`Advancement rules changed shape: section "${id}" missing`);
  return s;
};
const shape = (what: string): never => {
  throw new Error(`Advancement rules changed shape: ${what}`);
};
const skillText = sec("skill").notes.join(" ");
const attrText = sec("attribute").notes.join(" ");
const checkpoints = sec("checkpoints").tables[0].rows;
const row = (name: string) => checkpoints.find((r) => r[0].startsWith(name)) ?? shape(`"${name}" row missing`);

/** A skill cannot pass this, and at this value no advancement roll is needed. */
export const SKILL_CAP: number = Number(/cannot pass (\d+)/.exec(skillText)?.[1] ?? shape("skill cap"));
/** An attribute cannot pass this. */
export const ATTRIBUTE_CAP: number = Number(/ceiling (\d+)/.exec(attrText)?.[1] ?? shape("attribute ceiling"));
/** Completed active hours of nonroutine practice that earn one downtime mark. */
export const HOURS_PER_MARK: number = Number(/completed (\d+) active hours/.exec(row("Downtime")[2])?.[1] ?? shape("hours per mark"));
/** Active hours of relevant work an attribute month needs. */
export const ATTRIBUTE_MIN_HOURS: number = Number(/at least (\d+) active hours/.exec(attrText)?.[1] ?? shape("attribute hours"));
/** Days that must pass since the character's last attribute checkpoint. */
export const ATTRIBUTE_MIN_DAYS: number = Number(/at least (\d+) days since/.exec(row("Attribute")[1])?.[1] ?? shape("attribute days"));

export interface IncreaseBand {
  from: number;
  to: number;
  gain: number;
}
/** The D20 increase bands: 1-5 gives +1, 6-10 gives +2, 11-15 gives +3, 16-20 gives +4. */
export const INCREASE_BANDS: IncreaseBand[] = [...skillText.matchAll(/(\d+)-(\d+) gives \+(\d+)/g)].map((m) => ({ from: Number(m[1]), to: Number(m[2]), gain: Number(m[3]) }));
if (INCREASE_BANDS.length !== 4 || INCREASE_BANDS[0].from !== 1 || INCREASE_BANDS[3].to !== 20 || INCREASE_BANDS.some((b, i) => i > 0 && b.from !== INCREASE_BANDS[i - 1].to + 1)) {
  shape("the D20 increase bands no longer cover 1 to 20 in four steps");
}
if (!(SKILL_CAP === 99 && ATTRIBUTE_CAP === 100 && HOURS_PER_MARK > 0 && ATTRIBUTE_MIN_HOURS > 0 && ATTRIBUTE_MIN_DAYS > 0)) shape("a cap or floor is no longer a number the engine understands");

export const increaseFor = (d20: number): number => INCREASE_BANDS.find((b) => d20 >= b.from && d20 <= b.to)?.gain ?? 0;

const isDie = (n: unknown, sides: number): n is number => typeof n === "number" && Number.isInteger(n) && n >= 1 && n <= sides;

export interface SkillCheckInput {
  /** The skill's current underlying value, with earlier results of this close already applied. */
  before: number;
  d100: number | null;
  d20: number | null;
}
export type SkillCheckOutcome =
  | { status: "no-roll"; before: number; after: number }
  | { status: "pending"; need: "d100" | "d20"; before: number }
  | { status: "invalid"; error: string }
  | { status: "failed"; before: number; d100: number; after: number }
  | { status: "advanced"; before: number; d100: number; d20: number; increase: number; after: number };

/**
 * F10B section 2. A D100 strictly above the current value succeeds (so a 100 succeeds below 99); then a D20 gives the
 * increase; the skill cannot pass 99. No modifiers. A skill already at the cap needs no roll. A missing die leaves the check pending.
 */
export function resolveSkillCheck({ before, d100, d20 }: SkillCheckInput): SkillCheckOutcome {
  if (!Number.isInteger(before) || before < 0) return { status: "invalid", error: "The skill's current value is not valid." };
  if (before >= SKILL_CAP) return { status: "no-roll", before, after: before };
  if (d100 === null) return { status: "pending", need: "d100", before };
  if (!isDie(d100, 100)) return { status: "invalid", error: "The D100 roll must be a whole number from 1 to 100." };
  if (d100 <= before) {
    if (d20 !== null) return { status: "invalid", error: `A D100 of ${d100} does not beat ${before}: the mark is spent and there is no D20.` };
    return { status: "failed", before, d100, after: before };
  }
  if (d20 === null) return { status: "pending", need: "d20", before };
  if (!isDie(d20, 20)) return { status: "invalid", error: "The D20 roll must be a whole number from 1 to 20." };
  const increase = increaseFor(d20);
  return { status: "advanced", before, d100, d20, increase, after: Math.min(SKILL_CAP, before + increase) };
}

export type AttributeCheckOutcome =
  | { status: "pending"; before: number }
  | { status: "invalid"; error: string }
  | { status: "failed"; before: number; d100: number; after: number }
  | { status: "advanced"; before: number; d100: number; after: number };

/** F10B section 3: a D100 strictly above the attribute gives +1, ceiling 100. No D20, no modifier. */
export function resolveAttributeCheck(before: number, d100: number | null): AttributeCheckOutcome {
  if (!Number.isInteger(before) || before < 0) return { status: "invalid", error: "The attribute's current value is not valid." };
  if (d100 === null) return { status: "pending", before };
  if (!isDie(d100, 100)) return { status: "invalid", error: "The D100 roll must be a whole number from 1 to 100." };
  if (before >= ATTRIBUTE_CAP) return { status: "failed", before, d100, after: before };
  return d100 > before ? { status: "advanced", before, d100, after: Math.min(ATTRIBUTE_CAP, before + 1) } : { status: "failed", before, d100, after: before };
}

/** Chance of success at this value, in percent (F10B section 3 pace). */
export const attributeChance = (value: number): number => Math.max(0, Math.min(100, ATTRIBUTE_CAP - value));

export interface AttributeCheckRecord {
  attribute: Attribute;
  /** YYYY-MM */
  month: string;
  /** ISO date the check was made. */
  date: string;
}
export interface AttributeCheckRequest {
  attribute: string;
  month: string;
  date: string;
  hours: number;
  evidence: string;
  approval: string;
}
const dayNumber = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / 86400000;
const isIso = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(dayNumber(s));

/**
 * Why an attribute checkpoint cannot be made now (F10B section 3 and the section 5 record): GM approval, documented evidence,
 * at least 20 active hours, one check per character per month, and at least 30 days since the last. Empty means it can go ahead.
 */
export function attributeCheckIssues(req: AttributeCheckRequest, existing: AttributeCheckRecord[]): string[] {
  const out: string[] = [];
  if (!ATTRIBUTES.some((a) => a === req.attribute)) out.push("Nominate one attribute.");
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(req.month)) out.push("The month must look like 2026-11.");
  if (!isIso(req.date)) out.push("The date must look like 2026-11-30.");
  if (!req.evidence.trim()) out.push("Documented evidence of the sustained, relevant work is required.");
  if (!req.approval.trim()) out.push("The GM must approve the nomination: record who approved it.");
  if (!Number.isFinite(req.hours) || req.hours < ATTRIBUTE_MIN_HOURS) out.push(`At least ${ATTRIBUTE_MIN_HOURS} active hours of relevant work are needed (this shows ${Number.isFinite(req.hours) ? req.hours : 0}).`);
  if (existing.some((e) => e.month === req.month)) out.push(`This character already had an attribute checkpoint in ${req.month}: at most one a month.`);
  if (isIso(req.date)) {
    for (const e of existing) {
      if (isIso(e.date) && Math.abs(dayNumber(req.date) - dayNumber(e.date)) < ATTRIBUTE_MIN_DAYS) {
        out.push(`The last attribute checkpoint was ${e.date}: at least ${ATTRIBUTE_MIN_DAYS} days must pass between checkpoints.`);
        break;
      }
    }
  }
  return out;
}

/** Downtime marks earned by a total of practice hours in one skill, and the hours carried toward the next. */
export function marksFromHours(totalHours: number): { marks: number; carry: number } {
  const t = Math.max(0, Math.floor(totalHours));
  return { marks: Math.floor(t / HOURS_PER_MARK), carry: t % HOURS_PER_MARK };
}
