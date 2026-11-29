/** F12 damage and F13 injury severity (GM-02, GM-03). Pure functions. */
import type { Outcome } from "./checks";

export type HarmProfile = "low" | "moderate" | "high" | "extreme";

const PROFILE_BONUS: Record<HarmProfile, number> = { low: 0, moderate: 1, high: 2, extreme: 3 };

/** F12: one D20 gives base harm 1–4. */
export function baseHarm(d20: number): number {
  if (!Number.isInteger(d20) || d20 < 1 || d20 > 20) throw new RangeError(`D20 roll must be 1–20, got ${d20}`);
  return Math.ceil(d20 / 5);
}

/** Success-degree bonus; only successes deal harm. */
export function degreeBonus(outcome: Outcome): number {
  switch (outcome) {
    case "standard":
      return 0;
    case "strong":
      return 1;
    case "exceptional":
      return 2;
    case "critical-success":
      return 3;
    default:
      throw new Error(`No harm on ${outcome}`);
  }
}

export interface DamageInput {
  d20: number;
  profile: HarmProfile;
  /** Attack outcome; omit for environmental harm (no degree bonus). */
  outcome?: Outcome;
  /** Armor 0–3, applied once. */
  armor?: number;
}

/** HP loss = max(0, D20 base + profile + degree − armor). */
export function hpLoss({ d20, profile, outcome, armor = 0 }: DamageInput): number {
  const a = Math.min(3, Math.max(0, Math.floor(armor)));
  const degree = outcome ? degreeBonus(outcome) : 0;
  return Math.max(0, baseHarm(d20) + PROFILE_BONUS[profile] + degree - a);
}

export type InjurySeverity = "none" | "minor" | "moderate" | "severe" | "critical";

/** F13: classify by actual post-armor HP loss in one event. */
export function injurySeverity(loss: number): InjurySeverity {
  if (loss <= 0) return "none";
  if (loss === 1) return "minor";
  if (loss <= 3) return "moderate";
  if (loss <= 6) return "severe";
  return "critical";
}

/** Directly affected task penalty (critical may also be infeasible where justified). */
export function injuryPenalty(severity: InjurySeverity): number {
  return { none: 0, minor: 0, moderate: -10, severe: -20, critical: -30 }[severity];
}

/** F13 recovery index = floor((2×CON + WIL)/3). */
export function recoveryIndex(con: number, wil: number): number {
  return Math.floor((2 * con + wil) / 3);
}

/** F13 rest recovery per 24 hours for a stable character (before care; max 3/day total). */
export function restRecovery(index: number): number {
  return index >= 60 ? 2 : 1;
}

/** F11 §4, GM-05: initiative = floor((DEX + PER)/2), effective attributes. Nothing is rolled. */
export function initiative(dex: number, per: number): number {
  return Math.floor((dex + per) / 2);
}

export interface Initiative {
  initiative: number;
  /** Effective PER, the first tie-break. */
  per: number;
}

/** F11 §4: highest initiative first; a tie goes to the higher effective PER. */
export function compareInitiative(a: Initiative, b: Initiative): number {
  return b.initiative - a.initiative || b.per - a.per;
}

/** Still tied after the PER tie-break: simultaneous declared actions, GM adjudicates (F11 §4). */
export function isSimultaneous(a: Initiative, b: Initiative): boolean {
  return compareInitiative(a, b) === 0;
}
