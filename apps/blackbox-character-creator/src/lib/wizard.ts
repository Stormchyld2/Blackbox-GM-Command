/** The creation wizard: its steps, and what each one needs before Next unlocks. */
import { attributeTotal, validateAttributes, validateSkills, skillLines, validateCompetencies, competencyLines, occupationById, type SettingId } from "@blackbox/engines";
import type { Character } from "@blackbox/sheet-ui";

export type StepId = "setting" | "occupation" | "attributes" | "skills" | "competencies" | "equipment" | "background" | "review";

export interface StepInfo {
  id: StepId;
  title: string;
  /** Built yet? Steps that are not built show a placeholder and never block Next. */
  built: boolean;
  hint: string;
}

export const STEPS: StepInfo[] = [
  { id: "setting", title: "Setting", built: true, hint: "Pick the game: it sets the competency budget and the occupations you can choose from." },
  { id: "occupation", title: "Occupation", built: true, hint: "Pick an occupation. It suggests your starting skill points and competencies." },
  { id: "attributes", title: "Attributes", built: true, hint: "Spread the points across the seven attributes." },
  { id: "skills", title: "Skills", built: false, hint: "Occupational and personal skill points." },
  { id: "competencies", title: "Competencies", built: false, hint: "Levels, cost against the setting budget, and CDR." },
  { id: "equipment", title: "Equipment", built: false, hint: "Resource tier, starting kit, extras." },
  { id: "background", title: "Background", built: false, hint: "Name, history, connections." },
  { id: "review", title: "Review", built: false, hint: "The finished sheet, checks, save, export and print." },
];

export const stepIndex = (id: StepId) => STEPS.findIndex((s) => s.id === id);

/** What is still wrong or missing on a step; Next unlocks when this is empty. Unbuilt steps report nothing. */
export function stepIssues(c: Character, id: StepId): string[] {
  switch (id) {
    case "setting":
      return [];
    case "occupation": {
      const o = occupationById(c.occupationId);
      if (!o) return ["Choose an occupation."];
      return o.setting === c.setting ? [] : [`${o.name} belongs to another setting.`];
    }
    case "attributes":
      return validateAttributes(c.attributes).filter((f) => f.severity === "error").map((f) => f.message);
    case "skills":
      return validateSkills(skillLines(c.attributes, c.skills)).filter((f) => f.severity === "error").map((f) => f.message);
    case "competencies": {
      const grants = occupationById(c.occupationId)?.grants ?? [];
      return validateCompetencies(competencyLines({ grants, excluded: c.excluded, personal: c.competencies }), c.setting).filter((f) => f.severity === "error").map((f) => f.message);
    }
    default:
      return [];
  }
}

/** A step's state for the step list: done, needs attention, or not built yet. */
export function stepState(c: Character, id: StepId): "todo" | "done" | "soon" {
  const info = STEPS[stepIndex(id)];
  if (!info.built) return "soon";
  return stepIssues(c, id).length === 0 ? "done" : "todo";
}

export function attributesSpent(c: Character): number {
  return attributeTotal(c.attributes);
}

export type { SettingId };
