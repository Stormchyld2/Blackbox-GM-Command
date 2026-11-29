import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { diceTray } from "@blackbox/dice-tray";
import { hpLoss } from "@blackbox/engines";
import App from "../App.svelte";
import { campaign } from "../lib/campaign.svelte";
import { fullscreen } from "../lib/fullscreen.svelte";
import { nav } from "../lib/nav.svelte";
import { defaultSettings, settings } from "../lib/settings.svelte";
import { ui } from "../lib/ui.svelte";

beforeEach(async () => {
  settings.update(defaultSettings());
  campaign.replace(null);
  ui.closeAll();
  nav.go("gm-screen");
  diceTray.close();
  await fullscreen.exit();
  diceTray.updateSettings({ animate: false });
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
    expect(screen.getByTestId("encounter-notice").textContent).toContain("Recalculate initiative");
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
