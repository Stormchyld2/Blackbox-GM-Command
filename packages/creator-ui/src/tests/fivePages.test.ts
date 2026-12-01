import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/svelte";
import { blankCharacter, characterFile, parseCharacterFile } from "@blackbox/sheet-ui";
import { fundsTotal } from "@blackbox/engines";
import PrintSheet from "../components/PrintSheet.svelte";

const titles = ["Character Sheet", "Competencies & Advancement", "Equipment & Combat", "Finances & Resources", "Character Dossier"];

describe("five-page sheet", () => {
  it("prints all five pages by default", () => {
    const c = blankCharacter({ name: "Test" });
    const { container } = render(PrintSheet, { c });
    const text = container.textContent!.toLowerCase();
    for (const t of titles) expect(text).toContain(t.toLowerCase());
  });

  it("prints only the chosen pages", () => {
    const c = blankCharacter({ name: "Test" });
    const { container } = render(PrintSheet, { c, pages: [1] });
    const text = container.textContent!.toLowerCase();
    expect(text).toContain("character sheet");
    expect(text).not.toContain("finances & resources");
    expect(text).not.toContain("character dossier");
  });

  it("shows the funds override as cash and bank on page 4", () => {
    const c = blankCharacter({ name: "Test", setting: "BP", startingFunds: 4000, cash: 1000 });
    render(PrintSheet, { c, pages: [4] });
    expect(fundsTotal(4000)).toBe(4000);
    expect(screen.getByTestId("p4-total").textContent).toContain("4,000");
    expect(screen.getByTestId("p4-cash").textContent).toContain("1,000");
    expect(screen.getByTestId("p4-bank").textContent).toContain("3,000");
  });

  it("keeps dossier fields and sheet tables through the character file", () => {
    const c = blankCharacter({ name: "Test", dossier: { aliases: "Ghost" }, sheetTables: { income: [["Salary", "100"]] } });
    const back = parseCharacterFile(characterFile(c));
    expect(JSON.stringify(back)).toContain("Ghost");
    expect(JSON.stringify(back)).toContain("Salary");
  });
});
