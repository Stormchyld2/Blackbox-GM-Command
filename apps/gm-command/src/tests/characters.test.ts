import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/svelte";
import App from "../App.svelte";
import { characters, normalizeCharacter } from "../lib/characters.svelte";
import { nav } from "../lib/nav.svelte";
import { ui } from "../lib/ui.svelte";

beforeEach(() => {
  characters.list = [];
  characters.selectedId = "";
  ui.closeAll();
  nav.go("campaign");
});

const set = async (testid: string, value: string) => fireEvent.input(screen.getByTestId(testid), { target: { value } });

describe("character sheet", () => {
  it("opens from the left nav and starts every attribute at 30", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("nav-characters"));
    await fireEvent.click(screen.getByTestId("character-add"));
    expect(screen.getByTestId("attr-STR")).toHaveProperty("value", "30");
    expect(screen.getByTestId("attr-total").textContent).toContain("210 / 350");
    expect(screen.getByTestId("findings").textContent).toContain("140 left to spend");
  });

  it("fixture A: derived stats and a legal allocation", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("nav-characters"));
    await fireEvent.click(screen.getByTestId("character-add"));
    for (const [k, v] of Object.entries({ STR: 20, CON: 25, DEX: 50, INT: 80, PER: 70, WIL: 60, PRE: 45 })) await set(`attr-${k}`, String(v));
    expect(screen.getByTestId("attr-total").textContent).toContain("350 / 350");
    expect(screen.getByTestId("derived-health").textContent).toBe("4");
    expect(screen.getByTestId("derived-initiative").textContent).toBe("60");
    expect(screen.getByTestId("derived-carryKg").textContent).toContain("10");
    expect(screen.getByTestId("skill-Medicine").textContent).toBe("40");
    expect(screen.getByTestId("findings").textContent).not.toContain("exactly 350");
  });

  it("flags an overspent skill and saves to this device", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("nav-characters"));
    await fireEvent.click(screen.getByTestId("character-add"));
    await fireEvent.input(screen.getByLabelText("Athletics personal"), { target: { value: "25" } });
    expect(screen.getByTestId("findings").textContent).toContain("per-skill maximum");
    expect(localStorage.getItem("blackbox-gm-command:characters")).toContain("Athletics");
  });

  it("ignores junk when loading saved characters", () => {
    const c = normalizeCharacter({ name: 5, attributes: { STR: "x", CON: 41.6 }, skills: { Nope: { personal: 9 } } });
    expect(c.attributes.STR).toBe(30);
    expect(c.attributes.CON).toBe(42);
    expect(c.skills).toEqual({});
  });
});
