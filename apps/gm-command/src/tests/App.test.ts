import { describe, expect, it, beforeEach, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { diceTray } from "@blackbox/dice-tray";
import App from "../App.svelte";
import { defaultSettings, settings } from "../lib/settings.svelte";
import { fullscreen } from "../lib/fullscreen.svelte";
import { nav } from "../lib/nav.svelte";
import { ui } from "../lib/ui.svelte";

beforeEach(async () => {
  settings.update(defaultSettings());
  ui.closeAll();
  nav.go("gm-screen");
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

  it("opens the dice tray with Ctrl+D, and a bare D does nothing", async () => {
    render(App);
    await fireEvent.keyDown(window, { key: "d" });
    expect(screen.queryByTestId("dice-modal")).toBeNull();
    await fireEvent.keyDown(window, { key: "d", ctrlKey: true });
    expect(screen.getByTestId("dice-modal")).toBeTruthy();
    await fireEvent.keyDown(window, { key: "d", ctrlKey: true });
    expect(screen.queryByTestId("dice-modal")).toBeNull();
  });

  it("typing letters in the notes editor never triggers a shortcut", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("open-notes"));
    const editor = screen.getByTestId("notes-editor");
    for (const key of ["d", "k", "m", "f"]) await fireEvent.keyDown(editor, { key });
    expect(screen.queryByTestId("dice-modal")).toBeNull();
    expect(screen.queryByTestId("search-modal")).toBeNull();
  });

  it("respects the shortcuts setting", async () => {
    settings.update({ shortcuts: false });
    render(App);
    await fireEvent.keyDown(window, { key: "d", ctrlKey: true });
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
    await fireEvent.keyDown(window, { key: "f", ctrlKey: true, shiftKey: true });
    expect(fullscreen.active).toBe(true);
    await fireEvent.click(button);
    expect(fullscreen.active).toBe(false);
  });

  it("hides and reorders columns from Settings", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("open-settings"));
    await fireEvent.click(screen.getByTestId("settings-tab-gm-screen"));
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

describe("toolbar", () => {
  it("has labelled Reference and Check buttons that show and hide those panels", async () => {
    render(App);
    const reference = screen.getByRole("button", { name: /Reference/ });
    expect(reference.textContent).toContain("Reference");
    expect(screen.getByRole("navigation", { name: "Reference index" })).toBeTruthy();
    await fireEvent.click(reference);
    expect(screen.queryByRole("navigation", { name: "Reference index" })).toBeNull();
    await fireEvent.click(screen.getByTestId("toggle-side"));
    expect(screen.queryByLabelText("Check calculator")).toBeNull();
  });

  it("shows the shortcut for search, notes and dice on their buttons and lists them in Settings", async () => {
    render(App);
    expect(screen.getByTestId("open-search").textContent).toContain("Ctrl+K");
    expect(screen.getByTestId("open-notes").textContent).toContain("Ctrl+M");
    expect(screen.getByTestId("open-dice").textContent).toContain("Ctrl+D");
    await fireEvent.click(screen.getByTestId("open-settings"));
    await fireEvent.click(screen.getByTestId("settings-tab-keyboard"));
    const list = screen.getByTestId("shortcut-list");
    for (const keys of ["Ctrl+K", "Ctrl+D", "Ctrl+M", "Ctrl+Shift+F", "Ctrl+[", "Ctrl+]"]) expect(list.textContent).toContain(keys);
  });

  it("has no footer line about the rules repository and shows the status bar instead", () => {
    render(App);
    expect(document.body.textContent).not.toContain("Reference tables from");
    expect(screen.getByTestId("status-bar")).toBeTruthy();
  });

  it("hides the status bar in fullscreen", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("toggle-fullscreen"));
    expect(screen.queryByTestId("status-bar")).toBeNull();
  });
});

describe("settings dialog", () => {
  it("is split into tabs", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("open-settings"));
    const tabs = screen.getAllByRole("tab").map((t) => t.textContent!.trim());
    expect(tabs).toEqual(["Appearance", "GM Screen", "Keyboard", "Notifications", "Backup", "About"]);
    expect(screen.getByTestId("accent-frost")).toBeTruthy();
    expect(screen.queryByTestId("shortcut-list")).toBeNull();
  });

  it("reports unavailable persistent backup storage instead of claiming success", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("open-settings"));
    await fireEvent.click(screen.getByTestId("settings-tab-backup"));
    expect(screen.getByTestId("backup-empty")).toBeTruthy();
    await fireEvent.click(screen.getByTestId("backup-now"));
    expect((await screen.findByTestId("backup-note")).textContent).toMatch(/Backup storage unavailable|Full backup storage is unavailable/);
    expect((await screen.findAllByTestId("toast")).some(t => t.getAttribute("data-kind") === "error")).toBe(true);
    expect(screen.queryByTestId("backup-restore")).toBeNull();
  });

  it("highlight stays 3 seconds by default and can be set to 5, 8 or 10", async () => {
    render(App);
    expect(settings.value.highlightSeconds).toBe(3);
    await fireEvent.click(screen.getByTestId("open-settings"));
    await fireEvent.click(screen.getByTestId("settings-tab-gm-screen"));
    for (const seconds of [5, 8, 10, 3]) {
      await fireEvent.click(screen.getByTestId(`highlight-${seconds}`));
      expect(settings.value.highlightSeconds).toBe(seconds);
    }
    await fireEvent.click(screen.getByTestId("highlight-8"));
    settings.reload();
    expect(settings.value.highlightSeconds).toBe(8);
  });

  it("the jump highlight lasts as long as the setting says", async () => {
    vi.useFakeTimers();
    try {
      settings.update({ highlightSeconds: 5 });
      render(App);
      const nav = screen.getByRole("navigation", { name: "Reference index" });
      await fireEvent.click(within(nav).getByRole("button", { name: "Recovery" }));
      const target = document.getElementById("ref-injury-recovery")!;
      expect(target.classList.contains("ref--landed")).toBe(true);
      await vi.advanceTimersByTimeAsync(4900);
      expect(target.classList.contains("ref--landed")).toBe(true);
      await vi.advanceTimersByTimeAsync(200);
      expect(target.classList.contains("ref--landed")).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("search", () => {
  it("opens with Ctrl+K, finds a table, and Enter jumps to it with the highlight", async () => {
    render(App);
    await fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    const input = screen.getByTestId("search-input");
    await fireEvent.input(input, { target: { value: "partial cover" } });
    const results = screen.getAllByTestId("search-result");
    expect(results[0].textContent).toContain("Cover and attack modifiers");
    await fireEvent.keyDown(input, { key: "Enter" });
    expect(screen.queryByTestId("search-modal")).toBeNull();
    await new Promise((r) => setTimeout(r, 0));
    expect(document.getElementById("ref-combat-cover")!.classList.contains("ref--landed")).toBe(true);
  });

  it("finds procedure steps and says so when nothing matches", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("open-search"));
    const input = screen.getByTestId("search-input");
    await fireEvent.input(input, { target: { value: "deterioration box" } });
    expect(screen.getAllByTestId("search-result").some((r) => r.textContent!.includes("fallen teammate"))).toBe(true);
    await fireEvent.input(input, { target: { value: "zzzz-no-such-rule" } });
    expect(screen.getByTestId("search-empty")).toBeTruthy();
  });
});

describe("notes modal", () => {
  it("opens with Ctrl+M, keeps the notes, and resizes the text", async () => {
    render(App);
    await fireEvent.keyDown(window, { key: "m", ctrlKey: true });
    const editor = screen.getByTestId("notes-editor");
    editor.innerHTML = "<p>The <b>vault</b> door is trapped</p>";
    await fireEvent.input(editor);
    await fireEvent.change(screen.getByTestId("notes-size"), { target: { value: "20" } });
    expect(editor.style.fontSize).toBe("20px");
    await fireEvent.keyDown(editor, { key: "Escape" });
    expect(screen.queryByTestId("notes-modal")).toBeNull();
    await fireEvent.click(screen.getByTestId("open-notes"));
    expect(screen.getByTestId("notes-editor").innerHTML).toContain("<b>vault</b>");
    expect(screen.getByTestId("notes-editor").style.fontSize).toBe("20px");
  });

  it("does not rewrite the editor while you type (the cursor would jump to the start)", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("open-notes"));
    const editor = screen.getByTestId("notes-editor");
    editor.innerHTML = "<p>typing</p>";
    const paragraph = editor.firstChild;
    await fireEvent.input(editor);
    await fireEvent.input(editor);
    expect(editor.firstChild).toBe(paragraph);
  });

  it("has the usual formatting buttons", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("open-notes"));
    for (const id of ["fmt-bold", "fmt-italic", "fmt-underline", "fmt-strikeThrough", "fmt-heading", "fmt-ul", "fmt-ol"]) {
      expect(screen.getByTestId(id)).toBeTruthy();
    }
  });

  it("saves the notes to a file", async () => {
    const created: Blob[] = [];
    const urlApi = URL as unknown as { createObjectURL: (b: Blob) => string; revokeObjectURL: (u: string) => void };
    urlApi.createObjectURL = (blob: Blob) => (created.push(blob), "blob:test");
    urlApi.revokeObjectURL = () => {};
    const clicks: string[] = [];
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
      clicks.push(this.download);
    };
    try {
      render(App);
      await fireEvent.click(screen.getByTestId("open-notes"));
      const editor = screen.getByTestId("notes-editor");
      editor.innerHTML = "<p>Follow the <i>radio</i> signal</p>";
      await fireEvent.input(editor);
      await fireEvent.click(screen.getByTestId("notes-save"));
      expect(clicks).toHaveLength(1);
      expect(clicks[0]).toMatch(/^gm-session-notes-\d{4}-\d{2}-\d{2}\.html$/);
      expect(await created[0].text()).toContain("<i>radio</i>");
      expect(screen.getByTestId("notes-status").textContent).toContain(clicks[0]);
    } finally {
      HTMLAnchorElement.prototype.click = click;
    }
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
