/**
 * Optional Resolve module (F28A section 5.1, Proposed) and the optional
 * long-campaign aging review (F07A section 2.3, Proposed). Numbers are read
 * from the verified rules text; the module throws on load if that text moves.
 * Resolve is a play resource: nothing here touches any other number.
 */
import { dataSet } from "@blackbox/rules";
import { ATTRIBUTES, type Attribute } from "./character";

const shape = (what: string): never => {
  throw new Error(`Resolve or aging rules changed shape: ${what}`);
};

const pool = dataSet("resolve").sections.find((s) => s.id === "pool")?.notes.join(" ") ?? shape("resolve pool");
export const RESOLVE_MAX = Number(/0 to (\d+)\)/.exec(pool)?.[1] ?? shape("resolve maximum"));
export const RESOLVE_REFRESH = Number(/raised to (\d+)/.exec(pool)?.[1] ?? shape("resolve refresh"));

/** Resolve after the start-of-session refresh: below the refresh level is raised to it; at or above is kept. */
export const refreshResolve = (n: number): number => Math.min(RESOLVE_MAX, Math.max(RESOLVE_REFRESH, n));
/** One accepted complication earns 1, to the maximum. */
export const earnResolve = (n: number): number => Math.min(RESOLVE_MAX, n + 1);
/** A spend costs 1; never below 0. Returns null when there is nothing to spend. */
export const spendResolve = (n: number): number | null => (n >= 1 ? n - 1 : null);

const aging = dataSet("identity").sections.find((s) => s.id === "aging")?.notes.join(" ") ?? shape("aging review");
const a = /ten full in-world years.*aged 50 or older may move up to (\d+) attribute points from (STR, CON or DEX) to (INT, PER, WIL or PRE)/.exec(aging) ?? shape("aging sentence");
export const AGING_YEARS = 10;
export const AGING_MIN_AGE = 50;
export const AGING_MAX_POINTS = Number(a[1]);
if (!/ten full in-world years/.test(aging) || !/aged 50 or older/.test(aging)) shape("aging thresholds");
export const AGING_PHYSICAL: Attribute[] = ["STR", "CON", "DEX"];
export const AGING_MENTAL: Attribute[] = ["INT", "PER", "WIL", "PRE"];
for (const x of [...AGING_PHYSICAL, ...AGING_MENTAL]) if (!ATTRIBUTES.includes(x)) shape(`attribute ${x}`);

export interface AgingReview {
  id: string;
  /** In-world date (YYYY-MM-DD) of the review. */
  date: string;
  from: Attribute;
  to: Attribute;
  points: number;
  note: string;
}

const years = (d1: string, d2: string): number => {
  const a = new Date(d1 + "T00:00:00Z");
  const b = new Date(d2 + "T00:00:00Z");
  let y = b.getUTCFullYear() - a.getUTCFullYear();
  if (b.getUTCMonth() < a.getUTCMonth() || (b.getUTCMonth() === a.getUTCMonth() && b.getUTCDate() < a.getUTCDate())) y -= 1;
  return y;
};

/** What stops an aging review. `attrs` are the current effective attributes. Empty means it may be logged. */
export function agingReviewIssues(req: { date: string; from: Attribute; to: Attribute; points: number; note: string; ageConfirmed: boolean }, attrs: Record<Attribute, number>, done: AgingReview[], ceiling: number): string[] {
  const out: string[] = [];
  if (!req.ageConfirmed) out.push(`The character must be aged ${AGING_MIN_AGE} or older (confirm it).`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(req.date) || Number.isNaN(Date.parse(req.date))) out.push("Enter the in-world date as YYYY-MM-DD.");
  if (!Number.isInteger(req.points) || req.points < 1 || req.points > AGING_MAX_POINTS) out.push(`Move 1 to ${AGING_MAX_POINTS} points.`);
  const side = (x: Attribute) => (AGING_PHYSICAL.includes(x) ? "physical" : "mental");
  if (side(req.from) === side(req.to)) out.push("Move points between STR, CON or DEX and INT, PER, WIL or PRE (either direction).");
  if (!req.note.trim()) out.push("A note is required (the record entry).");
  const last = done.map((d) => d.date).sort().at(-1);
  if (last && /^\d{4}-\d{2}-\d{2}$/.test(req.date) && years(last, req.date) < AGING_YEARS) out.push(`Only once for every ${AGING_YEARS} full in-world years; the last review was ${last}.`);
  if (attrs[req.from] - req.points < 1) out.push(`${req.from} cannot drop below 1.`);
  if (attrs[req.to] + req.points > ceiling) out.push(`${req.to} cannot rise above ${ceiling}.`);
  return out;
}

/** The net attribute change from the logged reviews. The total never changes. */
export function agingShifts(reviews: AgingReview[]): Partial<Record<Attribute, number>> {
  const out: Partial<Record<Attribute, number>> = {};
  for (const r of reviews) {
    out[r.from] = (out[r.from] ?? 0) - r.points;
    out[r.to] = (out[r.to] ?? 0) + r.points;
  }
  return out;
}
