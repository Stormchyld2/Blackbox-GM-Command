/** The creation wizard: its steps, and what each one needs before Next unlocks. */
import { ageSkillCap, validateAge, attributeTotal, validateAttributes, validateSkills, skillLines, validateCompetencies, competencyLines, occupationById, validateEquipment, prerequisiteFindings, type Finding, type SettingId } from "@blackbox/engines";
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
  { id: "skills", title: "Skills", built: true, hint: "Occupational and personal skill points." },
  { id: "competencies", title: "Competencies", built: true, hint: "Levels, cost against the setting budget, and CDR." },
  { id: "equipment", title: "Equipment", built: true, hint: "Resource tier, starting kit, extras." },
  { id: "background", title: "Background", built: true, hint: "Name, history, connections." },
  { id: "review", title: "Review", built: true, hint: "The finished sheet, checks, save, export and print." },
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
      return [...validateAttributes(c.attributes), ...validateAge(c.startingAge, c.ageTrade)].filter((f) => f.severity === "error").map((f) => f.message);
    case "skills":
      return validateSkills(skillLines(c.attributes, c.skills), ageSkillCap(c.startingAge)).filter((f) => f.severity === "error").map((f) => f.message);
    case "competencies":
      return competencyFindings(c).filter((f) => f.severity === "error").map((f) => f.message);
    case "equipment":
      return equipmentFindings(c).filter((f) => f.severity === "error").map((f) => f.message);
    default:
      return [];
  }
}

/** Budget and level checks plus supporting prerequisites (errors unless the character is a GM build). */
export function competencyFindings(c: Character): Finding[] {
  const grants = occupationById(c.occupationId)?.grants ?? [];
  const lines = competencyLines({ grants, excluded: c.excluded, personal: c.competencies });
  return [...validateCompetencies(lines, c.setting), ...prerequisiteFindings(lines, c.gmBuild)];
}

const equipmentFindings = (c: Character): Finding[] =>
  validateEquipment({ occupationId: c.occupationId, setting: c.setting, tier: c.tier, omitted: c.omitted, extraItems: c.extraItems, approved: c.approved, gmBuild: c.gmBuild, cash: c.cash, funds: c.startingFunds, armorWorn: c.armorWorn, armor: c.armor }, c.attributes.STR);

/** Everything still wrong or worth checking across all steps, for the Review checklist. */
export function reviewFindings(c: Character): { step: string; severity: "error" | "warning"; message: string }[] {
  const sets: [string, Finding[]][] = [
    ["Occupation", stepIssues(c, "occupation").map((message) => ({ severity: "error" as const, message }))],
    ["Attributes", [...validateAttributes(c.attributes), ...validateAge(c.startingAge, c.ageTrade)]],
    ["Skills", validateSkills(skillLines(c.attributes, c.skills), ageSkillCap(c.startingAge))],
    ["Competencies", competencyFindings(c)],
    ["Equipment", equipmentFindings(c)],
  ];
  const out = sets.flatMap(([step, fs]) => fs.map((f) => ({ step, severity: f.severity, message: f.message })));
  if (!c.name.trim()) out.push({ step: "Background", severity: "warning", message: "The character has no name yet." });
  return out;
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
