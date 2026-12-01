import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/svelte";
import { blankCharacter } from "@blackbox/sheet-ui";
import PrintSheet from "../components/PrintSheet.svelte";

describe("F17A and F10C on the sheet", () => {
  it("page 3 prints total capacity, Athletics bonus, load class and band penalties", () => {
    const c = blankCharacter({ name: "T", attributes: { STR: 50, CON: 50, DEX: 50, INT: 50, PER: 50, WIL: 50, PRE: 50 } });
    render(PrintSheet, { c, pages: [3] });
    expect(screen.getByTestId("p3-base").textContent).toContain("55 lb 1 oz");
    expect(screen.getByTestId("p3-athletics").textContent).toContain("+0%");
    expect(screen.getByTestId("p3-loadclass").textContent).toMatch(/\d+% (Unencumbered|Encumbered|Heavily Encumbered|Overloaded)/);
    expect(screen.getByTestId("p3-bands").textContent).toContain("Overloaded");
    expect(screen.getByTestId("p3-penalties").textContent).toBeTruthy();
  });
  it("page 2 prints all five credit modes and the hours table", () => {
    render(PrintSheet, { c: blankCharacter({ name: "T" }), pages: [2] });
    expect(screen.getByTestId("p2-modes").querySelectorAll("tbody tr")).toHaveLength(5);
    expect(screen.getByTestId("p2-hours").querySelectorAll("tbody tr")).toHaveLength(7);
    expect(screen.getByTestId("p2-modifier").textContent).toBe("0");
  });
});
