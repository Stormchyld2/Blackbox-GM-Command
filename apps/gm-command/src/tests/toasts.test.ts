import { render, screen, fireEvent } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Toasts from "../components/Toasts.svelte";
import { toasts, MAX_TOASTS } from "../lib/toasts.svelte";

describe("toasts", () => {
  beforeEach(() => { vi.useFakeTimers(); toasts.clear(); });
  afterEach(() => { vi.useRealTimers(); toasts.clear(); });

  it("shows title and subtitle, and dismisses with the X", async () => {
    render(Toasts);
    toasts.success("Backup complete", "Saved on this device.");
    expect(await screen.findByText("Backup complete")).toBeTruthy();
    expect(screen.getByText("Saved on this device.")).toBeTruthy();
    await fireEvent.click(screen.getByLabelText("Dismiss notification"));
    expect(screen.queryAllByTestId("toast")).toHaveLength(0);
  });

  it("auto-dismisses and keeps errors longer", async () => {
    render(Toasts);
    toasts.info("Info");
    toasts.error("Failed", "Nope");
    await vi.advanceTimersByTimeAsync(5100);
    expect(screen.queryByText("Info")).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain("Failed");
    await vi.advanceTimersByTimeAsync(4500);
    expect(screen.queryByText("Failed")).toBeNull();
  });

  it("stacks up to the maximum, newest last", async () => {
    render(Toasts);
    for (let i = 0; i < MAX_TOASTS + 2; i++) toasts.info(`T${i}`);
    expect(await screen.findAllByTestId("toast")).toHaveLength(MAX_TOASTS);
    expect(screen.queryByText("T0")).toBeNull();
  });
});

import { settings, normalizeNotify, defaultNotify } from "../lib/settings.svelte";
import { campaign } from "../lib/campaign.svelte";
import Notifier from "../components/Notifier.svelte";
import { tick } from "svelte";

describe("toast options and settings", () => {
  beforeEach(() => { vi.useFakeTimers(); toasts.clear(); settings.update({ notify: defaultNotify() }); toasts.combatActive = false; });
  afterEach(() => { vi.useRealTimers(); toasts.clear(); settings.update({ notify: defaultNotify() }); toasts.combatActive = false; });

  it("runs an action button once and dismisses", async () => {
    render(Toasts);
    const run = vi.fn();
    toasts.info("Removed", "", { action: { label: "Undo", run } });
    await fireEvent.click(await screen.findByTestId("toast-action"));
    expect(run).toHaveBeenCalledTimes(1);
    expect(screen.queryAllByTestId("toast")).toHaveLength(0);
  });

  it("jumps when the body of a clickable toast is clicked", async () => {
    render(Toasts);
    const go = vi.fn();
    toasts.info("New message", "Hi", { onClick: go });
    await fireEvent.click(await screen.findByTestId("toast-open"));
    expect(go).toHaveBeenCalled();
  });

  it("replaces a toast with the same key", () => {
    toasts.info("A", "", { key: "k" });
    toasts.info("B", "", { key: "k" });
    expect(toasts.list.map((t) => t.title)).toEqual(["B"]);
  });

  it("can be switched off but errors still show", () => {
    settings.update({ notify: { ...defaultNotify(), enabled: false } });
    expect(toasts.info("x")).toBe(0);
    expect(toasts.error("bad")).toBeGreaterThan(0);
  });

  it("mutes routine toasts after combat activity but not essential or errors", () => {
    toasts.combatActive = true;
    expect(toasts.info("routine")).toBe(0);
    expect(toasts.info("Round 2 begins", "", { essential: true })).toBeGreaterThan(0);
    expect(toasts.error("bad")).toBeGreaterThan(0);
    settings.update({ notify: { ...defaultNotify(), muteInCombat: false } });
    expect(toasts.info("routine")).toBeGreaterThan(0);
  });

  it("normalizes saved notification settings", () => {
    expect(normalizeNotify({ corner: "nowhere", timerMarks: [60, 7, 60, 30], backupDays: 5 })).toMatchObject({ corner: "top-right", timerMarks: [30, 60], backupDays: 7 });
  });

  it("raises a toast with Undo when a removal can be undone, and clears it afterwards", async () => {
    render(Notifier);
    render(Toasts);
    const id = campaign.add("npcs", { name: "Zed" });
    await tick();
    campaign.remove("npcs", id);
    await tick();
    expect(await screen.findByTestId("toast-action")).toBeTruthy();
    await fireEvent.click(screen.getByTestId("toast-action"));
    await tick();
    expect(campaign.value.npcs.some((n) => n.id === id)).toBe(true);
  });
});

describe("session timer alerts", () => {
  beforeEach(() => { vi.useFakeTimers(); toasts.clear(); localStorage.clear(); });
  afterEach(() => { vi.useRealTimers(); toasts.clear(); localStorage.clear(); });
  it("alerts when the timer passes a mark, not for marks already passed at start", async () => {
    localStorage.setItem("blackbox-gm-command:session-timer", JSON.stringify({ elapsed: 59 * 60000, startedAt: Date.now() }));
    render(Notifier);
    await vi.advanceTimersByTimeAsync(2 * 60000);
    expect(toasts.list.some((t) => t.title === "Session is at 1 hour")).toBe(true);
    toasts.clear();
    await vi.advanceTimersByTimeAsync(10000);
    expect(toasts.list).toHaveLength(0);
  });
});
