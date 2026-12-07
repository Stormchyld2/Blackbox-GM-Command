import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { diceTray } from "@blackbox/dice-tray";
import { hpLoss } from "@blackbox/engines";
import { dataSet } from "@blackbox/rules";
import { RECORD_COVERAGE } from "../lib/encounterRecord";
import App from "../App.svelte";
import { campaign, normalizeCampaign } from "../lib/campaign.svelte";
import { fullscreen } from "../lib/fullscreen.svelte";
import { nav } from "../lib/nav.svelte";
import { defaultSettings, settings } from "../lib/settings.svelte";
import { ui } from "../lib/ui.svelte";
import { toasts } from "../lib/toasts.svelte";

beforeEach(async () => {
  settings.update(defaultSettings());
  campaign.replace(null);
  ui.closeAll();
  nav.go("gm-screen");
  diceTray.close();
  await fullscreen.exit();
  diceTray.updateSettings({ animate: false });
  toasts.clear();
  toasts.combatActive = false;
});

async function board() {
  render(App);
  await fireEvent.keyDown(window, { key: "B", ctrlKey: true, shiftKey: true });
  await fireEvent.click(screen.getByTestId("add-encounter"));
  const id = campaign.value.encounters[0].id;
  return id;
}
const names = () => screen.getAllByTestId("combatant").map((c) => (within(c).getByLabelText("Name") as HTMLInputElement).value);

describe("encounter and initiative tracker (F11 §4, F12, GM-02)", () => {
  it("opens with Ctrl+Shift+B and starts at round 1", async () => {
    await board();
    expect(screen.getByTestId("campaign-modal-encounters")).toBeTruthy();
    expect(screen.getByTestId("round").textContent).toBe("Round 1");
  });

  it("computes initiative as floor((DEX+PER)/2) and does not roll it", async () => {
    const id = await board();
    const c = campaign.addCombatant(id, { name: "Ana", dex: 50, per: 70 });
    await tick();
    expect(campaign.value.encounters[0].combatants[0].initiative).toBe(0);
    await fireEvent.click(screen.getByTestId("init-from-attributes"));
    expect(campaign.value.encounters[0].combatants.find((x) => x.id === c)!.initiative).toBe(60);
  });

  it("sorts highest first, breaks ties by PER, and flags a simultaneous tie", async () => {
    const id = await board();
    campaign.addCombatant(id, { name: "Low", initiative: 40, per: 50 });
    campaign.addCombatant(id, { name: "TieLowPer", initiative: 55, per: 40 });
    campaign.addCombatant(id, { name: "TieHighPer", initiative: 55, per: 60 });
    campaign.addCombatant(id, { name: "Top", initiative: 70, per: 30 });
    await tick();
    expect(names()).toEqual(["Top", "TieHighPer", "TieLowPer", "Low"]);
    expect(screen.queryByTestId("tied-tag")).toBeNull();
    campaign.addCombatant(id, { name: "Twin", initiative: 55, per: 60 });
    await tick();
    expect(screen.getAllByTestId("tied-tag")).toHaveLength(2);
  });

  it("marks the current turn, advances, and wraps into the next round with actions reset", async () => {
    const id = await board();
    campaign.addCombatant(id, { name: "A", initiative: 60, per: 50 });
    campaign.addCombatant(id, { name: "B", initiative: 50, per: 50 });
    await tick();
    await fireEvent.click(screen.getAllByTestId("used-main")[0]);
    await fireEvent.click(screen.getAllByTestId("used-reaction")[1]);
    await fireEvent.click(screen.getByTestId("next-turn"));
    expect(screen.getAllByTestId("combatant")[0].getAttribute("aria-current")).toBe("step");
    await fireEvent.click(screen.getByTestId("next-turn"));
    expect(screen.getAllByTestId("combatant")[1].getAttribute("aria-current")).toBe("step");
    await fireEvent.click(screen.getByTestId("next-turn"));
    expect(screen.getByTestId("round").textContent).toBe("Round 2");
    expect(screen.getAllByTestId("combatant")[0].getAttribute("aria-current")).toBe("step");
    const e = campaign.value.encounters[0];
    expect(e.combatants.every((c) => !c.main && !c.move && !c.reaction)).toBe(true);
    expect(screen.getByTestId("encounter-notice").textContent).toContain("Initiative stat");
  });

  it("has a combat state: starts on the first turn, mutes toasts while active, and ends and resumes", async () => {
    const id = await board();
    campaign.addCombatant(id, { name: "A", initiative: 60, per: 50 });
    await tick();
    expect(screen.getByTestId("combat-state").textContent).toBe("Not started");
    expect(screen.queryByTestId("end-combat")).toBeNull();
    await fireEvent.click(screen.getByTestId("next-turn"));
    expect(campaign.value.encounters[0].status).toBe("active");
    expect(screen.getByTestId("combat-state").textContent).toBe("Combat active");
    await tick();
    expect(toasts.combatActive).toBe(true);
    expect(toasts.info("routine")).toBe(0);
    await fireEvent.click(screen.getByTestId("end-combat"));
    await tick();
    expect(campaign.value.encounters[0].status).toBe("ended");
    expect(campaign.value.encounters[0].turnId).toBe("");
    expect(screen.getByTestId("combat-state").textContent).toBe("Combat ended");
    expect((screen.getByTestId("next-turn") as HTMLButtonElement).disabled).toBe(true);
    expect(toasts.combatActive).toBe(false);
    expect(toasts.info("routine again")).toBeGreaterThan(0);
    await fireEvent.click(screen.getByTestId("resume-combat"));
    expect(campaign.value.encounters[0].status).toBe("active");
  });

  it("raises a toast when a standing changes", async () => {
    render(App);
    const f = campaign.addFaction();
    campaign.update({ factions: campaign.value.factions.map((x) => ({ ...x, name: "Cindrix" })) });
    const sid = campaign.addStanding(f);
    campaign.editStanding(f, sid, { audience: "The party" });
    await tick();
    toasts.clear();
    expect(campaign.recordStandingEvent(f, sid, { id: "S-1", tier: "minor", direction: 1, source: "Saved a courier", visibility: "gm" } as never)).toBeNull();
    await tick();
    expect(toasts.list.some((t) => t.title === "Standing changed" && t.text.includes("Cindrix"))).toBe(true);
  });

  it("Add party brings in the PCs with their HP", async () => {
    campaign.add("pcs", { name: "Ana", hp: 8, maxHp: 11 });
    const id = await board();
    await fireEvent.click(screen.getByTestId("add-party"));
    const c = campaign.value.encounters.find((e) => e.id === id)!.combatants[0];
    expect([c.name, c.kind, c.hp, c.maxHp]).toEqual(["Ana", "pc", 8, 11]);
  });

  it("applies D20 damage with the verified rules and reports injury", async () => {
    const id = await board();
    campaign.addCombatant(id, { name: "Guard", hp: 11, maxHp: 11, armor: 1 });
    await tick();
    const row = screen.getByTestId("combatant");
    const d20 = within(row).getByLabelText("D20") as HTMLInputElement;
    await fireEvent.input(d20, { target: { value: "20" } });
    const expected = hpLoss({ d20: 20, profile: "low", outcome: "standard", armor: 1 });
    expect(screen.getByTestId("damage-result").textContent).toContain(`HP loss ${expected}`);
    await fireEvent.click(screen.getByTestId("apply-damage"));
    expect(campaign.value.encounters[0].combatants[0].hp).toBe(11 - expected);
    expect(screen.getByTestId("encounter-notice").textContent).toContain(`lost ${expected} HP`);
  });

  it("rejects a D20 outside 1-20 instead of guessing", async () => {
    const id = await board();
    campaign.addCombatant(id, { name: "Guard", hp: 5, maxHp: 5 });
    await tick();
    await fireEvent.input(within(screen.getByTestId("combatant")).getByLabelText("D20"), { target: { value: "25" } });
    expect(screen.getByTestId("damage-result").textContent).toContain("1–20");
    await fireEvent.click(screen.getByTestId("apply-damage"));
    expect(campaign.value.encounters[0].combatants[0].hp).toBe(5);
  });

  it("range bands come from the verified GM-02 text", async () => {
    const id = await board();
    campaign.addCombatant(id, { name: "A" });
    await tick();
    const band = within(screen.getByTestId("combatant")).getByLabelText("Range band") as HTMLSelectElement;
    expect([...band.options].map((o) => o.value).filter(Boolean)).toEqual(["Engaged", "Near", "Far", "Out of reach"]);
  });
});

describe("D20 initiative, surprise, delay, ready and joining (F11 4.1 to 4.4)", () => {
  const order = () => names();
  const enc = () => campaign.value.encounters[0];
  const byName = (n: string) => enc().combatants.find((c) => c.name === n)!;
  const fill = async (id: string, list: Record<string, unknown>[]) => {
    for (const c of list) campaign.addCombatant(id, c);
    await tick();
  };

  it("score is D20 + IM, shown on the row, and unrolled participants sort last", async () => {
    const id = await board();
    await fill(id, [{ name: "Slow", initiative: 30, d20: 20 }, { name: "Fast", initiative: 70, d20: 5 }, { name: "Unrolled", initiative: 80 }]);
    // Slow: 20 + (-2) = 18; Fast: 5 + 2 = 7
    expect(order()).toEqual(["Slow", "Fast", "Unrolled"]);
    const rows = screen.getAllByTestId("combatant-initiative").map((e) => e.textContent!.replace(/\s+/g, " ").trim());
    expect(rows[0]).toContain("Score 18");
    expect(rows[1]).toContain("Score 7");
    expect(rows[2]).toContain("Not rolled");
  });

  it("rolls once per encounter: the Roll button is spent once there is a die", async () => {
    const id = await board();
    await fill(id, [{ name: "A", initiative: 50 }]);
    await fireEvent.click(screen.getByTestId("roll-d20"));
    const first = byName("A").d20;
    expect(first).toBeGreaterThanOrEqual(1);
    expect(first).toBeLessThanOrEqual(20);
    expect((screen.getByTestId("roll-d20") as HTMLButtonElement).disabled).toBe(true);
  });

  it("changing the Initiative stat recomputes IM and keeps the die", async () => {
    const id = await board();
    await fill(id, [{ name: "A", initiative: 50, d20: 10 }]);
    expect(screen.getByTestId("combatant-initiative").textContent).toContain("Score 10");
    await fireEvent.input(screen.getByTestId("initiative-input"), { target: { value: "70" } });
    expect(byName("A").d20).toBe(10);
    expect(screen.getByTestId("combatant-initiative").textContent).toContain("Score 12");
  });

  it("quick option uses the stat as the score and hides the D20", async () => {
    const id = await board();
    await fill(id, [{ name: "A", initiative: 50 }, { name: "B", initiative: 62 }]);
    await fireEvent.click(screen.getByTestId("quick-mode"));
    expect(order()).toEqual(["B", "A"]);
    expect(screen.queryAllByTestId("d20-input")).toHaveLength(0);
  });

  it("surprise: lost actions in round 1 only, and none if everyone or no one is surprised", async () => {
    const id = await board();
    await fill(id, [{ name: "Ambusher", initiative: 60, d20: 10 }, { name: "Victim", initiative: 50, d20: 10 }]);
    const victim = () => screen.getAllByTestId("combatant")[1];
    await fireEvent.click(within(victim()).getByTestId("surprised-check"));
    expect(screen.getByTestId("surprise-banner")).toBeTruthy();
    expect(within(victim()).getByTestId("no-actions")).toBeTruthy();
    expect(within(screen.getAllByTestId("combatant")[0]).getByTestId("used-main")).toBeTruthy();
    // everyone surprised: no effect
    await fireEvent.click(within(screen.getAllByTestId("combatant")[0]).getByTestId("surprised-check"));
    expect(screen.queryByTestId("surprise-banner")).toBeNull();
    expect(within(victim()).queryByTestId("no-actions")).toBeNull();
    // back to one surprised, then round 2: acts normally, score unchanged
    await fireEvent.click(within(screen.getAllByTestId("combatant")[0]).getByTestId("surprised-check"));
    await fireEvent.click(screen.getByTestId("next-round"));
    expect(within(victim()).queryByTestId("no-actions")).toBeNull();
    expect(order()).toEqual(["Ambusher", "Victim"]);
  });

  it("delay: passes the turn, then acts directly after any later turn, score unchanged", async () => {
    const id = await board();
    await fill(id, [{ name: "A", initiative: 50, d20: 15 }, { name: "B", initiative: 50, d20: 12 }, { name: "C", initiative: 50, d20: 9 }]);
    await fireEvent.click(screen.getByTestId("next-turn")); // A's turn
    await fireEvent.click(screen.getByTestId("delay")); // A delays -> B's turn
    expect(screen.getAllByTestId("combatant")[1].getAttribute("aria-current")).toBe("step");
    await fireEvent.click(screen.getByTestId("next-turn")); // C's turn
    await fireEvent.click(screen.getByTestId("act-after")); // A acts right after C
    expect(order()).toEqual(["B", "C", "A"]);
    expect(byName("A").d20).toBe(15);
    await fireEvent.click(screen.getByTestId("next-turn"));
    expect(screen.getAllByTestId("combatant")[2].getAttribute("aria-current")).toBe("step");
  });

  it("a delayer who never acts loses the round and the score is unchanged", async () => {
    const id = await board();
    await fill(id, [{ name: "A", initiative: 50, d20: 15 }, { name: "B", initiative: 50, d20: 12 }]);
    await fireEvent.click(screen.getByTestId("next-turn"));
    await fireEvent.click(screen.getByTestId("delay"));
    await fireEvent.click(screen.getByTestId("next-turn")); // B finishes the round
    expect(screen.getByTestId("round").textContent).toBe("Round 2");
    expect(screen.getByTestId("encounter-notice").textContent).toContain("lost that round's main action and movement");
    expect(byName("A").delaying).toBe(false);
    expect(order()).toEqual(["A", "B"]);
  });

  it("ready spends the main action; triggering uses the reaction; untriggered it expires at their next turn", async () => {
    const id = await board();
    await fill(id, [{ name: "A", initiative: 50, d20: 15 }, { name: "B", initiative: 50, d20: 12 }]);
    const a = () => screen.getAllByTestId("combatant")[0];
    await fireEvent.input(within(a()).getByLabelText("Readied trigger and response"), { target: { value: "door opens → shoot" } });
    await fireEvent.click(within(a()).getByTestId("ready"));
    expect(byName("A").main).toBe(true);
    expect(within(a()).getByTestId("readied-tag").textContent).toContain("door opens");
    await fireEvent.click(within(a()).getByTestId("ready-triggered"));
    expect(byName("A").reaction).toBe(true);
    expect(byName("A").readied).toBe("");
    // untriggered
    campaign.editCombatant(enc().id, byName("A").id, { readied: "x → y" });
    await tick();
    await fireEvent.click(screen.getByTestId("next-round"));
    expect(byName("A").readied).toBe("");
    expect(screen.getByTestId("encounter-notice").textContent).toContain("expired unused");
  });

  it("a joiner placed later this round acts this round; one placed earlier acts next round", async () => {
    const id = await board();
    await fill(id, [{ name: "A", initiative: 50, d20: 18 }, { name: "B", initiative: 50, d20: 12 }, { name: "C", initiative: 50, d20: 3 }]);
    await fireEvent.click(screen.getByTestId("next-turn")); // A
    await fireEvent.click(screen.getByTestId("next-turn")); // B
    // Added mid-encounter: the add button gives a default of next round until they roll.
    await fireEvent.click(screen.getByTestId("add-combatant"));
    const j = enc().combatants.find((c) => c.name === "")!;
    expect(j.firstRound).toBe(2);
    campaign.editCombatant(enc().id, j.id, { name: "Late" });
    await tick();
    const row = (n: string) => screen.getAllByTestId("combatant").find((r) => (within(r).getByLabelText("Name") as HTMLInputElement).value === n)!;
    await fireEvent.input(within(row("Late")).getByTestId("d20-input"), { target: { value: "1" } });
    // stat 0 -> IM -5, score -4: after C, later than B's turn, so acts this round.
    expect(byName("Late").firstRound).toBe(1);
    // A second joiner whose roll puts them ahead of the current turn waits for next round.
    campaign.addCombatant(enc().id, { name: "Early", firstRound: 2, initiative: 80 });
    await tick();
    await fireEvent.input(within(row("Early")).getByTestId("d20-input"), { target: { value: "20" } });
    expect(byName("Early").firstRound).toBe(2);
    expect(within(row("Early")).getByTestId("joiner-tag").textContent).toContain("round 2");
  });

  it("unable participants skip their turn", async () => {
    const id = await board();
    await fill(id, [{ name: "A", initiative: 50, d20: 15, unable: true }, { name: "B", initiative: 50, d20: 12 }]);
    await fireEvent.click(screen.getByTestId("next-turn"));
    expect(screen.getAllByTestId("combatant")[1].getAttribute("aria-current")).toBe("step");
  });
});

describe("drift: the tracker covers the GM-02 encounter record and F11 4.1 to 4.4", () => {
  it("every column of the GM-02 encounter record has a tracker feature, and no stale ones", () => {
    const columns = dataSet("initiative").sections.find((s) => s.id === "record")!.tables[0].columns;
    expect(Object.keys(RECORD_COVERAGE).sort()).toEqual([...columns].sort());
  });

  it("encounters saved before the D20 rule keep their order (quick); new ones start in roll mode", () => {
    const old = normalizeCampaign({ encounters: [{ id: "e", name: "Old", combatants: [{ id: "c", name: "A", initiative: 60 }] }, { id: "n", name: "Empty" }] });
    expect(old.encounters[0].quick).toBe(true);
    expect(old.encounters[1].quick).toBe(false);
    expect(old.encounters[0].combatants[0]).toMatchObject({ d20: 0, surprised: false, delaying: false, after: "", readied: "", firstRound: 1 });
  });
});

describe("Ctrl+K finds the new initiative rules", () => {
  it("surprise, delay and joining rules are in the search index with their F11 rule tag", async () => {
    const { search } = await import("../lib/search");
    for (const [q, id] of [["surprise round", "surprise-round"], ["delay and ready", "delay-ready"], ["joining", "joining"], ["initiative roll", "initiative-roll"]] as const) {
      const hits = search(q);
      expect(hits.some((h: { sectionId?: string; id?: string }) => JSON.stringify(h).includes(id)), q).toBe(true);
    }
  });
});
