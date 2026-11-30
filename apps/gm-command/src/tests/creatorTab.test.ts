import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { diceTray } from "@blackbox/dice-tray";
import App from "../App.svelte";
import { campaign } from "../lib/campaign.svelte";
import { characters } from "../lib/characters.svelte";
import { nav } from "../lib/nav.svelte";
import { ui } from "../lib/ui.svelte";

beforeEach(() => {
  characters.list = [];
  characters.selectedId = "";
  campaign.replace(null);
  ui.closeAll();
  nav.go("campaign");
});

describe("Character Creator tab", () => {
  it("opens from the left nav and offers a new character", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("nav-creator"));
    expect(screen.getByTestId("creator-tab")).toBeTruthy();
    expect(screen.getByTestId("start")).toBeTruthy();
  });

  it("saves into GM Command's own characters, so the Characters tab shows them", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("nav-creator"));
    await fireEvent.click(screen.getByTestId("start"));
    await tick();
    expect(characters.list).toHaveLength(1);
    await fireEvent.click(screen.getByTestId("nav-characters"));
    expect(screen.getByTestId("character-add")).toBeTruthy();
    expect(characters.selected?.id).toBe(characters.list[0].id);
  });

  it("starts in GM mode and does not add a second dice tray", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("nav-creator"));
    await fireEvent.click(screen.getByTestId("start"));
    await tick();
    expect((screen.getByTestId("gm-mode") as HTMLInputElement).checked).toBe(true);
    // GM Command keeps its own tray button; the creator adds no second one or dock.
    expect(screen.getAllByTestId("open-dice")).toHaveLength(1);
    diceTray.open();
    await tick();
    expect(screen.queryByTestId("dice-dock")).toBeNull();
    diceTray.close();
  });

  it("Print on the Review step prints only the sheet, not the window", async () => {
    const seen: { hidden: string[]; sheetOnPath: boolean; navHidden: boolean } = { hidden: [], sheetOnPath: false, navHidden: false };
    const spy = vi.spyOn(window, "print").mockImplementation(() => {
      seen.hidden = [...document.querySelectorAll("[data-print-hide]")].map((e) => e.tagName);
      seen.sheetOnPath = !!screen.getByTestId("print-sheet").closest("[data-print-path]");
      seen.navHidden = screen.getByTestId("nav-campaign").closest("nav")!.hasAttribute("data-print-hide");
    });
    render(App);
    await fireEvent.click(screen.getByTestId("nav-creator"));
    await fireEvent.click(screen.getByTestId("start"));
    await fireEvent.click(screen.getByTestId("step-review"));
    await fireEvent.click(screen.getByTestId("print"));
    expect(spy).toHaveBeenCalledOnce();
    expect(seen.sheetOnPath).toBe(true);
    expect(seen.navHidden).toBe(true);
    expect(seen.hidden.length).toBeGreaterThan(3);
    window.dispatchEvent(new Event("afterprint"));
    expect(document.querySelectorAll("[data-print-hide], [data-print-path]")).toHaveLength(0);
    spy.mockRestore();
  });
});
