/**
 * Encounter initiative (F11 §4.1–4.4, GM-02). Pure functions.
 *
 * The modifier formula and its table come from the verified data in
 * @blackbox/rules; this module throws on load if the formula and the table
 * disagree or the text changes shape. Values are provisional in the rules
 * (playtest F36), so nothing here is hard-coded beyond what is extracted.
 */
import { dataSet } from "@blackbox/rules";

const need = <T>(v: T | null | undefined, what: string): T => {
  if (v === null || v === undefined) throw new Error(`Initiative rules changed shape: ${what}`);
  return v;
};
const int = (s: string) => Number(s.replace(/[−–]/g, "-").replace("+", "").trim());

const data = dataSet("initiative");
const roll = need(data.sections.find((s) => s.id === "roll"), "roll section");
const f = need(/IM = floor\(\(Initiative − (\d+)\) \/ (\d+)\)/.exec(roll.notes.join(" ")), "IM formula");
export const IM_OFFSET = int(f[1]);
export const IM_DIVISOR = int(f[2]);

/** F11 4.1: Initiative modifier on the D20 scale. */
export function initiativeModifier(initiative: number): number {
  return Math.floor((initiative - IM_OFFSET) / IM_DIVISOR);
}

/** The published table, as [min, max, IM]; checked against the formula at load. */
export const IM_TABLE: [number, number, number][] = (() => {
  const t = roll.tables[0];
  const im = need(t.rows.find((r) => r[0] === "IM"), "IM row");
  return t.columns.slice(1).map((range, i) => {
    const m = need(/^(\d+)(?:–(\d+))?$/.exec(range), `range "${range}"`);
    const lo = int(m[1]);
    const hi = m[2] ? int(m[2]) : lo;
    const value = int(im[i + 1]);
    if (initiativeModifier(lo) !== value || initiativeModifier(hi) !== value) {
      throw new Error(`Initiative rules changed shape: formula disagrees with table at ${range}`);
    }
    return [lo, hi, value];
  });
})();

export const D20_MIN = 1;
export const D20_MAX = 20;

/** Initiative score = D20 + IM. A natural 1 or 20 has no special effect. */
export function initiativeScore(d20: number, initiative: number): number {
  if (!Number.isInteger(d20) || d20 < D20_MIN || d20 > D20_MAX) throw new RangeError(`D20 roll must be 1–20, got ${d20}`);
  return d20 + initiativeModifier(initiative);
}

/** Score for one participant: quick mode uses the Initiative stat; otherwise D20 + IM, or null until rolled. */
export function scoreFor({ d20, initiative, quick }: { d20: number; initiative: number; quick: boolean }): number | null {
  if (quick) return initiative;
  return d20 >= D20_MIN ? initiativeScore(d20, initiative) : null;
}

export interface Ranked {
  id?: string;
  /** Initiative score; defaults to the Initiative stat (quick option). null = not rolled yet. */
  score?: number | null;
  initiative: number;
  per: number;
  /** Delayed: sits directly behind this participant (F11 4.3). */
  after?: string;
}

const key = (r: Ranked) => (r.score === undefined ? r.initiative : r.score ?? -Infinity);

/** F11 4.1: higher score, then higher Initiative stat, then higher effective PER. */
export function compareInitiative(a: Ranked, b: Ranked): number {
  const ka = key(a);
  const kb = key(b);
  return (ka === kb ? 0 : kb > ka ? 1 : -1) || b.initiative - a.initiative || b.per - a.per;
}

/** Still tied after all three: simultaneous declared actions, GM adjudicates. */
export function isSimultaneous(a: Ranked, b: Ranked): boolean {
  return !a.after && !b.after && compareInitiative(a, b) === 0;
}

/**
 * Turn order. Sorted by 4.1, then each delayed participant is placed directly
 * behind the participant they delayed after (4.3). Their own score is
 * unchanged; chains and several delayers behind one target keep the order they
 * were listed in. A delayer whose target is gone falls back to their own score.
 */
export function orderEncounter<T extends Ranked>(list: T[]): T[] {
  const ids = new Set(list.map((r) => r.id));
  const placed = (r: T) => !!r.after && ids.has(r.after) && r.after !== r.id;
  const base = list.filter((r) => !placed(r)).sort(compareInitiative);
  const delayed = list.filter(placed);
  const out: T[] = [];
  const place = (r: T) => {
    out.push(r);
    for (const d of delayed) if (d.after === r.id) place(d);
  };
  for (const r of base) place(r);
  // A cycle (A after B, B after A) never reaches `place`; keep those in sorted order at the end.
  for (const r of delayed.filter((d) => !out.includes(d)).sort(compareInitiative)) out.push(r);
  return out;
}

/** F11 4.2: no surprise effect if every participant, or no participant, is surprised. */
export function surpriseActive(list: { surprised: boolean }[]): boolean {
  const n = list.filter((p) => p.surprised).length;
  return n > 0 && n < list.length;
}

export interface Budget {
  main: boolean;
  move: boolean;
  reaction: boolean;
}

/** One main action, one movement and one reaction per round; a surprised participant has none in round 1 only. */
export function actionBudget(args: { surprised: boolean; round: number; surpriseActive: boolean; unable?: boolean }): Budget {
  const none = args.unable || (args.surprised && args.surpriseActive && args.round === 1);
  return { main: !none, move: !none, reaction: !none };
}

/**
 * F11 4.4: a joiner whose score places them later in the current round than
 * the participant whose turn it is acts this round with a full budget;
 * otherwise their first turn is next round.
 */
export function firstRoundForJoiner(order: { id?: string }[], currentId: string, joinerId: string, round: number): number {
  const cur = order.findIndex((p) => p.id === currentId);
  const join = order.findIndex((p) => p.id === joinerId);
  if (cur < 0) return round;
  return join > cur ? round : round + 1;
}
