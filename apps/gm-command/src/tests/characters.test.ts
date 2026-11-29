import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import App from "../App.svelte";
import { campaign } from "../lib/campaign.svelte";
import { characters, normalizeCharacter } from "../lib/characters.svelte";
import { nav } from "../lib/nav.svelte";
import { ui } from "../lib/ui.svelte";

beforeEach(() => {
  characters.list = [];
  campaign.replace(null);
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

describe("occupation, current state and party link", () => {
  const open = async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("nav-characters"));
    await fireEvent.click(screen.getByTestId("character-add"));
  };

  it("picking an occupation fills its primary allocation as occupational points", async () => {
    await open();
    await fireEvent.change(screen.getByTestId("occupation-select"), { target: { value: "O-001" } });
    expect((screen.getByTestId("char-occupation") as HTMLInputElement).value).toBe("Private Investigator");
    expect((screen.getByLabelText("Persuasion occupational") as HTMLInputElement).value).toBe("30");
    expect((screen.getByLabelText("Forensics occupational") as HTMLInputElement).value).toBe("10");
    expect(screen.getByTestId("occupation-note").textContent).toContain("= 100 of 100");
  });

  it("a Signal Lost occupation leaves 20 occupational points for secondary backgrounds", async () => {
    await open();
    await fireEvent.change(screen.getByTestId("occupation-select"), { target: { value: "O-008" } });
    expect(screen.getByTestId("occupation-note").textContent).toContain("20 occupational points remain");
  });

  it("current Health is clamped when the maximum drops, never restored", async () => {
    await open();
    for (const [k, v] of Object.entries({ STR: 20, CON: 25, DEX: 50, INT: 80, PER: 70, WIL: 60, PRE: 45 })) await set(`attr-${k}`, String(v));
    expect(screen.getByTestId("cur-health")).toHaveProperty("value", "4");
    await set("cur-health", "3");
    await set("attr-STR", "10"); // max health floor((10+25)/10) = 3
    expect(screen.getByTestId("cur-health")).toHaveProperty("value", "3");
    await set("attr-STR", "60");
    expect(screen.getByTestId("cur-health")).toHaveProperty("value", "3"); // not restored to the new maximum
  });

  it("stress shows its band from resilience (GM-04)", async () => {
    await open();
    await set("cur-stress", "0");
    expect(screen.getByTestId("stress-band").textContent).toBe("Composed");
    await set("cur-stress", "100");
    expect(screen.getByTestId("stress-band").textContent).toBe("Overwhelmed");
  });

  it("adds the sheet to the Party and the encounter tracker uses its DEX and PER", async () => {
    await open();
    await set("char-name", "Ana");
    await set("attr-DEX", "50");
    await set("attr-PER", "70");
    await fireEvent.click(screen.getByTestId("to-party"));
    const ana = campaign.value.pcs.find((p) => p.name === "Ana")!;
    expect(ana.maxHp).toBeGreaterThan(0);
    expect(characters.list[0].partyId).toBe(ana.id);
    await fireEvent.click(screen.getByTestId("to-party")); // updates, does not duplicate
    expect(campaign.value.pcs.filter((p) => p.name === "Ana")).toHaveLength(1);
  });

  it("Add party in the encounter tracker brings the linked sheet's DEX, PER and Initiative", async () => {
    await open();
    await set("char-name", "Ana");
    await set("attr-DEX", "50");
    await set("attr-PER", "70");
    await fireEvent.click(screen.getByTestId("to-party"));
    nav.go("gm-screen");
    await tick();
    await fireEvent.keyDown(window, { key: "B", ctrlKey: true, shiftKey: true });
    await fireEvent.click(screen.getByTestId("add-encounter"));
    await fireEvent.click(screen.getByTestId("add-party"));
    const c = campaign.value.encounters[0].combatants[0];
    expect([c.name, c.dex, c.per, c.initiative]).toEqual(["Ana", 50, 70, 60]);
  });
});
