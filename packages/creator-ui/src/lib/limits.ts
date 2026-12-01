/**
 * Point limits for the creation steps. The creator stops a control at the allotted amount instead of letting the
 * player go over and then blocking Next. Each function returns the value the control may take.
 */
import { ATTRIBUTES, CREATION, SKILL_RULES, ageSkillCap, attributeTotal, competencyLines, competencyTotals, occupationById, skillLines, COMPETENCY_BUDGET, MAX_LEVEL, type Attributes } from "@blackbox/engines";
import type { Character } from "@blackbox/sheet-ui";

const whole = (n: number) => (Number.isFinite(n) ? Math.round(n) : 0);

/**
 * An attribute stays within 15 to 80 and the seven never add up to more than 350. While the person is still typing
 * (`final` false) only the upper limits apply, so a first digit such as "6" is not pushed up to 15; the 15 minimum is
 * applied when they finish (blur or Enter).
 */
export function clampAttribute(attrs: Attributes, key: keyof Attributes, requested: number, final = true): number {
  const others = ATTRIBUTES.reduce((n, a) => (a === key ? n : n + attrs[a]), 0);
  const room = CREATION.total - others;
  return Math.max(final ? CREATION.min : 0, Math.min(CREATION.max, room, whole(requested)));
}
export const attributesLeft = (attrs: Attributes) => CREATION.total - attributeTotal(attrs);

/**
 * A skill point pool. Occupational: 100 in all, 30 on a skill. Personal: 100 in all, 20 on a skill (25 on one skill
 * for age 50 and over), and no skill past the creation cap of 85. Never below zero.
 */
export function clampSkill(c: Character, skill: string, pool: "occupational" | "personal", requested: number): number {
  const lines = skillLines(c.attributes, c.skills);
  const line = lines.find((l) => l.skill.name === skill);
  if (!line) return 0;
  const others = lines.reduce((n, l) => (l.skill.name === skill ? n : n + l[pool]), 0);
  const poolRoom = (pool === "occupational" ? SKILL_RULES.occupationalTotal : SKILL_RULES.personalPool) - others;
  const otherPool = pool === "occupational" ? line.personal : line.occupational;
  const capRoom = SKILL_RULES.creationCap - line.base - otherPool;
  let perSkill = pool === "occupational" ? SKILL_RULES.occupationalCapPerSkill : SKILL_RULES.personalMaxPerSkill;
  const age = ageSkillCap(c.startingAge);
  if (pool === "personal" && age > perSkill) {
    // One personal skill may go to the age allowance; every other stays at the normal maximum.
    const another = lines.some((l) => l.skill.name !== skill && l.personal > SKILL_RULES.personalMaxPerSkill);
    if (!another) perSkill = age;
  }
  return Math.max(0, Math.min(perSkill, poolRoom, capRoom, whole(requested)));
}

/** Personal competency points left (the budget less what the choices cost); GM build is not limited. */
export function competencyRoom(c: Character): number {
  const grants = occupationById(c.occupationId)?.grants ?? [];
  const spent = competencyTotals(competencyLines({ grants, excluded: c.excluded, personal: c.competencies })).spent;
  return COMPETENCY_BUDGET[c.setting] - spent;
}
/** The highest level a competency can be taken to now without passing the budget (0 when even level I is too dear). */
export function affordableLevel(c: Character, competencyId: string, wanted: number): number {
  if (c.gmBuild) return Math.min(MAX_LEVEL, wanted);
  const grants = occupationById(c.occupationId)?.grants ?? [];
  const spentAt = (level: number) => {
    const personal = { ...c.competencies };
    if (level >= 1) personal[competencyId] = level;
    else delete personal[competencyId];
    return competencyTotals(competencyLines({ grants, excluded: c.excluded, personal })).spent;
  };
  const budget = COMPETENCY_BUDGET[c.setting];
  let level = Math.min(MAX_LEVEL, wanted);
  while (level > 0 && spentAt(level) > budget) level--;
  return level;
}
