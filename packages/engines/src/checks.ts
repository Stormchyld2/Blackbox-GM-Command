/**
 * D100 checks (canonical R01–R03, R06; GM-01).
 *
 * Pure functions: they compute a target and an outcome and change nothing.
 * The GM decides whether the attempt needs a roll and what it costs.
 */

export type Outcome =
  | "critical-success"
  | "exceptional"
  | "strong"
  | "standard"
  | "failure"
  | "critical-failure";

export const OUTCOME_LABELS: Record<Outcome, string> = {
  "critical-success": "Critical success",
  exceptional: "Exceptional success",
  strong: "Strong success",
  standard: "Standard success",
  failure: "Failure",
  "critical-failure": "Critical failure",
};

/** R03 difficulty ladder (target modifiers). */
export const DIFFICULTY = [
  { id: "very-easy", label: "Very easy", modifier: 30 },
  { id: "easy", label: "Easy", modifier: 20 },
  { id: "favorable", label: "Favorable", modifier: 10 },
  { id: "standard", label: "Standard", modifier: 0 },
  { id: "challenging", label: "Challenging", modifier: -10 },
  { id: "difficult", label: "Difficult", modifier: -20 },
  { id: "severe", label: "Severe", modifier: -30 },
  { id: "extreme", label: "Extreme", modifier: -40 },
] as const;

export type DifficultyId = (typeof DIFFICULTY)[number]["id"];

/** R02: one eligible helper +5, two +10, never more than two. */
export function assistanceBonus(helpers: number): number {
  return Math.min(Math.max(Math.floor(helpers), 0), 2) * 5;
}

export interface TargetInput {
  /** Skill, or full effective attribute for raw capacity (R01). */
  base: number;
  difficulty: DifficultyId;
  /** Sum of distinct situational modifiers, each source applied once. */
  situational?: number;
  helpers?: number;
}

/** Final D100 target: sum everything, then clamp to 1–99. */
export function finalTarget({ base, difficulty, situational = 0, helpers = 0 }: TargetInput): number {
  const step = DIFFICULTY.find((d) => d.id === difficulty);
  if (!step) throw new Error(`Unknown difficulty: ${difficulty}`);
  return clampTarget(base + step.modifier + situational + assistanceBonus(helpers));
}

export function clampTarget(target: number): number {
  return Math.min(99, Math.max(1, Math.round(target)));
}

/** R06 outcome of a D100 roll (1–100) against a final target. */
export function resolveD100(roll: number, target: number): Outcome {
  if (!Number.isInteger(roll) || roll < 1 || roll > 100) throw new RangeError(`D100 roll must be 1–100, got ${roll}`);
  const t = clampTarget(target);
  if (roll === 1) return "critical-success";
  if (roll === 100) return "critical-failure";
  if (roll <= Math.floor(t / 5)) return "exceptional";
  if (roll <= Math.floor(t / 2)) return "strong";
  if (roll <= t) return "standard";
  return "failure";
}

export interface Band {
  outcome: Outcome;
  /** Inclusive roll range, or null when the range is empty for this target. */
  range: [number, number] | null;
}

/** The roll ranges for every outcome at a target (empty ranges are null). */
export function outcomeBands(target: number): Band[] {
  const t = clampTarget(target);
  const span = (lo: number, hi: number): [number, number] | null => (lo <= hi ? [lo, hi] : null);
  const ex = Math.floor(t / 5);
  const st = Math.floor(t / 2);
  return [
    { outcome: "critical-success", range: [1, 1] },
    { outcome: "exceptional", range: span(2, ex) },
    { outcome: "strong", range: span(Math.max(2, ex + 1), st) },
    { outcome: "standard", range: span(Math.max(2, st + 1), t) },
    { outcome: "failure", range: span(t + 1, 99) },
    { outcome: "critical-failure", range: [100, 100] },
  ];
}

/** R02 extended-task progress for one interval's outcome. */
export function extendedProgress(outcome: Outcome): number {
  return { "critical-success": 4, exceptional: 3, strong: 2, standard: 1, failure: 0, "critical-failure": 0 }[outcome];
}

export type Circumstance = "major-complication" | "minor-complication" | "neutral" | "opportunity";

/** R04 optional independent circumstance D20. Never overrides the D100 result. */
export function circumstanceD20(roll: number): Circumstance {
  if (!Number.isInteger(roll) || roll < 1 || roll > 20) throw new RangeError(`D20 roll must be 1–20, got ${roll}`);
  if (roll <= 3) return "major-complication";
  if (roll <= 7) return "minor-complication";
  if (roll <= 17) return "neutral";
  return "opportunity";
}
