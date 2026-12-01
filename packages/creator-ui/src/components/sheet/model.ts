import { ROMAN_LEVELS, SKILLS, competencyById, competencyLines, derive, initiativeModifier, occupationById, type SkillLine } from "@blackbox/engines";
import { currentSkillLines, effectiveAttributesOf, levelsOf, type Character } from "@blackbox/sheet-ui";

/** Numbers every page shows, read from the engines (nothing is stored on the character). */
export function sheetModel(c: Character) {
  const attrs = effectiveAttributesOf(c);
  const stats = derive(attrs);
  const skills: SkillLine[] = currentSkillLines(c);
  const levels = levelsOf(c);
  const top = Math.max(0, ...Object.values(levels));
  const comps = competencyLines({ grants: occupationById(c.occupationId)?.grants ?? [], excluded: c.excluded, personal: c.competencies });
  return { attrs, stats, skills, levels, experience: top, experienceLabel: top ? ROMAN_LEVELS[top] : "—", comps, initiativeMod: initiativeModifier(stats.initiative) };
}

export const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`);
export const compName = (id: string) => competencyById(id)?.name ?? id;
export const SKILL_ORDER = SKILLS;
