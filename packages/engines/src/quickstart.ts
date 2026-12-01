/**
 * Quick start defaults: place the personal skill points and the competency points the player has
 * not placed yet, from the occupation's profile. Everything chosen here is legal under the creation
 * rules (pools, per-skill maximum, creation cap, level I costs, prerequisites, general access only)
 * and spends the whole pool where that is possible. It never removes or changes what the player
 * already set, and it is a convenience, not a rule: the player can change any of it.
 */
import type { OccupationEntry, SettingId } from "@blackbox/rules";
import {
  COMPETENCIES, COMPETENCY_BUDGET, SKILLS, SKILL_RULES, competencyById, competencyLines, competencyTotals, skillBase,
  type Attributes, type SkillAllocation,
} from "./character";
import { prerequisitesOf } from "./training";

export interface QuickStartInput {
  occupation: OccupationEntry;
  setting: SettingId;
  attributes: Attributes;
  /** Skill points as they stand, occupational points included. */
  skills: Record<string, SkillAllocation>;
  /** Personal competency levels as they stand. */
  competencies: Record<string, number>;
  excluded: string[];
}

export interface QuickStartPoints {
  skills: Record<string, SkillAllocation>;
  competencies: Record<string, number>;
}

/** Skills in the order extra points should go: the primary skills, then skills of the occupation's granted competencies, then the rest. */
function skillPriority(o: OccupationEntry): { primary: string[]; related: string[]; rest: string[] } {
  const primary = [...o.primary].sort((a, b) => b[1] - a[1]).map(([s]) => s);
  const related: string[] = [];
  for (const [id] of o.grants) {
    const s = competencyById(id)?.skill;
    if (s && !primary.includes(s) && !related.includes(s)) related.push(s);
  }
  const rest = SKILLS.map((s) => s.name).filter((s) => !primary.includes(s) && !related.includes(s));
  return { primary, related, rest };
}

export function quickStartPoints(i: QuickStartInput): QuickStartPoints {
  const skills: Record<string, SkillAllocation> = Object.fromEntries(Object.entries(i.skills).map(([k, v]) => [k, { ...v }]));
  const get = (name: string) => (skills[name] ??= { occupational: 0, personal: 0 });
  const baseOf = (name: string) => skillBase(i.attributes, SKILLS.find((s) => s.name === name)!);
  /** Room left on one skill under the per-skill maximum and the creation cap. */
  const room = (name: string) => {
    const x = get(name);
    return Math.max(0, Math.min(SKILL_RULES.personalMaxPerSkill - x.personal, SKILL_RULES.creationCap - (baseOf(name) + x.occupational + x.personal)));
  };
  let left = SKILL_RULES.personalPool - Object.values(skills).reduce((n, x) => n + x.personal, 0);
  const give = (names: string[], step: number, cap: number) => {
    let moved = true;
    while (left > 0 && moved) {
      moved = false;
      for (const n of names) {
        const add = Math.min(step, left, room(n), cap - (get(n).personal - (i.skills[n]?.personal ?? 0)));
        if (add > 0) { get(n).personal += add; left -= add; moved = true; }
        if (left <= 0) break;
      }
    }
  };
  const { primary, related, rest } = skillPriority(i.occupation);
  give(primary, 5, 10); // the occupation's own skills first,
  give([...related, ...rest], 5, 10); // then breadth in what its competencies use,
  give([...primary, ...related, ...rest], 5, Infinity); // then whatever is left, up to the per-skill maximum.
  give([...primary, ...related, ...rest], 1, Infinity); // and single points if a cap left a remainder.
  for (const k of Object.keys(skills)) if (!skills[k].occupational && !skills[k].personal) delete skills[k];

  // Competencies: whole budget on level I picks, relevant ones first, general access only, prerequisites held.
  const lines = competencyLines({ grants: i.occupation.grants, excluded: i.excluded, personal: i.competencies });
  const budget = COMPETENCY_BUDGET[i.setting] - competencyTotals(lines).spent;
  const held = new Set(lines.filter((l) => l.level >= 1).map((l) => l.id));
  const relevance = new Map<string, number>([...primary.map((s, n) => [s, n] as [string, number]), ...related.map((s, n) => [s, 10 + n] as [string, number])]);
  const pool = COMPETENCIES.filter((c) => c.tier === "general" && (c.pub === i.setting || c.pub === "BP") && !held.has(c.id))
    .map((c, n) => ({ c, n, rel: relevance.get(c.skill) ?? 100 }))
    .sort((a, b) => a.rel - b.rel || a.c.complexity - b.c.complexity || a.n - b.n)
    .map((x) => x.c);
  const dead = new Set<string>();
  const pick = (idx: number, remaining: number, have: Set<string>): string[] | null => {
    if (remaining === 0) return [];
    for (let k = idx; k < pool.length; k++) {
      const c = pool[k];
      if (c.complexity > remaining || have.has(c.id)) continue;
      if (!prerequisitesOf(c.id).every((p) => have.has(p.id))) continue;
      const key = `${k}:${remaining}:${c.id}`;
      if (dead.has(key)) continue;
      const rest = pick(k + 1, remaining - c.complexity, new Set([...have, c.id]));
      if (rest) return [c.id, ...rest];
      dead.add(key);
    }
    return null;
  };
  let chosen = budget > 0 ? pick(0, budget, held) : [];
  // If the whole budget cannot be placed exactly, place as much as fits.
  for (let b = budget - 1; chosen === null && b > 0; b--) chosen = pick(0, b, held);
  const competencies = { ...i.competencies };
  for (const id of chosen ?? []) competencies[id] = 1;
  return { skills, competencies };
}
