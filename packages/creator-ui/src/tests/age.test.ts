import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { attributeTotal, ageSkillCap } from "@blackbox/engines";
import { blankCharacter, characterFile, parseCharacterFile } from "@blackbox/sheet-ui";
import App from "../Creator.svelte";
import PrintSheet from "../components/PrintSheet.svelte";
import { characters, session, wizard } from "../lib/creator.svelte";
import { rollContext } from "../lib/rollContext.svelte";
import { reviewFindings, stepIssues } from "../lib/wizard";

beforeEach(() => {
  characters.list = [];
  characters.selectedId = "";
  session.gm = false;
  wizard.go("attributes");
  rollContext.reset();
});

const start = () => {
  const id = characters.add({ name: "Tester", attributes: { STR: 50, CON: 50, DEX: 50, INT: 50, PER: 50, WIL: 50, PRE: 50 } });
  wizard.go("attributes");
  return id;
};

describe("starting age and the age trade", () => {
  it("moves the points, keeps 350, and records the trade", () => {
    const id = start();
    characters.setStartingAge(id, 24);
    expect(characters.setAgeTrade(id, { from: "INT", to: "STR", points: 5 })).toEqual([]);
    const c = characters.selected!;
    expect([c.attributes.STR, c.attributes.INT]).toEqual([55, 45]);
    expect(attributeTotal(c.attributes)).toBe(350);
    expect(c.ageTrade).toEqual({ from: "INT", to: "STR", points: 5 });
  });

  it("refuses the wrong direction, an oversized trade, and a trade without an age; nothing moves", () => {
    const id = start();
    expect(characters.setAgeTrade(id, { from: "INT", to: "STR", points: 2 })[0]).toContain("starting age");
    characters.setStartingAge(id, 24);
    expect(characters.setAgeTrade(id, { from: "STR", to: "INT", points: 2 })[0]).toContain("wrong direction");
    expect(characters.setAgeTrade(id, { from: "INT", to: "STR", points: 6 })[0]).toContain("at most 5");
    characters.setStartingAge(id, 40);
    expect(characters.setAgeTrade(id, { from: "INT", to: "STR", points: 1 })[0]).toContain("no age trade");
    expect(characters.selected!.attributes.STR).toBe(50);
    expect(characters.selected!.ageTrade).toBeNull();
  });

  it("replaces an earlier trade instead of stacking, and takes it back", () => {
    const id = start();
    characters.setStartingAge(id, 60);
    characters.setAgeTrade(id, { from: "STR", to: "INT", points: 5 });
    characters.setAgeTrade(id, { from: "DEX", to: "PER", points: 3 });
    const c = characters.selected!;
    expect([c.attributes.STR, c.attributes.INT, c.attributes.DEX, c.attributes.PER]).toEqual([50, 50, 47, 53]);
    expect(characters.clearAgeTrade(id)).toEqual([]);
    expect(characters.selected!.attributes.DEX).toBe(50);
    expect(characters.selected!.ageTrade).toBeNull();
  });

  it("flags a trade that no longer fits the age, in the Attributes step and the Review checklist", () => {
    const id = start();
    characters.setStartingAge(id, 24);
    characters.setAgeTrade(id, { from: "INT", to: "STR", points: 5 });
    characters.setStartingAge(id, 60); // now the wrong direction
    const c = characters.selected!;
    expect(stepIssues(c, "attributes").some((m) => m.includes("wrong direction"))).toBe(true);
    expect(reviewFindings(c).some((f) => f.step === "Attributes" && f.severity === "error")).toBe(true);
  });

  it("gives ages 50 and over a 25 cap on one personal skill, enforced in the Skills step", () => {
    const id = start();
    characters.setSkill(id, "Search", "personal", 25);
    expect(stepIssues(characters.selected!, "skills").length).toBeGreaterThan(0);
    characters.setStartingAge(id, 55);
    expect(ageSkillCap(55)).toBe(25);
    expect(stepIssues(characters.selected!, "skills")).toEqual([]);
    characters.setSkill(id, "Persuasion", "personal", 21);
    expect(stepIssues(characters.selected!, "skills").length).toBeGreaterThan(0);
  });

  it("survives the character file and prints", () => {
    const c = blankCharacter({ name: "Old Hand", startingAge: 61, ageTrade: { from: "STR", to: "WIL", points: 4 } });
    const parsed = parseCharacterFile(characterFile(c));
    expect(parsed.ok && parsed.character.startingAge).toBe(61);
    expect(parsed.ok && parsed.character.ageTrade).toEqual({ from: "STR", to: "WIL", points: 4 });
    render(PrintSheet, { props: { c } });
    expect(screen.getByTestId("ps-age").textContent).toContain("61");
    expect(screen.getByTestId("ps-age").textContent).toContain("4 points STR to WIL");
  });

  it("drives the trade from the Attributes step", async () => {
    render(App);
    const id = start();
    await tick();
    await fireEvent.input(screen.getByTestId("age-input"), { target: { value: "55" } });
    await tick();
    expect(screen.getByTestId("age-band").textContent).toContain("50 to 69");
    await fireEvent.click(screen.getByTestId("age-take"));
    await tick();
    expect(characters.selected?.id).toBe(id);
    expect(characters.selected?.ageTrade?.points).toBe(5);
    expect(screen.getByTestId("age-trade")).toBeTruthy();
    expect(attributeTotal(characters.selected!.attributes)).toBe(350);
  });
});
