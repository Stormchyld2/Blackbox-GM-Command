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
