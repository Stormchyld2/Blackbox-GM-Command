import { describe, expect, it } from "vitest";
import { ATTRIBUTES, CREATION, DERIVED_FORMULAS, SKILLS, SKILL_RULES, blankAttributes, derive, skillLines, skillBase, validateAttributes, validateSkills, attributeTotal, type Attributes } from "./character";

const A = (STR: number, CON: number, DEX: number, INT: number, PER: number, WIL: number, PRE: number): Attributes => ({ STR, CON, DEX, INT, PER, WIL, PRE });

describe("character rules are read from the verified data", () => {
  it("creation limits", () => {
    expect(CREATION).toEqual({ start: 30, distribute: 140, reclaimPerAttribute: 15, total: 350, min: 15, max: 80, naturalCeiling: 100 });
    expect(CREATION.start * ATTRIBUTES.length + CREATION.distribute).toBe(CREATION.total);
    expect(SKILL_RULES).toEqual({ occupationalTotal: 100, occupationalCapPerSkill: 30, personalPool: 100, personalMaxPerSkill: 20, creationCap: 85 });
  });
  it("30 skills, each with a governing attribute", () => {
    expect(SKILLS).toHaveLength(30);
    expect(SKILLS.find((s) => s.name === "Medicine")?.attribute).toBe("INT");
    expect(SKILLS.find((s) => s.name === "Firearms")?.attribute).toBe("DEX");
  });
});

describe("derived statistics (F07 fixture A and GM-05 NPC-03)", () => {
  it("fixture A", () => {
    const d = derive(A(20, 25, 50, 80, 70, 60, 45));
    expect(d).toMatchObject({ health: 4, stamina: 42, resilience: 42, initiative: 60, movementIndex: 31, carryKg: 10, recovery: 36 });
  });
  it("NPC-03 security guard", () => {
    const d = derive(A(55, 55, 50, 40, 55, 50, 45));
    expect(d).toEqual({ health: 11, stamina: 52, resilience: 52, initiative: 52, movementIndex: 53, walkPerRound: 10, carryKg: 27.5, recovery: 53 });
  });
  it("health never drops below 1", () => expect(derive(A(15, 15, 15, 80, 80, 80, 80)).health).toBe(3));
  it("published formulas are shown", () => {
    expect(DERIVED_FORMULAS.health).toBe("max(1, floor((STR+CON)/10))");
    expect(DERIVED_FORMULAS.recovery).toBe("floor((2×CON+WIL)/3)");
  });
});

describe("attribute validation (F07.2)", () => {
  it("blank sheet starts at 30 each and is short of 350", () => {
    expect(attributeTotal(blankAttributes())).toBe(210);
    expect(validateAttributes(blankAttributes())[0].message).toContain("140 left to spend");
  });
  it("fixture A passes", () => expect(validateAttributes(A(20, 25, 50, 80, 70, 60, 45))).toEqual([]));
  it("rejects out of range and wrong total", () => {
    expect(validateAttributes(A(81, 25, 50, 80, 70, 60, 45)).length).toBeGreaterThan(0);
    expect(validateAttributes(A(14, 25, 50, 80, 70, 60, 45)).some((f) => f.message.includes("outside"))).toBe(true);
    expect(validateAttributes(A(21, 25, 50, 80, 70, 60, 45))[0].message).toContain("1 over");
  });
});

describe("skills (F07.4, fixture A)", () => {
  const a = A(20, 25, 50, 80, 70, 60, 45);
  const medicine = SKILLS.find((s) => s.name === "Medicine")!;
  it("INT 80 skill starts at 40; +25 +20 = 85", () => {
    expect(skillBase(a, medicine)).toBe(40);
    const lines = skillLines(a, { Medicine: { occupational: 25, personal: 20 } });
    expect(lines.find((l) => l.skill.name === "Medicine")!.total).toBe(85);
    expect(validateSkills(lines).some((f) => f.severity === "error")).toBe(false);
  });
  it("one more point breaks the creation cap", () => {
    const lines = skillLines(a, { Medicine: { occupational: 26, personal: 20 } });
    expect(validateSkills(lines).some((f) => f.message.includes("creation cap"))).toBe(true);
  });
  it("personal pool and per-skill limits", () => {
    expect(validateSkills(skillLines(a, { Athletics: { occupational: 0, personal: 21 } })).some((f) => f.message.includes("per-skill maximum"))).toBe(true);
    expect(validateSkills(skillLines(a, { Athletics: { occupational: 31, personal: 0 } })).some((f) => f.message.includes("cap"))).toBe(true);
  });
});

import { OCCUPATIONS, PRIMARY_BUDGET, applyOccupation, occupationById, primaryAllocation, secondaryRemaining } from "./character";

describe("occupations (notes/OCCUPATION-PACKAGES.md)", () => {
  it("352 entries across the three settings", () => {
    expect(OCCUPATIONS).toHaveLength(352);
    expect(OCCUPATIONS.filter((o) => o.setting === "BP")).toHaveLength(145);
    expect(OCCUPATIONS.filter((o) => o.setting === "SL")).toHaveLength(86);
    expect(OCCUPATIONS.filter((o) => o.setting === "DZ")).toHaveLength(121);
  });
  it("primary budgets come from F07: BP 100, SL 80, DZ 60", () => expect(PRIMARY_BUDGET).toEqual({ BP: 100, SL: 80, DZ: 60 }));
  it("every suggested allocation sums to its setting's budget; only the six custom entries are empty", () => {
    const empty = OCCUPATIONS.filter((o) => o.primary.length === 0);
    expect(empty.map((o) => o.name).sort()).toEqual(["Apprentice", "Displaced Civilian", "Refugee", "Retired Specialist", "Retiree", "Unemployed"]);
    for (const o of OCCUPATIONS.filter((x) => x.primary.length)) {
      expect(o.primary.reduce((n, [, p]) => n + p, 0), o.id).toBe(PRIMARY_BUDGET[o.setting]);
      expect(new Set(o.primary.map(([s]) => s)).size, o.id).toBe(5);
    }
  });
  it("the BP pattern is 30/25/20/15/10", () => {
    for (const o of OCCUPATIONS.filter((x) => x.setting === "BP" && x.primary.length)) expect(o.primary.map(([, p]) => p), o.id).toEqual([30, 25, 20, 15, 10]);
  });
  it("O-001 Private Investigator", () => {
    const o = occupationById("O-001")!;
    expect(o.name).toBe("Private Investigator");
    expect(primaryAllocation(o)).toEqual({ Persuasion: 30, Search: 25, Computing: 20, Research: 15, Forensics: 10 });
  });
  it("applying an occupation replaces occupational points, keeps personal ones, and respects the caps", () => {
    const o = occupationById("O-001")!;
    const a = applyOccupation({ Athletics: { occupational: 20, personal: 5 }, Search: { occupational: 0, personal: 10 } }, o);
    expect(a.Athletics).toEqual({ occupational: 0, personal: 5 });
    expect(a.Search).toEqual({ occupational: 25, personal: 10 });
    expect(secondaryRemaining(a)).toBe(0);
    expect(secondaryRemaining(applyOccupation({}, occupationById("O-008")!))).toBe(20); // Signal Lost: 80 of 100
  });
});

import { COMPETENCIES, COMPETENCY_BUDGET, competencyBonus, competencyById, competencyCdr, competencyLines, competencyTotals, personalCost, validateCompetencies } from "./character";

describe("competencies (notes/SKILL-NOTES.md, F07 fixture B)", () => {
  it("550 competencies: 355 general and 195 occupational, as the roster table says", () => {
    expect(COMPETENCIES).toHaveLength(550);
    expect(COMPETENCIES.filter((c) => c.tier === "general")).toHaveLength(355);
    expect(COMPETENCIES.filter((c) => c.tier === "occupational")).toHaveLength(195);
    expect(COMPETENCIES.filter((c) => c.pub === "BP")).toHaveLength(350);
  });
  it("complexity distribution matches the F09 audit {1:6, 2:94, 3:200, 4:78, 5:82, 6:63, 7:27}", () => {
    const d: Record<number, number> = {};
    for (const c of COMPETENCIES) d[c.complexity] = (d[c.complexity] ?? 0) + 1;
    expect(d).toEqual({ 1: 6, 2: 94, 3: 200, 4: 78, 5: 82, 6: 63, 7: 27 });
  });
  it("budgets BP 10, SL 15, DZ 20", () => expect(COMPETENCY_BUDGET).toEqual({ BP: 10, SL: 15, DZ: 20 }));
  it("fixture B: c1 II costs 2, c2 I costs 2, c3 II costs 6; total 10; CDR 300+200+900 = 1400", () => {
    expect(personalCost(1, 2)).toBe(2);
    expect(personalCost(2, 1)).toBe(2);
    expect(personalCost(3, 2)).toBe(6);
    expect(competencyCdr(1, 2) + competencyCdr(2, 1) + competencyCdr(3, 2)).toBe(1400);
  });
  it("an occupational II to personal III upgrade of complexity 3 costs 6 and adds 1200 CDR", () => {
    expect(personalCost(3, 3, 2)).toBe(6);
    expect(competencyCdr(3, 3) - competencyCdr(3, 2)).toBe(1200);
  });
  it("bonus B(L): 0/5/10/15/20", () => expect([1, 2, 3, 4, 5].map(competencyBonus)).toEqual([0, 5, 10, 15, 20]));
  it("duplicate justified grants II and IV merge to IV, not added", () => {
    const lines = competencyLines({ grants: [["G-122", 2], ["G-122", 4]], excluded: [], personal: {} });
    expect(lines).toHaveLength(1);
    expect(lines[0].level).toBe(4);
    expect(lines[0].cost).toBe(0);
  });
  it("every occupation grant exists in the catalogue at levels I–V", () => {
    for (const o of OCCUPATIONS) for (const [id, level] of o.grants) {
      expect(competencyById(id), `${o.id} ${id}`).toBeTruthy();
      expect(level >= 1 && level <= 5).toBe(true);
    }
    expect(OCCUPATIONS.filter((o) => o.grants.length === 0)).toHaveLength(6);
  });
  it("O-001 Private Investigator baseline: G-122 III, G-161 II, G-090 II", () => {
    expect(occupationById("O-001")!.grants).toEqual([["G-122", 3], ["G-161", 2], ["G-090", 2]]);
  });
  it("excluded grants drop out; budget is checked", () => {
    const g = occupationById("O-001")!.grants;
    expect(competencyLines({ grants: g, excluded: ["G-122"], personal: {} }).map((l) => l.id)).toEqual(["G-161", "G-090"]);
    const lines = competencyLines({ grants: [], excluded: [], personal: { "G-122": 5 } }); // complexity 2: 2 × 16 = 32
    expect(competencyTotals(lines).spent).toBe(32);
    expect(validateCompetencies(lines, "BP").some((f) => f.severity === "error" && f.message.includes("exceed"))).toBe(true);
    expect(validateCompetencies(competencyLines({ grants: [], excluded: [], personal: { "G-122": 2 } }), "BP").some((f) => f.severity === "error")).toBe(false);
  });
  it("personal IV/V need approval; unknown IDs are errors", () => {
    const f = validateCompetencies(competencyLines({ grants: [], excluded: [], personal: { "G-122": 4, "X-1": 1 } }), "DZ");
    expect(f.some((x) => x.message.includes("GM approval"))).toBe(true);
    expect(f.some((x) => x.severity === "error" && x.message.includes("not a competency"))).toBe(true);
  });
});

import { BASE_SLOTS, RETRAINING_LIMIT, SLOT_THRESHOLDS, capacityFor } from "./character";

describe("competency capacity (CCDD-12, F07 fixture C)", () => {
  it("base slots 2/3/4, retraining limits 1/1/2, seven thresholds", () => {
    expect(BASE_SLOTS).toEqual({ BP: 2, SL: 3, DZ: 4 });
    expect(RETRAINING_LIMIT).toEqual({ BP: 1, SL: 1, DZ: 2 });
    expect(SLOT_THRESHOLDS.map(([t]) => t)).toEqual([0, 10000, 25000, 50000, 100000, 200000, 400000]);
    expect(SLOT_THRESHOLDS.map(([, k]) => k)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });
  it("fixture C: CDR 25000 gives 2 extra slots, BP 4 and DZ 6; 24999 gives 1", () => {
    expect(capacityFor(25000, "BP")).toMatchObject({ extra: 2, capacity: 4 });
    expect(capacityFor(25000, "DZ")).toMatchObject({ extra: 2, capacity: 6 });
    expect(capacityFor(24999, "BP")).toMatchObject({ extra: 1, capacity: 3 });
  });
  it("police officer example: CDR 13700 gives K=1, BP 3, SL 4, DZ 5, next 25000, 11300 remaining", () => {
    const c = capacityFor(13700, "BP");
    expect(c).toMatchObject({ extra: 1, capacity: 3, next: 25000, remaining: 11300 });
    expect(capacityFor(13700, "SL").capacity).toBe(4);
    expect(capacityFor(13700, "DZ").capacity).toBe(5);
    expect(c.progress).toBeCloseTo(((13700 - 10000) / 15000) * 100, 5);
    expect(capacityFor(15300, "BP").capacity).toBe(3);
  });
  it("at 400000 or above: BP 8, SL 9, DZ 10, no next threshold", () => {
    expect([capacityFor(400000, "BP").capacity, capacityFor(400000, "SL").capacity, capacityFor(400000, "DZ").capacity]).toEqual([8, 9, 10]);
    expect(capacityFor(999999, "BP")).toMatchObject({ next: null, remaining: 0, progress: 100 });
  });
  it("nothing at zero CDR", () => expect(capacityFor(0, "BP")).toMatchObject({ extra: 0, capacity: 2, next: 10000 }));
  it("the police officer's CDR from the table equals the sum of 100 x c x (2^L - 1)", () => {
    const rows: [number, number][] = [[3, 3], [4, 3], [2, 3], [3, 2], [4, 2], [4, 2], [3, 3], [2, 3], [2, 2]];
    expect(rows.reduce((n, [c, l]) => n + competencyCdr(c, l), 0)).toBe(13700);
  });
});
