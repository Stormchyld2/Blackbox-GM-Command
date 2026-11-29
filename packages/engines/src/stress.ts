/** F14 stress, resilience and bands (GM-04). Pure functions. */
import type { Outcome } from "./checks";

export type StressBand = "composed" | "strained" | "pressured" | "overwhelmed";
export type Intensity = "low" | "moderate" | "high";

export const INTENSITY: Record<Intensity, number> = { low: 5, moderate: 10, high: 20 };
export const BAND_PENALTY: Record<StressBand, number> = { composed: 0, strained: -5, pressured: -10, overwhelmed: -20 };

/** Resilience P = floor((WIL + CON)/2). */
export function resilience(wil: number, con: number): number {
  return Math.floor((wil + con) / 2);
}

export interface Thresholds {
  strained: number;
  pressured: number;
  overwhelmed: number;
}

export function thresholds(p: number): Thresholds {
  return { strained: Math.ceil(p / 2), pressured: p, overwhelmed: Math.min(100, p + 25) };
}

/** Highest applicable band only. */
export function stressBand(stress: number, t: Thresholds): StressBand {
  if (stress >= t.overwhelmed) return "overwhelmed";
  if (stress >= t.pressured) return "pressured";
  if (stress >= t.strained) return "strained";
  return "composed";
}

/** Stress gained from a meaningful pressure event's WIL check. */
export function stressGained(intensity: Intensity, outcome: Outcome): number {
  const value = INTENSITY[intensity];
  switch (outcome) {
    case "critical-success":
    case "exceptional":
    case "strong":
      return 0;
    case "standard":
      return Math.floor(value / 2);
    case "failure":
      return value;
    case "critical-failure":
      return value + 5;
  }
}

export function clampStress(stress: number): number {
  return Math.min(100, Math.max(0, stress));
}
