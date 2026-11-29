/**
 * Faction and NPC standing (F16 "Standing (numeric)", F23 "Standing", GM-07).
 *
 * Standing is an integer toward ONE named audience, starting at 0. It moves
 * only on a GM-adjudicated evidenced event: minor, significant or major, never
 * automatically per roll. Bands are cues, not modifiers.
 *
 * The scale, bands and step sizes are read from the verified GM-07 and F23
 * data in @blackbox/rules (extracted from Blackbox-Protocol), never typed
 * here. If the rules text changes shape, this module throws on load and the
 * tests fail, so the app cannot silently drift from the rules.
 */
import { reference } from "@blackbox/rules";

export type StandingTier = "minor" | "significant" | "major";

const social = reference.modals.find((m) => m.id === "social")!.sections.find((s) => s.id === "standing")!;
const clocks = reference.modals.find((m) => m.id === "factions")!.sections.find((s) => s.id === "clocks")!;
const int = (s: string) => Number(s.replace(/[−–]/g, "-").replace("+", "").trim());
const need = <T>(v: T | null | undefined, what: string): T => {
  if (v === null || v === undefined) throw new Error(`Standing rules changed shape: ${what}`);
  return v;
};

export interface StandingBand {
  label: string;
  min: number;
  max: number;
}

export const STANDING_BANDS: StandingBand[] = social.tables[0].rows.map(([label, range]) => {
  const m = need(/^([−+\-–]?\d+)\s+to\s+([−+\-–]?\d+)$/.exec(range.trim()), `band range "${range}"`);
  return { label, min: int(m[1]), max: int(m[2]) };
});

const text = social.notes.join(" ");
export const STANDING_START = int(need(/Start at (\d+)/.exec(text), "start value")[1]);
const steps = need(/Move ±(\d+) minor, ±(\d+) significant, ±(\d+) major/.exec(text), "tier steps");
export const STANDING_STEPS: Record<StandingTier, number> = { minor: int(steps[1]), significant: int(steps[2]), major: int(steps[3]) };
const clamp = need(/clamp at [−-](\d+)\/\+(\d+)/.exec(text), "clamp range");
export const STANDING_MIN = -int(clamp[1]);
export const STANDING_MAX = int(clamp[2]);

const clockText = clocks.notes.join(" ");
const ct = need(/\((\d+) minor, (\d+) significant, (\d+) and (\d+) major\)/.exec(clockText), "clock tiers");
const CLOCK_TIERS = new Map<number, StandingTier>([
  [int(ct[1]), "minor"],
  [int(ct[2]), "significant"],
  [int(ct[3]), "major"],
  [int(ct[4]), "major"],
]);

/** The F23 clock target sizes and the tier each one counts as. */
export const CLOCK_TARGETS = [...CLOCK_TIERS].map(([target, tier]) => ({ target, tier }));
/** Tier of a completed clock that visibly affects an audience, or null if its target is not one of the defined sizes. */
export function clockTier(target: number): StandingTier | null {
  return CLOCK_TIERS.get(target) ?? null;
}

/** The band a standing falls in (cue only, never a modifier). */
export function standingBand(value: number): StandingBand {
  const v = Math.min(STANDING_MAX, Math.max(STANDING_MIN, Math.round(value)));
  return need(STANDING_BANDS.find((b) => v >= b.min && v <= b.max), `band for ${v}`);
}

/** Standing after one evidenced event of the given tier, clamped. The caller records the event once. */
export function moveStanding(value: number, tier: StandingTier, direction: 1 | -1): number {
  return Math.min(STANDING_MAX, Math.max(STANDING_MIN, value + direction * STANDING_STEPS[tier]));
}

/** A standing with no audience is invalid (F16). */
export function isValidStanding(audience: string): boolean {
  return audience.trim().length > 0;
}
