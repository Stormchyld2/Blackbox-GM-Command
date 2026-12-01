import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/svelte";
import { blankAttributes, SKILL_RULES, skillLines } from "@blackbox/engines";
import { blankCharacter } from "@blackbox/sheet-ui";
import { affordableLevel, clampAttribute, clampSkill, competencyRoom } from "../lib/limits";
import { defaultIncomeRow } from "../lib/income";
import PrintSheet from "../components/PrintSheet.svelte";

describe("limits stop at the allotted points", () => {
  it("attributes: 350 in all, 15 to 80 each", () => {
    const a = blankAttributes();
    expect(clampAttribute(a, "STR", 200)).toBe(80);
    expect(clampAttribute(a, "STR", 1)).toBe(15);
    const near = { ...a, STR: 80, CON: 80, DEX: 80, INT: 80, PER: 15, WIL: 15, PRE: 15 };
    expect(clampAttribute(near, "PER", 80)).toBe(15);
    const tight = { ...a, STR: 80, CON: 80, DEX: 80, INT: 50, PER: 20, WIL: 20, PRE: 15 };
    expect(clampAttribute(tight, "PRE", 80)).toBe(20);
  });
  it("attributes: a partly typed number is not pushed up to the minimum until typing ends", () => {
    const a = blankAttributes();
    expect(clampAttribute(a, "STR", 6, false)).toBe(6);
    expect(clampAttribute(a, "STR", 65, false)).toBe(65);
    expect(clampAttribute(a, "STR", 6, true)).toBe(15);
    expect(clampAttribute(a, "STR", 650, false)).toBe(80);
  });
  it("skills: 100 points in a pool, 20 personal on a skill, 85 total", () => {
    const c = blankCharacter({ name: "T" });
    expect(clampSkill(c, "Athletics", "personal", 50)).toBe(SKILL_RULES.personalMaxPerSkill);
    const spent = blankCharacter({ name: "T", skills: { Athletics: { occupational: 0, personal: 20 }, Search: { occupational: 0, personal: 20 }, Streetwise: { occupational: 0, personal: 20 }, Persuasion: { occupational: 0, personal: 20 }, Research: { occupational: 0, personal: 15 } } });
    expect(clampSkill(spent, "Deception", "personal", 20)).toBe(5);
    expect(skillLines(spent.attributes, spent.skills).length).toBeGreaterThan(0);
  });
  it("competencies: cannot afford past the budget", () => {
    const c = blankCharacter({ name: "T", setting: "BP", competencies: { "G-001": 5, "G-002": 5 } });
    expect(competencyRoom(c)).toBeLessThanOrEqual(0);
    expect(affordableLevel(c, "G-003", 1)).toBe(0);
    expect(affordableLevel({ ...c, gmBuild: true }, "G-003", 1)).toBe(1);
  });
});

describe("income and filler", () => {
  it("fills income from the occupation band in Blackbox Protocol only", () => {
    expect(defaultIncomeRow("Teacher", "Academic & Researcher", "BP")?.[2]).toBe("Monthly");
    expect(defaultIncomeRow("Teacher", "Academic & Researcher", "SL")).toBeNull();
    expect(defaultIncomeRow("Burglar", "Criminal", "BP")).toBeNull();
  });
  it("prints the occupation's income row on page 4 until the player enters their own", () => {
    const c = blankCharacter({ name: "T", setting: "BP", occupationId: "O-272", occupation: "Teacher" });
    render(PrintSheet, { c, pages: [4] });
    expect(screen.getByTestId("st-income").textContent).toContain("Teacher: take-home pay");
  });
  it("leaves empty fields blank: no prerequisite or condition filler", () => {
    const c = blankCharacter({ name: "T", occupationId: "O-272", occupation: "Teacher" });
    const { container } = render(PrintSheet, { c, pages: [1, 2] });
    expect(container.textContent).not.toContain("none proposed");
    expect(container.textContent).not.toContain("Conditions: none");
  });
});
