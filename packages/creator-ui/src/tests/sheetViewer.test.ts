import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { diceTray } from "@blackbox/dice-tray";
import App from "../Creator.svelte";
import { characters, session, wizard } from "../lib/creator.svelte";
import { rollContext } from "../lib/rollContext.svelte";

beforeEach(() => {
  characters.list = [];
  characters.selectedId = "";
  session.gm = false;
  session.fix = null;
  session.view = "build";
  wizard.go("setting");
  rollContext.reset();
  diceTray.close();
});

async function openViewer() {
  render(App);
  await fireEvent.click(screen.getByTestId("start"));
  characters.edit(characters.list[0].id, { name: "Ada Test" });
  wizard.go("review");
  await tick();
  await fireEvent.click(screen.getByTestId("open-viewer"));
  await tick();
}

describe("sheet viewer", () => {
  it("shows all five pages, then one page at a time with next and previous", async () => {
    await openViewer();
    const stage = screen.getByTestId("viewer-stage");
    for (const n of [1, 2, 3, 4, 5]) expect(stage.querySelector(`[data-testid="sheet-page-${n}"]`)).toBeTruthy();
    await fireEvent.click(screen.getByTestId("viewer-page-3"));
    await tick();
    expect(stage.querySelector('[data-testid="sheet-page-3"]')).toBeTruthy();
    expect(stage.querySelector('[data-testid="sheet-page-1"]')).toBeNull();
    await fireEvent.click(screen.getByTestId("viewer-next"));
    await tick();
    expect(stage.querySelector('[data-testid="sheet-page-4"]')).toBeTruthy();
    await fireEvent.click(screen.getByTestId("viewer-prev"));
    await fireEvent.click(screen.getByTestId("viewer-prev"));
    await tick();
    expect(stage.querySelector('[data-testid="sheet-page-2"]')).toBeTruthy();
    await fireEvent.click(screen.getByTestId("viewer-all"));
    await tick();
    expect(stage.querySelector('[data-testid="sheet-page-5"]')).toBeTruthy();
  });

  it("zooms in and out, and goes back to fitting the width", async () => {
    await openViewer();
    const pct = () => Number(screen.getByTestId("viewer-zoom").textContent!.replace("%", ""));
    await fireEvent.click(screen.getByTestId("viewer-zoom-in"));
    const up = pct();
    await fireEvent.click(screen.getByTestId("viewer-zoom-in"));
    expect(pct()).toBeGreaterThan(up);
    await fireEvent.click(screen.getByTestId("viewer-zoom-out"));
    expect(pct()).toBe(up);
    await fireEvent.click(screen.getByTestId("viewer-fit"));
    expect(screen.getByTestId("viewer-fit").getAttribute("aria-pressed")).toBe("true");
  });

  it("edits fields on the pages and saves them to the character; closing keeps the edits", async () => {
    await openViewer();
    expect(screen.queryByTestId("viewer-edit-note")).toBeNull();
    await fireEvent.click(screen.getByTestId("viewer-edit"));
    await tick();
    expect(screen.getByTestId("viewer-edit-note")).toBeTruthy();
    const name = screen.getAllByLabelText("Character name", { selector: "input" })[0] as HTMLInputElement;
    await fireEvent.input(name, { target: { value: "Ada Lovelace" } });
    expect(characters.list[0].name).toBe("Ada Lovelace");
    const aliases = screen.getAllByLabelText("aliases")[0] as HTMLInputElement;
    await fireEvent.input(aliases, { target: { value: "Ghost" } });
    expect(characters.list[0].dossier.aliases).toBe("Ghost");
    const wounds = screen.getByLabelText("Wounds and injuries") as HTMLInputElement;
    await fireEvent.input(wounds, { target: { value: "Bruised ribs" } });
    expect(characters.list[0].dossier.wounds).toBe("Bruised ribs");
    // A table cell on page 4 (income) and a goal line on page 5.
    const cell = screen.getAllByLabelText("Source, row 1")[0] as HTMLInputElement;
    await fireEvent.input(cell, { target: { value: "Consulting" } });
    expect(characters.list[0].sheetTables.income?.[0]?.[0]).toBe("Consulting");
    const goal = screen.getByLabelText("Short-term goal 1") as HTMLInputElement;
    await fireEvent.input(goal, { target: { value: "Find the ledger" } });
    expect(JSON.stringify(characters.list[0].sheetTables)).toContain("Find the ledger");
    await fireEvent.click(screen.getByTestId("viewer-close"));
    await tick();
    expect(screen.queryByTestId("sheet-viewer")).toBeNull();
    expect(characters.list[0].name).toBe("Ada Lovelace");
  });

  it("random info fill-in fills blanks, keeps typed text, and re-rolls", async () => {
    await openViewer();
    await fireEvent.click(screen.getByTestId("random-fill"));
    await tick();
    const c = () => characters.list[0];
    expect(c().name).toBe("Ada Test");
    expect(c().dossier.hair).toBeTruthy();
    expect(Object.keys(c().identityPrompts).length).toBeGreaterThan(0);
    expect(screen.getByTestId("random-fill").textContent).toContain("Re-roll");
    characters.setDossier(c().id, "eyes", "Violet");
    await fireEvent.click(screen.getByTestId("random-fill"));
    await tick();
    expect(c().dossier.eyes).toBe("Violet");
    expect(c().name).toBe("Ada Test");
  });

  it("shows plain text, not typing boxes, when not editing", async () => {
    await openViewer();
    expect(screen.getByTestId("viewer-stage").querySelector("input, textarea")).toBeNull();
  });
});
