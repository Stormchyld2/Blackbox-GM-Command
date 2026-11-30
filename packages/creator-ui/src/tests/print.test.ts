import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { printOnly } from "../lib/print";

const build = () => {
  document.body.innerHTML = `
    <div id="shell"><nav id="nav"></nav>
      <div id="col"><header id="top"></header>
        <main id="view"><section id="before"></section><div id="wrap"><article id="sheet"></article><aside id="aside"></aside></div></main>
        <footer id="foot"></footer></div></div>
    <div id="modal"></div>`;
  return document.getElementById("sheet")!;
};
const hidden = () => [...document.querySelectorAll("[data-print-hide]")].map((e) => e.id).sort();
const path = () => [...document.querySelectorAll("[data-print-path]")].map((e) => e.tagName.toLowerCase()).sort();

describe("print only the sheet", () => {
  it("hides everything off the path to the sheet while printing, and restores it after", () => {
    const sheet = build();
    let during: { hidden: string[]; path: string[] } | null = null;
    printOnly(sheet, () => { during = { hidden: hidden(), path: path() }; });
    expect(during!.hidden).toEqual(["aside", "before", "foot", "modal", "nav", "top"]);
    expect(document.getElementById("sheet")!.hasAttribute("data-print-path")).toBe(true);
    expect(document.getElementById("shell")!.hasAttribute("data-print-path")).toBe(true);
    expect(document.getElementById("view")!.hasAttribute("data-print-path")).toBe(true);
    // afterprint puts the page back.
    window.dispatchEvent(new Event("afterprint"));
    expect(hidden()).toEqual([]);
    expect(path()).toEqual([]);
  });

  it("restores the page even when printing throws", () => {
    const sheet = build();
    const boom = vi.fn(() => { throw new Error("no printer"); });
    expect(() => printOnly(sheet, boom)).toThrow("no printer");
    window.dispatchEvent(new Event("afterprint"));
    expect(hidden()).toEqual([]);
  });

  it("has a print stylesheet that hides the rest and frees the path from scrolling and fixed heights", () => {
    const css = readFileSync(resolve(__dirname, "../theme.css"), "utf8");
    expect(css).toMatch(/@media print[\s\S]*\[data-print-hide\]\s*\{\s*display: none !important/);
    expect(css).toMatch(/\[data-print-path\][^}]*overflow: visible !important/);
    expect(css).toMatch(/\[data-print-path\][^}]*height: auto !important/);
  });
});
