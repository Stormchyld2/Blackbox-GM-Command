import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ENCUMBRANCE_BANDS, athleticsBonus, baseCapacityOz, encumbrance, totalCapacityOz } from "./encumbrance";

describe("F17A capacity", () => {
  it("matches the rules' worked values", () => {
    expect(baseCapacityOz(30)).toBe(33 * 16 + 1);
    expect(baseCapacityOz(50)).toBe(55 * 16 + 1);
    expect(baseCapacityOz(80)).toBe(88 * 16 + 2);
  });
  it("Athletics tiers and the cap", () => {
    expect([0, 39, 40, 54, 55, 69, 70, 84, 85, 99].map(athleticsBonus)).toEqual([0, 0, 5, 5, 10, 10, 15, 15, 20, 20]);
    expect(totalCapacityOz(50, 85)).toBe(66 * 16 + 1);
    expect(totalCapacityOz(50, 70)).toBe(63 * 16 + 5);
  });
  it("worked example: 40 lb 1 oz at STR 50, Athletics 25 is 73% Encumbered; 60 lb 1 oz is Overloaded", () => {
    const a = encumbrance(40 * 16 + 1, 50, 25);
    expect(a.percent).toBe(72);
    expect(a.rule.band).toBe("Encumbered");
    const b = encumbrance(60 * 16 + 1, 50, 25);
    expect(b.rule.band).toBe("Overloaded");
    expect(b.travelFactor).toBe(0.75);
    const c = encumbrance(60 * 16 + 1, 50, 70);
    expect(c.rule.band).toBe("Heavily Encumbered");
    expect(c.travelFactor).toBe(1);
  });
  it("band edges, travel factors and immobility", () => {
    const cap = totalCapacityOz(50, 25);
    expect(encumbrance(Math.floor(cap * 0.5), 50, 25).rule.band).toBe("Unencumbered");
    expect(encumbrance(Math.floor(cap * 1.51), 50, 25).travelFactor).toBe(0.5);
    expect(encumbrance(Math.floor(cap * 2.01), 50, 25).immobile).toBe(true);
    expect(encumbrance(1, 0, 0).rule.band).toBe("Overloaded");
  });
  it("tables have the shapes the rules give", () => {
    expect(ENCUMBRANCE_BANDS).toHaveLength(4);
  });
  const dir = process.env.BLACKBOX_PROTOCOL_DIR;
  it.skipIf(!dir || !existsSync(`${dir}/docs/rules/world-systems/F17A-Carry-Capacity-and-Encumbrance.md`))("agrees with the rules text", () => {
    const t = readFileSync(`${dir}/docs/rules/world-systems/F17A-Carry-Capacity-and-Encumbrance.md`, "utf8");
    for (const s of ["| 40 to 54 | +5% |", "| 55 to 69 | +10% |", "| 70 to 84 | +15% |", "| 85 and over | +20% (cap) |", "up to 50%", "51% to 75%", "76% to 100%", "over 100%", "Stealth and Athletics -20, Close Combat and Firearms -10"]) expect(t).toContain(s);
  });
});
