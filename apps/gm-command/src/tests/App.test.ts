import { describe, expect, it, beforeEach } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { diceTray } from "@blackbox/dice-tray";
import App from "../App.svelte";
import { defaultSettings, settings } from "../lib/settings.svelte";
import { fullscreen } from "../lib/fullscreen.svelte";

beforeEach(async () => {
  settings.update(defaultSettings());
  diceTray.close();
  await fullscreen.exit();
  // No 3D in jsdom: the tray rolls instantly.
  diceTray.updateSettings({ animate: false });
});

const panels = () => screen.getAllByTestId(/^panel-(checks|combat|injury|stress)$/).map((el) => el.dataset.testid);

describe("GM Screen", () => {
  it("shows the four verified reference columns", () => {
    render(App);
    expect(panels()).toEqual(["panel-checks", "panel-combat", "panel-injury", "panel-stress"]);
    const checks = screen.getByTestId("panel-checks");
    expect(within(checks).getByText("Very easy")).toBeTruthy();
    expect(within(checks).getAllByText("+30").length).toBeGreaterThan(0);
    const combat = screen.getByTestId("panel-combat");
    expect(within(combat).getByText("16–20")).toBeTruthy();
    expect(within(combat).getByText("HP loss = max(0, D20 base + profile + degree − armor).")).toBeTruthy();
  });

  it("opens the dice tray as a modal from the toolbar and closes it again", async () => {
    render(App);
    expect(screen.queryByTestId("dice-modal")).toBeNull();
    await fireEvent.click(screen.getByTestId("open-dice"));
    expect(screen.getByTestId("dice-modal")).toBeTruthy();
    expect(screen.getByTestId("dice-tray").dataset.mode).toBe("expanded");
    await fireEvent.click(screen.getByTestId("dice-close"));
    expect(screen.queryByTestId("dice-modal")).toBeNull();
  });

  it("prints the muted main logo into the tray mat", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("open-dice"));
    const logo = document.querySelector(".dice-tray__mat-logo") as HTMLImageElement;
    expect(logo.getAttribute("src")).toContain("blackbox-protocol-logo-muted");
    expect(logo.getAttribute("alt")).toBe("");
  });

  it("rolls a D100 in the tray modal", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("open-dice"));
    await fireEvent.click(screen.getByTestId("dice-quick-d100"));
    await new Promise((r) => setTimeout(r, 0));
    const latest = diceTray.history.latest!;
    expect(latest.dice).toHaveLength(1);
    expect(latest.dice[0].type).toBe("d100");
    expect(latest.total).toBeGreaterThanOrEqual(1);
    expect(latest.total).toBeLessThanOrEqual(100);
  });

  it("opens the dice tray with D, but not while typing notes", async () => {
    render(App);
    await fireEvent.click(screen.getByRole("tab", { name: "Notes" }));
    const notes = screen.getByTestId("session-notes");
    await fireEvent.keyDown(notes, { key: "d" });
    expect(screen.queryByTestId("dice-modal")).toBeNull();
    await fireEvent.keyDown(window, { key: "d" });
    expect(screen.getByTestId("dice-modal")).toBeTruthy();
  });

  it("respects the shortcuts setting", async () => {
    settings.update({ shortcuts: false });
    render(App);
    await fireEvent.keyDown(window, { key: "d" });
    expect(screen.queryByTestId("dice-modal")).toBeNull();
  });

  it("goes fullscreen and back with the toolbar, F and Escape", async () => {
    render(App);
    const button = screen.getByTestId("toggle-fullscreen");
    await fireEvent.click(button);
    expect(fullscreen.active).toBe(true);
    expect(screen.getByTestId("gm-screen").classList.contains("gm--fullscreen")).toBe(true);
    expect(button.textContent).toContain("Exit fullscreen");
    await fireEvent.keyDown(window, { key: "Escape" });
    expect(fullscreen.active).toBe(false);
    await fireEvent.keyDown(window, { key: "f" });
    expect(fullscreen.active).toBe(true);
    await fireEvent.click(button);
    expect(fullscreen.active).toBe(false);
  });

  it("hides and reorders columns from Settings", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("open-settings"));
    await fireEvent.click(screen.getByTestId("panel-visible-injury"));
    expect(panels()).toEqual(["panel-checks", "panel-combat", "panel-stress"]);
    await fireEvent.click(screen.getByTestId("panel-left-stress"));
    await fireEvent.click(screen.getByTestId("panel-visible-injury"));
    expect(panels()).toEqual(["panel-checks", "panel-combat", "panel-stress", "panel-injury"]);
  });

  it("changes the accent from Settings", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("open-settings"));
    await fireEvent.click(screen.getByTestId("accent-frost"));
    expect(document.documentElement.dataset.accent).toBe("frost");
  });
});

describe("reference index", () => {
  it("marks where a jump lands and which index entry is current", async () => {
    render(App);
    const nav = screen.getByRole("navigation", { name: "Reference index" });
    const entry = within(nav).getByRole("button", { name: "Stress recovery" });
    await fireEvent.click(entry);
    const target = document.getElementById("ref-stress-stress-recovery")!;
    expect(target.classList.contains("ref--landed")).toBe(true);
    expect(entry.getAttribute("aria-current")).toBe("location");
    await fireEvent.click(within(nav).getByRole("button", { name: "Difficulty ladder" }));
    expect(target.classList.contains("ref--landed")).toBe(false);
    expect(document.getElementById("ref-checks-difficulty")!.classList.contains("ref--landed")).toBe(true);
  });
});

describe("check calculator", () => {
  it("works the GM-01 example: skill 60, severe → target 30, roll 26 is a standard success", async () => {
    render(App);
    await fireEvent.input(screen.getByTestId("calc-base"), { target: { value: "60" } });
    await fireEvent.change(screen.getByTestId("calc-difficulty"), { target: { value: "severe" } });
    expect(screen.getByTestId("calc-target").textContent).toBe("30");
    await fireEvent.input(screen.getByTestId("calc-roll"), { target: { value: "26" } });
    expect(screen.getByTestId("calc-outcome").textContent).toContain("Standard success");
  });

  it("caps helpers at two and clamps the target to 99", async () => {
    render(App);
    await fireEvent.input(screen.getByTestId("calc-base"), { target: { value: "95" } });
    await fireEvent.change(screen.getByTestId("calc-difficulty"), { target: { value: "very-easy" } });
    await fireEvent.change(screen.getByTestId("calc-helpers"), { target: { value: "2" } });
    expect(screen.getByTestId("calc-target").textContent).toBe("99");
  });
});
