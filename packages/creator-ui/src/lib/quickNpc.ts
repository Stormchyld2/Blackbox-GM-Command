import { ATTRIBUTES, OCCUPATIONS, PRIMARY_BUDGET, SKILLS, competencyById, competencyLines, personalCost, prerequisiteFindings, validateCompetencies, skillBase, type Attribute, type SkillAllocation } from "@blackbox/engines";
import type { OccupationEntry } from "@blackbox/rules";
import type { Character } from "@blackbox/sheet-ui";

/**
 * Quick NPC: a random character for one occupation, built under the creator's own rules
 * (attributes 350 within 15 to 80, the occupation's primary allocation, 100 personal general
 * points at most 20 each, the occupation's free competency grants, the ordinary kit).
 * Funds, contact and access stay empty for the GM. Blackbox Protocol occupations with a full
 * primary allocation only; the custom backgrounds (no fixed allocation) are left out.
 */
export const QUICK_NPC_OCCUPATIONS: OccupationEntry[] = OCCUPATIONS.filter(
  (o) => o.setting === "BP" && o.primary.length === 5 && o.primary.reduce((n, [, p]) => n + p, 0) === PRIMARY_BUDGET.BP,
);

export type Rng = () => number;
/** Seedable generator (mulberry32), so tests and "same NPC again" are repeatable. */
export function makeRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = <T>(r: Rng, list: readonly T[]): T => list[Math.floor(r() * list.length)];
function weighted<T>(r: Rng, items: T[], weight: (x: T) => number): T {
  const total = items.reduce((n, x) => n + weight(x), 0);
  let roll = r() * total;
  for (const x of items) if ((roll -= weight(x)) < 0) return x;
  return items[items.length - 1];
}

const FIRST = ["Ada", "Bruno", "Carmen", "Dmitri", "Esme", "Farid", "Gwen", "Hiro", "Ines", "Jonas", "Kalani", "Lena", "Mateo", "Nia", "Omar", "Petra", "Quinn", "Rosa", "Sven", "Tamsin", "Uma", "Viktor", "Wren", "Yusuf"];
const LAST = ["Alder", "Banerjee", "Castellan", "Dunmore", "Eze", "Faulkner", "Grayson", "Hollis", "Ivanov", "Jarrah", "Kowalski", "Lindgren", "Moreau", "Novak", "Okonkwo", "Prescott", "Quade", "Rinaldi", "Sato", "Thorne", "Underhill", "Vance", "Whitlock", "Zhou"];
const TRAIT = ["patient and watchful", "brisk and impatient", "warm but guarded", "dry and sarcastic", "nervous with strangers", "overconfident", "quietly proud", "tired and cynical", "generous to a fault", "carefully polite"];
const WANT = ["a favor repaid", "a quiet life", "a better position", "to protect someone close", "money owed to them", "to be taken seriously", "to settle an old grudge", "to find out what really happened"];
const TROUBLE = ["owes a debt to the wrong person", "is hiding a mistake at work", "has seen something they should not have", "is being watched by someone", "has a relative in trouble", "was recently let down by a friend", "is bound by a promise they regret", "is under pressure from an employer"];

export interface QuickNpc {
  seed: Partial<Character>;
  /** One line for the GM: who this is and what they want. */
  hook: string;
  /** The skills they are best at, for the short summary. */
  topSkills: [string, number][];
}

/** Build a random NPC for an occupation roster entry. */
export function generateNpc(occupationId: string, r: Rng = Math.random): QuickNpc | undefined {
  const o = QUICK_NPC_OCCUPATIONS.find((x) => x.id === occupationId);
  if (!o) return undefined;
  const primary = Object.fromEntries(o.primary);
  const favoured = new Set<Attribute>(SKILLS.filter((s) => s.name in primary).map((s) => s.attribute));

  // Attributes: 50 each (350), then move points in steps of 5 toward what the occupation uses.
  const attributes = Object.fromEntries(ATTRIBUTES.map((a) => [a, 50])) as Record<Attribute, number>;
  const move = (up: Attribute, down: Attribute) => {
    if (up !== down && attributes[up] + 5 <= 70 && attributes[down] - 5 >= 30) {
      attributes[up] += 5;
      attributes[down] -= 5;
    }
  };
  for (let i = 0; i < 12; i++) move(weighted(r, [...ATTRIBUTES], (a) => (favoured.has(a) ? 3 : 1)), weighted(r, [...ATTRIBUTES], (a) => (favoured.has(a) ? 1 : 2)));
  for (let i = 0; i < 4; i++) move(pick(r, ATTRIBUTES), pick(r, ATTRIBUTES));

  // Skills: the occupation's allocation, plus 100 personal points (5 at a time, at most 20 each) on six other skills, favouring high attributes.
  const skills: Record<string, SkillAllocation> = {};
  for (const [name, points] of o.primary) skills[name] = { occupational: points, personal: 0 };
  const pool = SKILLS.filter((s) => !(s.name in primary));
  const chosen: string[] = [];
  while (chosen.length < 6) {
    const s = weighted(r, pool.filter((x) => !chosen.includes(x.name)), (x) => attributes[x.attribute]);
    chosen.push(s.name);
  }
  const given: Record<string, number> = Object.fromEntries(chosen.map((n) => [n, 0]));
  for (let left = 20; left > 0; ) {
    const n = pick(r, chosen.filter((x) => given[x] < 20));
    given[n] += 5;
    left--;
  }
  for (const n of chosen) skills[n] = { occupational: 0, personal: given[n] };

  // Competencies: the occupation's grants are free; spend some of the personal budget raising granted ones.
  const personal: Record<string, number> = {};
  let budget = 10;
  for (let i = 0; i < 4; i++) {
    const [id, level] = pick<[string, number]>(r, o.grants.length ? o.grants : [["", 0]]);
    const comp = id ? competencyById(id) : undefined;
    if (!comp || r() < 0.4) continue;
    const now = personal[id] ?? level;
    if (now >= 3) continue;
    const cost = personalCost(comp.complexity, now + 1, now);
    if (cost > budget) continue;
    // Prerequisites are enforced at creation: keep an upgrade only if it adds no error.
    const errors = (p: Record<string, number>) => {
      const lines = competencyLines({ grants: o.grants, excluded: [], personal: p });
      return [...validateCompetencies(lines, "BP"), ...prerequisiteFindings(lines)].filter((f) => f.severity === "error").length;
    };
    if (errors({ ...personal, [id]: now + 1 }) > errors(personal)) continue;
    budget -= cost;
    personal[id] = now + 1;
  }

  const name = `${pick(r, FIRST)} ${pick(r, LAST)}`;
  const trait = pick(r, TRAIT);
  const lines = Object.entries(skills).map(([s, a]) => [s, skillBase(attributes as never, SKILLS.find((x) => x.name === s)!) + a.occupational + a.personal] as [string, number]);
  const topSkills = lines.sort((a, b) => b[1] - a[1]).slice(0, 3);
  const hook = `${name}, ${o.name.toLowerCase()}: ${trait}. Wants ${pick(r, WANT)}; ${pick(r, TROUBLE)}.`;
  return {
    hook,
    topSkills,
    seed: {
      origin: "npc",
      name,
      player: "",
      occupation: o.name,
      occupationId: o.id,
      setting: "BP",
      tier: "ordinary",
      tierSource: "player",
      excluded: [],
      omitted: [],
      competencies: personal,
      attributes,
      skills,
      concept: `${o.name}, ${trait}`,
      background: hook,
      notes: "Quick NPC (random). Funds, contact and access are for the GM to set.",
      cash: 0,
    },
  };
}
