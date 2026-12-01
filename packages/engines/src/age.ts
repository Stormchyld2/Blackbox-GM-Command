/**
 * Starting age bands (F07A 2.4, standard): after attributes are allocated the player records a starting
 * age and may make one trade of up to 5 attribute points for the age band. The total stays 350 and every
 * attribute stays within 15 to 80. Ages 50 and over may also take one personal skill to 25 (pool still
 * 100, creation ceiling still 85). The bands are read from the rules table, never typed in.
 */
import { dataSet } from "@blackbox/rules";
import { ATTRIBUTES, CREATION, type Attribute, type Attributes, type Finding } from "./character";

export interface AgeBand {
  min: number;
  /** Highest age in the band; Infinity for "and over". */
  max: number;
  /** Attributes points may move from and to in the trade; empty means no trade. */
  from: Attribute[];
  to: Attribute[];
  /** Largest trade, in points. */
  points: number;
  /** One personal skill may take this many points instead of the usual maximum; 0 for none. */
  skillCap: number;
}

export interface AgeTrade {
  from: Attribute;
  to: Attribute;
  points: number;
}

const attrsIn = (text: string): Attribute[] => text.split(/,| or /).map((x) => x.trim()).filter((x): x is Attribute => (ATTRIBUTES as readonly string[]).includes(x));

function parseBands(): AgeBand[] {
  const section = dataSet("identity").sections.find((s) => s.id === "age");
  const rows = section?.tables[0]?.rows;
  if (!rows || rows.length < 3) throw new Error("Age band rules changed shape: no table");
  const bands: AgeBand[] = [];
  for (const [ages, trade, tweak] of rows) {
    const range = /^(\d+) to (\d+)$/.exec(ages) ?? /^(\d+) and over$/.exec(ages);
    if (!range) throw new Error(`Age band rules changed shape: "${ages}"`);
    const min = Number(range[1]);
    const max = range[2] ? Number(range[2]) : Infinity;
    let band: AgeBand;
    if (/^None/.test(trade)) band = { min, max, from: [], to: [], points: 0, skillCap: 0 };
    else if (/^As \d+ to \d+/.test(trade)) {
      const prev = bands[bands.length - 1];
      if (!prev) throw new Error("Age band rules changed shape: nothing to repeat");
      band = { ...prev, min, max };
    } else {
      const m = /^Move up to (\d+) points from (.+?) into (.+)$/.exec(trade);
      if (!m) throw new Error(`Age band rules changed shape: "${trade}"`);
      const from = attrsIn(m[2]);
      const to = attrsIn(m[3]);
      if (!from.length || !to.length) throw new Error(`Age band rules changed shape: "${trade}"`);
      const cap = /up to (\d+) points instead of/.exec(tweak);
      band = { min, max, from, to, points: Number(m[1]), skillCap: cap ? Number(cap[1]) : 0 };
    }
    bands.push(band);
  }
  return bands;
}

export const AGE_BANDS: AgeBand[] = parseBands();
/** The youngest starting age the bands cover. */
export const MIN_START_AGE = AGE_BANDS[0].min;

export const bandFor = (age: number): AgeBand | undefined => (Number.isInteger(age) ? AGE_BANDS.find((b) => age >= b.min && age <= b.max) : undefined);

/** The label of a band, for the sheet: "18 to 29", "70 and over". */
export const bandLabel = (b: AgeBand) => (b.max === Infinity ? `${b.min} and over` : `${b.min} to ${b.max}`);

/** The personal skill allowance this age gives to one skill (0 = none), for the skill checks. */
export const ageSkillCap = (age: number): number => bandFor(age)?.skillCap ?? 0;

/** Attributes after the trade is taken back (for editing the trade), or null if that would break 15 to 80. */
export function withoutTrade(a: Attributes, t: AgeTrade): Attributes | null {
  const next = { ...a, [t.from]: a[t.from] + t.points, [t.to]: a[t.to] - t.points };
  return next[t.from] > CREATION.max || next[t.to] < CREATION.min ? null : next;
}

/** Attributes with the trade applied, or null if it would break 15 to 80. */
export function withTrade(a: Attributes, t: AgeTrade): Attributes | null {
  const next = { ...a, [t.from]: a[t.from] - t.points, [t.to]: a[t.to] + t.points };
  return next[t.from] < CREATION.min || next[t.to] > CREATION.max ? null : next;
}

/** F07A 2.4: the age must fit a band, and a recorded trade must be in the band's direction and no larger than the band allows. */
export function validateAge(age: number, trade: AgeTrade | null): Finding[] {
  const out: Finding[] = [];
  if (!age) {
    if (trade) out.push({ severity: "error", message: "An age trade needs a starting age." });
    return out;
  }
  const band = bandFor(age);
  if (!band) {
    out.push({ severity: "error", message: `Starting age ${age} is not in any band: it must be a whole number from ${MIN_START_AGE}.` });
    return out;
  }
  if (!trade) return out;
  if (!band.from.length) {
    out.push({ severity: "error", message: `Ages ${bandLabel(band)} have no age trade.` });
    return out;
  }
  if (!Number.isInteger(trade.points) || trade.points < 1) out.push({ severity: "error", message: "An age trade moves 1 to " + band.points + " whole points." });
  else if (trade.points > band.points) out.push({ severity: "error", message: `Ages ${bandLabel(band)} may trade at most ${band.points} points, not ${trade.points}.` });
  if (!band.from.includes(trade.from) || !band.to.includes(trade.to)) {
    out.push({ severity: "error", message: `Ages ${bandLabel(band)} move points from ${band.from.join(", ")} into ${band.to.join(", ")}; ${trade.from} into ${trade.to} is the wrong direction.` });
  }
  return out;
}
