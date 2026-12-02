import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { diceTray } from "@blackbox/dice-tray";
import App from "../Creator.svelte";
import { characters, session, wizard } from "../lib/creator.svelte";
import { nav } from "../lib/nav.svelte";
import { rollContext } from "../lib/rollContext.svelte";
import { STUDIO_DEFAULTS, coverScale, studioFilter } from "../lib/studio";
import { PORTRAIT_H, PORTRAIT_W } from "../lib/portraits";
import { PREGENS, pregenSeed } from "../lib/pregens";

beforeEach(() => {
  characters.list = [];
  characters.selectedId = "";
  session.gm = false;
  session.fix = null;
  session.view = "build";
  wizard.go("setting");
  nav.screen = "dashboard";
  rollContext.reset();
  diceTray.close();
});

describe("dashboard", () => {
  it("opens on the dashboard with one big button to start when there are no characters", async () => {
    render(App);
    expect(screen.getByTestId("dashboard-empty")).toBeTruthy();
    await fireEvent.click(screen.getByTestId("start"));
    await tick();
    expect(characters.list.length).toBe(1);
    expect(nav.screen).toBe("builder");
    expect(screen.getByTestId("step-panel")).toBeTruthy();
  });

  it("lists characters, filters, searches and sorts them", async () => {
    characters.add({ name: "Zed", origin: "pc", occupation: "Pilot" });
    characters.add({ name: "Amy", origin: "npc", occupation: "Medic" });
    characters.add({ name: "Bob", origin: "pregen", occupation: "Clerk" });
    render(App);
    const names = () => Array.from(screen.getByTestId("dash-cards").querySelectorAll("strong")).map((e) => e.textContent);
    expect(names()).toEqual(["Amy", "Bob", "Zed"]);
    expect(screen.getByTestId("filter-all").textContent).toContain("(3)");
    expect(screen.getByTestId("filter-pc").textContent).toContain("(2)");
    await fireEvent.click(screen.getByTestId("filter-npc"));
    expect(names()).toEqual(["Amy"]);
    await fireEvent.click(screen.getByTestId("filter-all"));
    await fireEvent.input(screen.getByTestId("dash-search"), { target: { value: "pilot" } });
    expect(names()).toEqual(["Zed"]);
    await fireEvent.input(screen.getByTestId("dash-search"), { target: { value: "" } });
    await fireEvent.change(screen.getByTestId("dash-sort"), { target: { value: "name-desc" } });
    expect(names()).toEqual(["Zed", "Bob", "Amy"]);
    await fireEvent.click(screen.getByTestId("view-list"));
    expect(screen.getByTestId("dash-cards").classList.contains("list")).toBe(true);
    expect(screen.getByTestId("dash-status").textContent).toContain("Characters: 3");
  });

  it("opens the sheet, edits in the builder, duplicates, and deletes after a confirm", async () => {
    const id = characters.add({ name: "Zed", occupation: "Pilot" });
    render(App);
    await fireEvent.click(screen.getByTestId(`open-${id}`));
    await tick();
    expect(nav.screen).toBe("sheet");
    expect(screen.getByTestId("sheet-viewer")).toBeTruthy();
    await fireEvent.click(screen.getByTestId("viewer-close"));
    await tick();
    expect(nav.screen).toBe("dashboard");
    await fireEvent.click(screen.getByTestId(`dup-${id}`));
    await tick();
    expect(characters.list.map((c) => c.name).sort()).toEqual(["Zed", "Zed (copy)"]);
    expect(new Set(characters.list.map((c) => c.id)).size).toBe(2);
    await fireEvent.click(screen.getByTestId(`del-${id}`));
    expect(characters.list.length).toBe(2);
    expect(screen.getByTestId(`confirm-${id}`)).toBeTruthy();
    await fireEvent.click(screen.getByTestId(`del-${id}`));
    await tick();
    expect(characters.list.map((c) => c.name)).toEqual(["Zed (copy)"]);
    await fireEvent.click(screen.getByTestId(`edit-${characters.list[0].id}`));
    await tick();
    expect(nav.screen).toBe("editor");
    expect(screen.getByTestId("editor")).toBeTruthy();
  });

  it("the left nav moves between screens", async () => {
    characters.add({ name: "Zed" });
    render(App);
    for (const [id, test] of [["library", "library"], ["notes", "notes-screen"], ["settings", "settings-screen"], ["studio", "studio-screen"], ["sheet", "sheet-viewer"], ["dashboard", "dashboard"]] as const) {
      await fireEvent.click(screen.getByTestId(`nav-${id}`));
      await tick();
      expect(screen.getByTestId(test)).toBeTruthy();
    }
  });

  it("Save on the last step names the file after the character and closes the builder to the start screen", async () => {
    const id = characters.add(pregenSeed(PREGENS[0]));
    const write = vi.fn(async (_t: string) => {});
    const suggested: string[] = [];
    Object.defineProperty(window, "showSaveFilePicker", { configurable: true, value: async (o: { suggestedName: string }) => { suggested.push(o.suggestedName); return { createWritable: async () => ({ write, close: async () => {} }) }; } });
    render(App);
    characters.selectedId = id;
    wizard.go("review");
    await tick();
    expect(screen.queryByTestId("next")).toBeNull();
    const btn = screen.getByTestId("save-character") as HTMLButtonElement;
    expect(btn.disabled).toBe(false);
    await fireEvent.click(btn);
    await vi.waitFor(() => expect(screen.getByTestId("saved-note")).toBeTruthy());
    // The file is named after the character, and the builder closes to the start screen.
    expect(suggested[0]).toBe(`${PREGENS[0].name}.blackbox-character.json`);
    expect(screen.getByTestId("start")).toBeTruthy();
    expect(screen.queryByTestId("step-panel")).toBeNull();
    expect(write).toHaveBeenCalledTimes(1);
    expect(write.mock.calls[0][0]).toContain(PREGENS[0].name);
    delete (window as unknown as Record<string, unknown>).showSaveFilePicker;
  });

  it("a blank character cannot be saved yet", async () => {
    const id = characters.add({ name: "Zed" });
    render(App);
    characters.selectedId = id;
    wizard.go("review");
    await tick();
    expect((screen.getByTestId("save-character") as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("portrait studio", () => {
  it("keeps the picture covering the frame", () => {
    expect(coverScale(PORTRAIT_W, PORTRAIT_H, 0, 0)).toBeCloseTo(1);
    expect(coverScale(PORTRAIT_H, PORTRAIT_W, 1, 0)).toBeCloseTo(1);
    expect(coverScale(PORTRAIT_W, PORTRAIT_H, 0, 10)).toBeGreaterThan(1);
    expect(studioFilter({ ...STUDIO_DEFAULTS, brightness: 120, grayscale: true })).toContain("brightness(120%)");
  });

  it("opens from the nav, loads nothing until a picture is chosen, and can reset", async () => {
    characters.add({ name: "Zed" });
    render(App);
    await fireEvent.click(screen.getByTestId("nav-studio"));
    await tick();
    expect(screen.getByTestId("studio-apply").hasAttribute("disabled")).toBe(true);
    await fireEvent.input(screen.getByTestId("studio-file"), {});
    expect(screen.getByTestId("studio-reset").hasAttribute("disabled")).toBe(true);
  });

  it("the portrait window offers the studio", async () => {
    characters.add({ name: "Zed" });
    wizard.go("background");
    render(App);
    await tick();
    await fireEvent.click(screen.getByTestId("studio-open"));
    await tick();
    expect(screen.getByTestId("portrait-studio")).toBeTruthy();
  });
});
