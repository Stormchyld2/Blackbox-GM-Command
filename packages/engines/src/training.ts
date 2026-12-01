/**
 * Training ledger and advancement (approved 2026-11-26: TRAINING-PROGRESSION-REVISION
 * and OPEN-LEARNING-TRAINING-RULES, catalogue in SKILL-NOTES).
 *
 * Hours never raise a level by themselves. Effective hours (actual hours × the
 * credit mode) make a character *eligible to attempt assessment*; the GM marks the
 * assessment passed, which raises the level and awards CDR. Targets and credit
 * multipliers are read from the verified rules data; the module throws on load if
 * the text changes shape. Pure functions: they compute and change nothing.
 */
import { dataSet } from "@blackbox/rules";
import { COMPETENCIES, MAX_LEVEL, ROMAN_LEVELS, competencyById, competencyCdr, type CompetencyLine, type Finding } from "./character";

const section = dataSet("training").sections.find((s) => s.id === "hours");
if (!section) throw new Error("Training rules changed shape: hours section missing");

/** Incremental effective hours to reach level L (I to V) of a competency of complexity c: TARGET_HOURS[c - 1][L - 1]. */
export const TARGET_HOURS: number[][] = section.tables[0].rows
  .filter((r) => /^[1-7]$/.test(r[0]))
  .map((r) => r.slice(1, 6).map(Number));
if (TARGET_HOURS.length !== 7 || TARGET_HOURS.some((row) => row.length !== 5 || row.some((n) => !Number.isFinite(n)))) {
  throw new Error("Training rules changed shape: expected a 7 × 5 table of hours");
}
// Cross-check the table against the approved formula and its own totals.
section.tables[0].rows.filter((r) => /^[1-7]$/.test(r[0])).forEach((r, i) => {
  const row = TARGET_HOURS[i];
  const c = i + 1;
  if (row.reduce((a, b) => a + b, 0) !== Number(r[6])) throw new Error(`Training rules changed shape: complexity ${c} hours do not add to the stated total`);
  for (let t = 1; t < 4; t++) if (row[t] !== row[t - 1] * 2) throw new Error(`Training rules changed shape: complexity ${c} levels I–IV no longer double`);
  if (c <= 5 ? row[4] !== row[3] * 2 : row[4] !== row[0] * 32) throw new Error(`Training rules changed shape: complexity ${c} level V hours`);
});

export const targetHours = (complexity: number, level: number): number => TARGET_HOURS[complexity - 1]?.[level - 1] ?? 0;

export type CreditModeId = "study" | "supervised" | "field" | "mentored" | "intensive";
export interface CreditMode {
  id: CreditModeId;
  label: string;
  multiplier: number;
  /** The 2.00× mode needs advance GM approval, resources, supervision, objectives and evidence. */
  needsGm: boolean;
}
const creditNote = section.notes.find((n) => n.startsWith("Credit per actual qualifying hour:")) ?? "";
const creditNumbers = [...creditNote.matchAll(/(\d\.\d\d)×/g)].map((m) => Number(m[1]));
if (creditNumbers.join() !== "1,1.25,1.5,1.75,2") throw new Error("Training rules changed shape: credit multipliers are no longer 1.00, 1.25, 1.50, 1.75, 2.00");
export const CREDIT_MODES: CreditMode[] = [
  { id: "study", label: "Independent or structured study", multiplier: creditNumbers[0], needsGm: false },
  { id: "supervised", label: "Supervised practical", multiplier: creditNumbers[1], needsGm: false },
  { id: "field", label: "Documented field application (including independent practice)", multiplier: creditNumbers[2], needsGm: false },
  { id: "mentored", label: "Qualified mentored practical with feedback", multiplier: creditNumbers[3], needsGm: false },
  { id: "intensive", label: "Exceptional preapproved intensive supervised learning", multiplier: creditNumbers[4], needsGm: true },
];
export const creditMode = (id: string) => CREDIT_MODES.find((m) => m.id === id);
/** Most actual hours one date can hold across all projects: the same hour is never counted twice. */
export const MAX_HOURS_PER_DAY = 24;

export interface LedgerEntry {
  id: string;
  /** ISO date (YYYY-MM-DD). */
  date: string;
  /** Where the time came from: study, downtime, travel, fieldwork… */
  source: string;
  competencyId: string;
  /** The level this project is working toward. */
  level: number;
  actualHours: number;
  mode: CreditModeId;
  evidence: string;
  approver: string;
  /** Advance GM approval, required for the 2.00× mode. */
  gmApproved: boolean;
}

export const effectiveHours = (e: Pick<LedgerEntry, "actualHours" | "mode">): number => e.actualHours * (creditMode(e.mode)?.multiplier ?? 0);

export interface Issue {
  severity: "error" | "warning";
  message: string;
}

export function validateEntry(e: LedgerEntry, others: LedgerEntry[] = []): Issue[] {
  const out: Issue[] = [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date)) out.push({ severity: "error", message: "Enter the date of the training (YYYY-MM-DD)." });
  if (!competencyById(e.competencyId)) out.push({ severity: "error", message: "Choose a competency." });
  if (!Number.isInteger(e.level) || e.level < 1 || e.level > MAX_LEVEL) out.push({ severity: "error", message: "The target level must be I to V." });
  if (!(e.actualHours > 0)) out.push({ severity: "error", message: "Actual hours must be more than zero." });
  const mode = creditMode(e.mode);
  if (!mode) out.push({ severity: "error", message: "Choose a credit mode." });
  if (mode?.needsGm && !e.gmApproved) out.push({ severity: "error", message: `${mode.multiplier.toFixed(2)}× credit needs advance GM approval.` });
  if (!e.evidence.trim()) out.push({ severity: "error", message: "Record the evidence (what was practised or studied)." });
  if (!e.source.trim()) out.push({ severity: "error", message: "Record the source of the time (study, downtime, travel, fieldwork…)." });
  const day = others.filter((o) => o.id !== e.id && o.date === e.date).reduce((n, o) => n + o.actualHours, 0) + (e.actualHours || 0);
  if (day > MAX_HOURS_PER_DAY) out.push({ severity: "error", message: `${e.date} would hold ${day} actual hours; one day has ${MAX_HOURS_PER_DAY} and an hour is never counted twice.` });
  return out;
}

export interface Progress {
  effective: number;
  target: number;
  remaining: number;
  /** Eligible to attempt assessment (not proficient). */
  eligible: boolean;
}

/** Progress toward `level` of a competency: only entries logged against that level count. */
export function progressFor(entries: LedgerEntry[], competencyId: string, level: number): Progress {
  const effective = entries.filter((e) => e.competencyId === competencyId && e.level === level).reduce((n, e) => n + effectiveHours(e), 0);
  const target = targetHours(competencyById(competencyId)?.complexity ?? 0, level);
  return { effective, target, remaining: Math.max(0, target - effective), eligible: target > 0 && effective >= target };
}

// Supporting prerequisites are written "G-001 Name; G-003 Name (I/I/II/III/IV by target level)".
export const PREREQUISITE_LEVELS = [1, 1, 2, 3, 4];
export interface Prerequisite {
  id: string;
  name: string;
}
const prereqCache = new Map<string, Prerequisite[]>();
export function prerequisitesOf(competencyId: string): Prerequisite[] {
  const hit = prereqCache.get(competencyId);
  if (hit) return hit;
  const text = competencyById(competencyId)?.prerequisites ?? "";
  let out: Prerequisite[] = [];
  if (!text.startsWith("none proposed")) {
    const m = /^(.*) \(I\/I\/II\/III\/IV by target level\)$/.exec(text);
    if (!m) throw new Error(`${competencyId}: prerequisite text not understood: "${text}"`);
    out = m[1].split(";").map((raw) => {
      const p = /^((?:SL-|DZ-)?[GP]-\d+) (.+)$/.exec(raw.trim());
      if (!p || competencyById(p[1])?.name !== p[2].trim()) throw new Error(`${competencyId}: prerequisite "${raw.trim()}" is not in the catalogue`);
      return { id: p[1], name: p[2].trim() };
    });
  }
  prereqCache.set(competencyId, out);
  return out;
}
// Fail on load if any catalogue prerequisite is not understood.
for (const c of COMPETENCIES) prerequisitesOf(c.id);

/**
 * Supporting prerequisites at creation: a competency the character raises beyond its occupational
 * grant needs each prerequisite at the level the rules give for that target level (I/I/II/III/IV).
 * A prerequisite counts at any level the character holds, grants included. Unmet ones are errors,
 * or warnings for a GM build (the GM decides). Occupation grants themselves are not checked.
 */
export function prerequisiteFindings(lines: CompetencyLine[], gmBuild = false): Finding[] {
  const held = new Map(lines.map((l) => [l.id, l.level]));
  const out: Finding[] = [];
  for (const l of lines) {
    if (l.level <= l.occupational || !l.competency) continue;
    const need = PREREQUISITE_LEVELS[l.level - 1] ?? 0;
    for (const pre of prerequisitesOf(l.id)) {
      const have = held.get(pre.id) ?? 0;
      if (have >= need) continue;
      out.push({
        severity: gmBuild ? "warning" : "error",
        message: `${l.competency.name} ${ROMAN_LEVELS[l.level]} needs ${pre.name} (${pre.id}) at level ${ROMAN_LEVELS[need]}${have ? `, currently ${ROMAN_LEVELS[have]}` : ", which you do not have"}${gmBuild ? " (GM build: the GM decides)" : ""}.`,
      });
    }
  }
  return out;
}

export interface AdvanceInput {
  competencyId: string;
  /** The level the competency has now (0 if none). */
  currentLevel: number;
  /** The level being assessed. */
  targetLevel: number;
  entries: LedgerEntry[];
  /** The character's current level in any competency. */
  levelOf: (id: string) => number;
}

/** What still stands in the way of raising a level. Empty means it may be raised (the GM still runs the assessment). */
export function advanceIssues(i: AdvanceInput): string[] {
  const out: string[] = [];
  if (i.targetLevel !== i.currentLevel + 1) out.push(`Levels go in order: the next level is ${i.currentLevel + 1}, not ${i.targetLevel}.`);
  if (i.targetLevel > MAX_LEVEL) out.push("Level V is the highest level.");
  const p = progressFor(i.entries, i.competencyId, i.targetLevel);
  if (!p.eligible) out.push(`${p.remaining.toFixed(2).replace(/\.?0+$/, "")} more effective hours before an assessment attempt (target ${p.target}).`);
  const need = PREREQUISITE_LEVELS[i.targetLevel - 1] ?? 0;
  for (const pre of prerequisitesOf(i.competencyId)) {
    if (i.levelOf(pre.id) < need) out.push(`Prerequisite ${pre.id} ${pre.name} must be level ${need} for this target.`);
  }
  return out;
}

export interface Assessment {
  id: string;
  competencyId: string;
  level: number;
  date: string;
  result: "pass" | "fail";
  note: string;
  /** The GM passed it although something still stood in the way. */
  override: boolean;
}

/** Effective levels: creation levels with the levels earned by passed assessments on top. */
export function effectiveLevels(lines: CompetencyLine[], advanced: Record<string, number>): { id: string; level: number; cdr: number }[] {
  const ids = [...new Set([...lines.map((l) => l.id), ...Object.keys(advanced)])];
  return ids.map((id) => {
    const level = Math.max(lines.find((l) => l.id === id)?.level ?? 0, advanced[id] ?? 0);
    return { id, level, cdr: competencyCdr(competencyById(id)?.complexity ?? 0, level) };
  });
}
export const totalCdr = (levels: { cdr: number }[]) => levels.reduce((n, l) => n + l.cdr, 0);
