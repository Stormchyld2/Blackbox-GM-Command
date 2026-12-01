import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { PORTRAIT_MAX_CHARS, blankCharacter, characterFile, parseCharacterFile } from "@blackbox/sheet-ui";
import App from "../Creator.svelte";
import PrintSheet from "../components/PrintSheet.svelte";
import { characters, session, wizard } from "../lib/creator.svelte";
import { rollContext } from "../lib/rollContext.svelte";
import { PORTRAIT_CHOICES, SILHOUETTES } from "../lib/portraits";

beforeEach(() => {
  characters.list = [];
  characters.selectedId = "";
  session.gm = false;
  wizard.go("background");
  rollContext.reset();
});

describe("portrait", () => {
  it("offers built-in silhouettes", () => {
    expect(SILHOUETTES.length).toBeGreaterThan(3);
    expect(PORTRAIT_CHOICES.every((p) => p.src.startsWith("data:image/"))).toBe(true);
  });

  it("picks one in the Background step and prints it in the frame", async () => {
    render(App);
    characters.add({ name: "Pic" });
    wizard.go("background");
    await tick();
    await fireEvent.click(screen.getByTestId(`portrait-choice-${SILHOUETTES[0].id}`));
    await tick();
    expect(characters.selected?.portrait).toBe(SILHOUETTES[0].src);
    await fireEvent.click(screen.getByTestId("portrait-clear"));
    await tick();
    expect(characters.selected?.portrait).toBe("");
  });

  it("imports a small picture file", async () => {
    render(App);
    characters.add({ name: "Pic" });
    wizard.go("background");
    await tick();
    const file = new File([new Uint8Array([137, 80, 78, 71])], "me.png", { type: "image/png" });
    await fireEvent.change(screen.getByTestId("portrait-file"), { target: { files: [file] } });
    await new Promise((r) => setTimeout(r, 1800));
    await tick();
    expect(characters.selected?.portrait.startsWith("data:image/png")).toBe(true);
  });

  it("refuses a file that is not a picture", async () => {
    render(App);
    characters.add({ name: "Pic" });
    wizard.go("background");
    await tick();
    const file = new File(["hello"], "x.txt", { type: "text/plain" });
    await fireEvent.change(screen.getByTestId("portrait-file"), { target: { files: [file] } });
    await new Promise((r) => setTimeout(r, 30));
    await tick();
    expect(screen.getByTestId("portrait-error").textContent).toContain("PNG, JPG or WebP");
    expect(characters.selected?.portrait).toBe("");
  });

  it("is kept in the character file, and a bad or oversized value falls back to none", () => {
    const c = blankCharacter({ name: "A", portrait: SILHOUETTES[1].src });
    const parsed = parseCharacterFile(characterFile(c));
    expect(parsed.ok && parsed.character.portrait).toBe(SILHOUETTES[1].src);
    const bad = parseCharacterFile(characterFile(blankCharacter({ name: "B", portrait: "javascript:alert(1)" })));
    expect(bad.ok && bad.character.portrait).toBe("");
    const big = parseCharacterFile(characterFile(blankCharacter({ name: "C", portrait: "data:image/png;base64," + "A".repeat(PORTRAIT_MAX_CHARS) })));
    expect(big.ok && big.character.portrait).toBe("");
    expect(characters.setPortrait("none", "https://example.com/x.png")).toBe(false);
  });

  it("shows the picture in the sheet's frame, or an empty frame without one", () => {
    const { unmount } = render(PrintSheet, { props: { c: blankCharacter({ name: "A", portrait: SILHOUETTES[0].src }) } });
    expect(screen.getAllByTestId("portrait-img")[0].getAttribute("src")).toBe(SILHOUETTES[0].src);
    unmount();
    render(PrintSheet, { props: { c: blankCharacter({ name: "B" }) } });
    expect(screen.getAllByTestId("portrait-empty").length).toBeGreaterThan(0);
  });
});

describe("sheet banner", () => {
  it("heads the sheet with the banner, logo and the page title as live text", () => {
    render(PrintSheet, { props: { c: blankCharacter({ name: "A" }) } });
    expect(screen.getAllByTestId("sheet-banner")).toHaveLength(5);
    expect(screen.getAllByTestId("sheet-title").map((e) => e.textContent)).toEqual(["Character Sheet", "Competencies & Advancement", "Equipment & Combat", "Finances & Resources", "Character Dossier"]);
    expect(screen.getAllByAltText("Blackbox Protocol").length).toBe(5);
  });
});
