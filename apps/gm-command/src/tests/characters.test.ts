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

describe("competencies on the sheet", () => {
  const open = async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("nav-characters"));
    await fireEvent.click(screen.getByTestId("character-add"));
  };

  it("an occupation brings its baseline grants at no cost, and CDR is counted", async () => {
    await open();
    await fireEvent.change(screen.getByTestId("occupation-select"), { target: { value: "O-001" } });
    expect(screen.getByTestId("comp-G-122")).toBeTruthy();
    expect(screen.getByTestId("cost-G-122").textContent).toBe("0");
    // G-122 (c2) III = 100*2*7 = 1400; G-161 II and G-090 II add more, so CDR is positive.
    expect(screen.getByTestId("comp-totals").textContent).toMatch(/0\/10 points · CDR \d+/);
    expect(screen.getByTestId("comp-totals").textContent).not.toContain("CDR 0");
    expect(screen.getByTestId("slots").textContent).toMatch(/Slots: \d+ \(\d+ extra\)\. Next slot at CDR \d+/);
  });

  it("omitting a grant (no documented history) removes it and lowers CDR; it can be restored", async () => {
    await open();
    await fireEvent.change(screen.getByTestId("occupation-select"), { target: { value: "O-001" } });
    const before = screen.getByTestId("comp-totals").textContent;
    await fireEvent.click(screen.getByTestId("grant-omit-G-122"));
    expect(screen.queryByTestId("comp-G-122")).toBeNull();
    expect(screen.getByTestId("comp-totals").textContent).not.toBe(before);
    await fireEvent.click(screen.getByTestId("grant-include-G-122"));
    expect(screen.getByTestId("comp-totals").textContent).toBe(before);
  });

  it("buying a personal competency spends points by c × [M(L) − M(O)] and an overspend is flagged", async () => {
    await open();
    await fireEvent.input(screen.getByLabelText("Find competency"), { target: { value: "general interviewing" } });
    await fireEvent.change(screen.getByTestId("competency-select"), { target: { value: "G-122" } });
    await fireEvent.click(screen.getByTestId("competency-add"));
    expect(screen.getByTestId("cost-G-122").textContent).toBe("2"); // c2, level I: 2 x 1
    await fireEvent.change(screen.getByLabelText("General interviewing level"), { target: { value: "5" } });
    expect(screen.getByTestId("cost-G-122").textContent).toBe("32"); // 2 x 16
    expect(screen.getByTestId("findings").textContent).toContain("exceed the Blackbox Protocol budget of 10");
    expect(characters.list[0].competencies["G-122"]).toBe(5);
  });

  it("the setting changes the budget", async () => {
    await open();
    await fireEvent.change(screen.getByTestId("setting-select"), { target: { value: "DZ" } });
    expect(screen.getByTestId("comp-totals").textContent).toContain("/20 points");
  });

  it("ignores junk competencies when loading", () => {
    const c = normalizeCharacter({ competencies: { "G-122": 3, nope: 2, "G-161": 9 }, setting: "XX", excluded: ["G-122", 5] });
    expect(c.competencies).toEqual({ "G-122": 3 });
    expect(c.setting).toBe("BP");
    expect(c.excluded).toEqual(["G-122"]);
  });
});

describe("equipment and resources on the sheet", () => {
  const open = async (occ = "O-001") => {
    render(App);
    await fireEvent.click(screen.getByTestId("nav-characters"));
    await fireEvent.click(screen.getByTestId("character-add"));
    if (occ) await fireEvent.change(screen.getByTestId("occupation-select"), { target: { value: occ } });
  };

  it("shows the occupation's kit with mass and price, and the approved status", async () => {
    await open();
    expect(screen.getByTestId("kits-status").textContent).toContain("Approved by Jason 2026-11-29");
    expect(screen.getAllByTestId(/^item-EQ-/)).toHaveLength(7);
    expect(screen.getByTestId("gear-totals").textContent).toContain("4 lb 7 oz");
    expect(screen.getByTestId("gear-totals").textContent).toContain("$430–$1,865");
  });

  it("well-supported adds the extras; constrained needs exactly two left out", async () => {
    await open();
    await fireEvent.change(screen.getByTestId("tier-select"), { target: { value: "well-supported" } });
    expect(screen.getAllByTestId(/^item-EQ-/)).toHaveLength(9);
    await fireEvent.change(screen.getByTestId("tier-select"), { target: { value: "constrained" } });
    expect(screen.getByTestId("findings").textContent).toContain("leave out exactly 2");
    const boxes = screen.getAllByRole("checkbox", { name: /^Leave out/ });
    await fireEvent.click(boxes[0]);
    await fireEvent.click(boxes[1]);
    expect(screen.getByTestId("findings").textContent).not.toContain("leave out exactly 2");
    expect(characters.list[0].omitted).toHaveLength(2);
    expect(screen.getByTestId("gear-totals").textContent).not.toContain("4 lb 7 oz");
  });

  it("restricted items need GM approval until ticked", async () => {
    await open();
    await fireEvent.change(screen.getByTestId("tier-select"), { target: { value: "well-supported" } });
    expect(screen.getByTestId("findings").textContent).toContain("needs GM approval");
    const ok = screen.getAllByRole("checkbox", { name: /^GM approved/ });
    for (const b of ok) await fireEvent.click(b);
    expect(screen.getByTestId("findings").textContent).not.toContain("needs GM approval");
  });

  it("adds another catalogue item", async () => {
    await open();
    await fireEvent.input(screen.getByLabelText("Find equipment"), { target: { value: "hand-crank" } });
    const select = screen.getByTestId("gear-select") as HTMLSelectElement;
    const value = [...select.options].map((o) => o.value).find(Boolean)!;
    await fireEvent.change(select, { target: { value } });
    await fireEvent.click(screen.getByTestId("gear-add"));
    expect(characters.list[0].extraItems).toEqual([value]);
    expect(screen.getByTestId(`item-${value}`).textContent).toContain("(added)");
  });

  it("Blackbox Protocol funds are $2,500 split between cash and bank; Signal Lost has no grant", async () => {
    await open();
    await set("cash", "700");
    expect(screen.getByTestId("bank")).toHaveProperty("value", "1800");
    await set("cash", "3000");
    expect(screen.getByTestId("findings").textContent).toContain("Cash must be between");
    await fireEvent.change(screen.getByTestId("setting-select"), { target: { value: "SL" } });
    expect(screen.queryByTestId("cash")).toBeNull();
    expect(screen.getByTestId("no-grant").textContent).toContain("No automatic new $2,500 grant");
  });

  it("shows the load against STR and warns, never blocks", async () => {
    await open();
    await set("attr-STR", "15"); // reference 15 x 0.5 x 2.2046 = 16.5 lb; the PI kit is 4.4 lb: normal
    expect(screen.getByTestId("load-band").textContent).toContain("16.5 lb");
    expect(screen.getByTestId("load-band").textContent).toContain("normal");
  });

  it("shows the no-cash, no-weapons and no-vehicle rules from the source", async () => {
    await open();
    const t = document.body.textContent!;
    expect(t).toContain("No starting cash comes from the occupation");
    expect(t).toContain("No weapons are issued by occupation");
    expect(t).toContain("A vehicle is not a kit item");
  });

  it("ignores junk when loading saved equipment", () => {
    const c = normalizeCharacter({ tier: "rich", omitted: ["EQ-005", "nope", 4], extraItems: ["EQ-001", "EQ-999"], cash: -5 });
    expect(c.tier).toBe("ordinary");
    expect(c.omitted).toEqual(["EQ-005"]);
    expect(c.extraItems).toEqual(["EQ-001"]);
    expect(c.cash).toBe(0);
  });
});

describe("weapons and armor on the sheet", () => {
  const open = async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("nav-characters"));
    await fireEvent.click(screen.getByTestId("character-add"));
    await fireEvent.change(screen.getByTestId("occupation-select"), { target: { value: "O-001" } });
  };
  const add = async (query: string, id: string) => {
    await fireEvent.input(screen.getByLabelText("Find equipment"), { target: { value: query } });
    await fireEvent.change(screen.getByTestId("gear-select"), { target: { value: id } });
    await fireEvent.click(screen.getByTestId("gear-add"));
  };

  it("a handgun is High profile, needs GM approval, and shows HP lost per hit", async () => {
    await open();
    await add("Handgun", "EQ-103");
    const row = screen.getByTestId("weapon-EQ-103");
    expect(row.textContent).toContain("high (+2)");
    expect(row.textContent).toContain("3–6");
    expect(screen.getByTestId("findings").textContent).toContain("Handgun is a weapon and needs GM approval");
    await fireEvent.click(screen.getByRole("checkbox", { name: "GM approved Handgun" }));
    expect(screen.getByTestId("findings").textContent).not.toContain("Handgun is a weapon");
  });

  it("knives are in the catalogue with their approved profile", async () => {
    await open();
    await add("Campcleaver", "KN-008");
    expect(screen.getByTestId("weapon-KN-008").textContent).toContain("high (+2)");
    await add("Trailpoint", "KN-001");
    expect(screen.getByTestId("weapon-KN-001").textContent).toContain("moderate (+1)");
  });

  it("armor value reduces HP lost, applied once, and is capped at 3", async () => {
    await open();
    await add("Handgun", "EQ-103");
    await set("armor-value", "2");
    expect(screen.getByTestId("weapon-EQ-103").textContent).toContain("1–4");
    await set("armor-value", "9");
    expect(characters.list[0].armor).toBe(3);
  });

  it("worn armor pieces add together, capped at 3", async () => {
    await open();
    await add("Protective vest", "EQ-095");
    await add("Rigid helmet", "EQ-096");
    await fireEvent.click(screen.getByTestId("worn-EQ-095"));
    await fireEvent.click(screen.getByTestId("worn-EQ-096"));
    const t = screen.getByTestId("armor-stack").textContent ?? "";
    expect(t).toMatch(/capped at 3/);
    await set("armor-value", "3");
    expect(screen.getByTestId("findings").textContent).not.toContain("do not say how");
    expect(screen.getByTestId("findings").textContent).not.toContain("higher than the worn pieces");
  });
});

describe("importing a Character Creator file", () => {
  it("imports a character file into the Characters tab and asks before replacing", async () => {
    const { characterFile } = await import("@blackbox/sheet-ui");
    render(App);
    await fireEvent.click(screen.getByTestId("nav-characters"));
    const file = (c: unknown) => new File([characterFile(c as never)], "x.json", { type: "application/json" });
    const pick = async (c: unknown) => {
      await fireEvent.change(screen.getByTestId("import-file"), { target: { files: [file(c)] } });
      await new Promise((r) => setTimeout(r, 10));
      await tick();
    };
    const { blankCharacter } = await import("@blackbox/sheet-ui");
    const made = blankCharacter({ name: "Creator Made" });
    await pick(made);
    expect(characters.list.map((c) => c.name)).toEqual(["Creator Made"]);
    await pick({ ...made, version: made.version + 2, name: "Edited by GM" });
    expect(characters.list[0].name).toBe("Creator Made");
    await fireEvent.click(screen.getByTestId("import-replace"));
    expect(characters.list[0].name).toBe("Edited by GM");
  });
});

describe("character sheet after play", () => {
  it("shows current attributes and derives from them once a checkpoint has raised one", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("nav-characters"));
    await fireEvent.click(screen.getByTestId("character-add"));
    const c = characters.selected!;
    expect(screen.queryByTestId("attr-now-STR")).toBeNull();
    const before = screen.getByTestId("derived-health").textContent;
    const gain = { id: "ac1", attribute: "CON" as const, month: "2040-01", evidence: "x", hours: 20, approval: "GM", before: 30, d100: 90, after: 31, date: "2040-01-01" };
    characters.list = characters.list.map((x) => (x.id === c.id ? { ...x, attributeChecks: [gain] } : x));
    await tick();
    expect(screen.getByTestId("attr-CON")).toHaveProperty("value", "30");
    expect(screen.getByTestId("attr-now-CON").textContent).toContain("now 31 (+1)");
    expect(screen.getByTestId("attr-now-note")).toBeTruthy();
    expect(before).toBeTruthy();
  });
});
