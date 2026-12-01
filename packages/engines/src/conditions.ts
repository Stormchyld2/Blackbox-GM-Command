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

export const conditionNames = CONDITIONS.map((c) => c.name);
