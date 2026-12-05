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
