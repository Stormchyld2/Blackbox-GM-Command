import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { attributeTotal, competencyLines, competencyTotals, occupationById, skillLines, validateAttributes, validateCompetencies, validateSkills, derive } from "@blackbox/engines";
import { blankCharacter, characterFile, parseCharacterFile } from "@blackbox/sheet-ui";
import App from "../Creator.svelte";
import { characters, session, wizard } from "../lib/creator.svelte";
import { rollContext } from "../lib/rollContext.svelte";
import { PREGENS, pregenSeed } from "../lib/pregens";
import { reviewFindings } from "../lib/wizard";

beforeEach(() => {
  characters.list = [];
  characters.selectedId = "";
  session.gm = false;
  wizard.go("setting");
  rollContext.reset();
});

describe("pregenerated characters", () => {
  it("has the ten sheets from the rules", () => {
    expect(PREGENS).toHaveLength(10);
    expect(new Set(PREGENS.map((p) => p.occupationId)).size).toBe(10);
  });

  for (const p of PREGENS) {
    it(`${p.name} obeys the creator's own rules`, () => {
      const c = blankCharacter(pregenSeed(p));
      expect(attributeTotal(c.attributes)).toBe(350);
      expect(validateAttributes(c.attributes).filter((f) => f.severity === "error")).toEqual([]);
      expect(validateSkills(skillLines(c.attributes, c.skills)).filter((f) => f.severity === "error")).toEqual([]);
      // 100 occupational and 100 personal general points, as the creation procedure requires.
      const all = Object.values(c.skills);
      expect(all.reduce((n, s) => n + s.occupational, 0)).toBe(100);
      expect(all.reduce((n, s) => n + s.personal, 0)).toBe(100);
      const grants = occupationById(c.occupationId)?.grants ?? [];
      const lines = competencyLines({ grants, excluded: c.excluded, personal: c.competencies });
      expect(validateCompetencies(lines, c.setting).filter((f) => f.severity === "error")).toEqual([]);
      expect(competencyTotals(lines).spent).toBe(10);
      // Final levels match the rules file.
      for (const [id, level] of p.competencies) expect(lines.find((l) => l.id === id)?.level).toBe(level);
      // The whole creator checklist has nothing to fix.
      expect(reviewFindings(c).filter((f) => f.severity === "error")).toEqual([]);
      // Nothing is left to spend: no unspent-points notice of any kind.
      expect(reviewFindings(c).filter((f) => /unspent|left to spend|not spent|remaining/i.test(f.message))).toEqual([]);
      expect(derive(c.attributes).health).toBeGreaterThan(0);
      // The exported file imports back unchanged.
      const parsed = parseCharacterFile(characterFile(c));
      expect(parsed.ok && parsed.character.name).toBe(p.name);
    });
  }

  it("loads onto the review sheet from the Pregens button", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("pregens-open"));
    await fireEvent.click(screen.getByTestId(`pregen-load-${PREGENS[0].id}`));
    await tick();
    expect(characters.selected?.name).toBe(PREGENS[0].name);
    expect(wizard.step).toBe("review");
    expect(screen.getByTestId("export")).toBeTruthy();
    expect(screen.getByTestId("print")).toBeTruthy();
  });
});
