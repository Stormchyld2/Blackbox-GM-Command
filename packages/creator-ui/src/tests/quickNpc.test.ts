import { describe, expect, it } from "vitest";
import { attributeTotal, competencyLines, competencyTotals, occupationById, skillLines, validateAttributes } from "@blackbox/engines";
import { blankCharacter } from "@blackbox/sheet-ui";
import { QUICK_NPC_OCCUPATIONS, generateNpc, makeRng } from "../lib/quickNpc";
import { reviewFindings } from "../lib/wizard";

describe("Quick NPC generator", () => {
  it("offers the Blackbox Protocol occupations that have a full allocation", () => {
    expect(QUICK_NPC_OCCUPATIONS.length).toBeGreaterThan(100);
    expect(QUICK_NPC_OCCUPATIONS.every((o) => o.setting === "BP")).toBe(true);
  });

  it("is repeatable from a seed and different between seeds", () => {
    const id = QUICK_NPC_OCCUPATIONS[0].id;
    expect(generateNpc(id, makeRng(7))?.hook).toBe(generateNpc(id, makeRng(7))?.hook);
    expect(new Set([1, 2, 3, 4, 5, 6].map((s) => generateNpc(id, makeRng(s))?.seed.name)).size).toBeGreaterThan(1);
  });

  it("refuses an occupation it cannot build", () => {
    expect(generateNpc("O-000")).toBeUndefined();
  });

  it("obeys the creator's rules for every occupation and several seeds", () => {
    for (const o of QUICK_NPC_OCCUPATIONS) {
      for (const seed of [1, 2, 3]) {
        const npc = generateNpc(o.id, makeRng(seed * 977 + o.id.length))!;
        const c = blankCharacter(npc.seed);
        const label = `${o.id} ${o.name} seed ${seed}`;
        expect(attributeTotal(c.attributes), label).toBe(350);
        expect(validateAttributes(c.attributes).filter((f) => f.severity === "error"), label).toEqual([]);
        const all = Object.values(c.skills);
        expect(all.reduce((n, s) => n + s.occupational, 0), label).toBe(100);
        expect(all.reduce((n, s) => n + s.personal, 0), label).toBe(100);
        expect(Math.max(...all.map((s) => s.personal)), label).toBeLessThanOrEqual(20);
        const lines = competencyLines({ grants: occupationById(o.id)!.grants, excluded: [], personal: c.competencies });
        expect(competencyTotals(lines).spent, label).toBeLessThanOrEqual(10);
        expect(skillLines(c.attributes, c.skills).every((l) => l.total <= 85), label).toBe(true);
        expect(reviewFindings(c).filter((f) => f.severity === "error"), label).toEqual([]);
        expect(npc.topSkills).toHaveLength(3);
      }
    }
  });
});
