/**
 * Conditions a character can have (F20A section 2 effect types: Unwell, Ill,
 * Weakened, Sleepless). Names and rule text are read from the verified rules
 * data. This is a tick list only: nothing here changes any number.
 */
import { dataSet } from "@blackbox/rules";

export interface ConditionInfo {
  name: string;
  /** What the rules say it does, as written. */
  text: string;
}

export const CONDITIONS: ConditionInfo[] = (() => {
  const table = dataSet("conditions").sections.find((s) => s.id === "effects")?.tables[0];
  if (!table) throw new Error("Condition rules changed shape: effects table not found");
  const rows = table.rows.filter(([name]) => name !== "Harm");
  const names = rows.map(([n]) => n);
  for (const need of ["Unwell", "Ill", "Weakened", "Sleepless"]) {
    if (!names.includes(need)) throw new Error(`Condition rules changed shape: ${need} not found`);
  }
  return rows.map(([name, text]) => ({ name, text }));
})();

/**
 * The task penalty a condition's rule text states ("−10 on physical and concentration tasks the
 * illness plausibly affects"), or 0 when it states none. The GM decides whether a task is affected,
 * so callers offer this as a choice and never apply it automatically.
 */
export function conditionPenalty(name: string): number {
  const m = /^[−-](\d+) on /.exec(CONDITIONS.find((c) => c.name === name)?.text ?? "");
  return m ? -Number(m[1]) : 0;
}
if (conditionPenalty("Unwell") !== -10 || conditionPenalty("Ill") !== -20) throw new Error("Condition rules changed shape: Unwell and Ill penalties");

/** The optional personal identity prompts (F07A section 1): a name and the questions it asks. No mechanical effect. */
export const IDENTITY_PROMPTS: { name: string; questions: string }[] = (() => {
  const table = dataSet("identity").sections.find((s) => s.id === "prompts")?.tables[0];
  if (!table || table.rows.length !== 7) throw new Error("Identity prompt rules changed shape: expected 7 prompts");
  return table.rows.map(([name, questions]) => ({ name, questions }));
})();

export const conditionNames = CONDITIONS.map((c) => c.name);
