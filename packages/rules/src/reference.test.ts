import { describe, expect, it } from "vitest";
import { PANEL_IDS, panel, reference, sourceUrl } from "./index";

describe("reference data", () => {
  it("has the four GM Screen panels in screen order", () => {
    expect(PANEL_IDS).toEqual(["checks", "combat", "injury", "stress"]);
  });

  it("pins the rules commit it was extracted from", () => {
    expect(reference.source.repo).toBe("Stormchyld2/Blackbox-Protocol");
    expect(reference.source.commit).toMatch(/^[0-9a-f]{40}$/);
  });

  it("every table row has one cell per column", () => {
    for (const p of reference.panels)
      for (const s of p.sections)
        for (const t of s.tables) {
          expect(t.align).toHaveLength(t.columns.length);
          for (const row of t.rows) expect(row, `${p.id}/${s.id}`).toHaveLength(t.columns.length);
        }
  });

  it("carries the current F12 D20 damage table, not the superseded D6", () => {
    const damage = panel("combat")!.sections.find((s) => s.id === "damage")!;
    expect(damage.tables[0].columns).toEqual(["D20", "Base harm"]);
    expect(damage.tables[0].rows).toEqual([
      ["1–5", "1"],
      ["6–10", "2"],
      ["11–15", "3"],
      ["16–20", "4"],
    ]);
  });

  it("includes the procedure steps from the GM aids, in order", () => {
    const steps = (panelId: string, sectionId: string) =>
      panel(panelId)!.sections.find((s) => s.id === sectionId)!.lists[0].items;
    expect(steps("checks", "before-the-roll")).toHaveLength(4);
    expect(steps("checks", "before-the-roll")[0]).toMatch(/^Is the attempt feasible\?/);
    expect(steps("combat", "fallen-teammate")).toHaveLength(4);
    expect(steps("combat", "fallen-teammate")[2]).toContain("Three boxes means death.");
    expect(steps("checks", "worked-examples")).toHaveLength(6);
  });

  it("links to the exact source revision", () => {
    expect(sourceUrl("docs/x.md")).toBe(
      `https://github.com/Stormchyld2/Blackbox-Protocol/blob/${reference.source.commit}/docs/x.md`,
    );
  });
});
