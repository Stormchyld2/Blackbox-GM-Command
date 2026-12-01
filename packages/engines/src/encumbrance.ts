/**
 * F17A carry capacity and encumbrance (approved 2026-12-01, numbers need playtest). Base capacity is F17's STR x 0.5 kg
 * in pounds; an Athletics tier adds up to 20 percent; the load as a share of that total falls in one of four bands.
 */
import { LB_PER_KG } from "./equipment";

const OZ_PER_LB = 16;

/** Athletics rating at which each capacity bonus starts (F17A section 4). Rating below 40 gives none. */
export const ATHLETICS_TIERS: { from: number; bonus: number }[] = [
  { from: 85, bonus: 20 },
  { from: 70, bonus: 15 },
  { from: 55, bonus: 10 },
  { from: 40, bonus: 5 },
  { from: 0, bonus: 0 },
];
export const athleticsBonus = (rating: number) => ATHLETICS_TIERS.find((t) => rating >= t.from)?.bonus ?? 0;

/** Base capacity C in ounces: STR x 0.5 kg in pounds, rounded down to the ounce. */
export const baseCapacityOz = (str: number) => Math.floor(Math.max(0, str) * 0.5 * LB_PER_KG * OZ_PER_LB + 1e-9);
/** Total capacity C' in ounces: C x (1 + A), rounded down to the ounce. `athletics` is the underlying rating. */
export const totalCapacityOz = (str: number, athletics: number) => Math.floor((baseCapacityOz(str) * (100 + athleticsBonus(athletics))) / 100);

export type EncumbranceBand = "Unencumbered" | "Encumbered" | "Heavily Encumbered" | "Overloaded";

export interface BandRule {
  band: EncumbranceBand;
  /** Upper limit of the band as a percentage of total capacity (Infinity for the last). */
  upTo: number;
  skills: string;
  movement: string;
}
export const ENCUMBRANCE_BANDS: BandRule[] = [
  { band: "Unencumbered", upTo: 50, skills: "None", movement: "Normal" },
  { band: "Encumbered", upTo: 75, skills: "Stealth -10", movement: "Normal" },
  { band: "Heavily Encumbered", upTo: 100, skills: "Stealth and Athletics -10", movement: "Walk allowance -1 m (minimum 1)" },
  { band: "Overloaded", upTo: Infinity, skills: "Stealth and Athletics -20, Close Combat and Firearms -10", movement: "Walk allowance halved (round down, minimum 1), no sprint or run" },
];

export interface Encumbrance {
  capacityOz: number;
  baseOz: number;
  bonusPct: number;
  loadOz: number;
  /** Load as a whole-number share of total capacity, rounded down; null when capacity is zero. */
  percent: number | null;
  rule: BandRule;
  /** F19B foot-travel factor from the same ratio (x0.75 over 100%, x0.5 over 150%). */
  travelFactor: number;
  /** Over 200% the character cannot move unaided. */
  immobile: boolean;
}

export function encumbrance(loadOz: number, str: number, athletics: number): Encumbrance {
  const baseOz = baseCapacityOz(str);
  const capacityOz = totalCapacityOz(str, athletics);
  const pct = capacityOz > 0 ? (loadOz / capacityOz) * 100 : loadOz > 0 ? Infinity : 0;
  const rule = ENCUMBRANCE_BANDS.find((b) => pct <= b.upTo) ?? ENCUMBRANCE_BANDS[3];
  return {
    capacityOz, baseOz, bonusPct: athleticsBonus(athletics), loadOz,
    percent: capacityOz > 0 ? Math.floor(pct) : null,
    rule,
    travelFactor: pct > 150 ? 0.5 : pct > 100 ? 0.75 : 1,
    immobile: pct > 200,
  };
}
