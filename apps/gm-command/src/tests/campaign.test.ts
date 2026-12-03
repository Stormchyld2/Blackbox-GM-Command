import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { diceTray } from "@blackbox/dice-tray";
import { STANDING_BANDS, STANDING_STEPS, clockTier } from "@blackbox/engines";
import { reference } from "@blackbox/rules";
import App from "../App.svelte";
import { BACKUPS_KEPT, campaign, CampaignStore, CAMPAIGN_KEY, LEGACY_CAMPAIGN_KEY, SCHEMA_VERSION } from "../lib/campaign.svelte";
import { fullscreen } from "../lib/fullscreen.svelte";
import { nav } from "../lib/nav.svelte";
import { defaultSettings, settings } from "../lib/settings.svelte";
import { SHORTCUTS, shortcutFor } from "../lib/shortcuts";
import { MODAL_SECTIONS } from "../lib/sections";
import { search } from "../lib/search";
import { ui } from "../lib/ui.svelte";

beforeEach(async () => {
  settings.update(defaultSettings());
  campaign.reloadFromDisk();
  campaign.replace(null);
  ui.closeAll();
  nav.go("campaign");
  nav.campaignSection = "overview";
  diceTray.close();
  await fullscreen.exit();
  diceTray.updateSettings({ animate: false });
});

const chord = (key: string) => fireEvent.keyDown(window, { key, ctrlKey: true, shiftKey: true });
const openSection = (id: string) => fireEvent.click(screen.getByTestId(`section-${id}`));

describe("Campaign tab", () => {
  it("keeps linked NPC affiliations synchronized and retains text when unlinked", () => {
    const fid = campaign.addFaction();
    campaign.editFaction(fid, { name: "Old name" });
    const npc = campaign.add("npcs", { faction: "Old name", factionId: fid });
    campaign.editFaction(fid, { name: "New name" });
    expect(campaign.value.npcs.find(n => n.id === npc)?.faction).toBe("New name");
    campaign.removeFaction(fid);
    expect(campaign.value.npcs.find(n => n.id === npc)).toMatchObject({ faction: "New name", factionId: "" });
  });

  it("retains unsaved edits and does not advance savedAt on quota failure", () => {
    campaign.update({ name: "Saved" });
    const savedAt = campaign.savedAt;
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new DOMException("Full", "QuotaExceededError"); });
    try {
      campaign.update({ name: "Unsaved" });
      expect(campaign.value.name).toBe("Unsaved");
      expect(campaign.saveFailed).toBe(true);
      expect(campaign.savedAt).toBe(savedAt);
      expect(() => campaign.replace({ name: "Incoming" }, { backup: true })).toThrow("Backup failed");
      expect(campaign.value.name).toBe("Unsaved");
    } finally { spy.mockRestore(); }
    expect(campaign.save()).toBe(true);
    expect(campaign.saveFailed).toBe(false);
  });

  it("has a section for every campaign tool, in the main program", () => {
    render(App);
    for (const id of ["overview", "prep", "sessions", "party", "npcs", "locations", "clues", "threads", "factions", "calendar", "handouts", "encounters"]) {
      expect(screen.getByTestId(`section-${id}`)).toBeTruthy();
    }
  });

  it("NPC roster uses verified archetypes, tiers and attitudes", async () => {
    render(App);
    await openSection("npcs");
    await fireEvent.click(screen.getByTestId("add-npc"));
    const row = screen.getByTestId("npc-row");
    const archetype = within(row).getByLabelText("Archetype") as HTMLSelectElement;
    expect([...archetype.options].map((o) => o.value)).toContain("NPC-03");
    await fireEvent.change(archetype, { target: { value: "NPC-03" } });
    await fireEvent.change(within(row).getByLabelText("Skill tier"), { target: { value: "Competent" } });
    expect(row.textContent).toContain("Security guard: lead skill Search 50, supporting skills 35");
    const attitude = within(row).getByLabelText("Attitude") as HTMLSelectElement;
    expect([...attitude.options].map((o) => o.value)).toEqual(STANDING_BANDS.map((b) => b.label));
  });

  it("warns when an NPC has a standing but no audience (F16)", async () => {
    render(App);
    await openSection("npcs");
    await fireEvent.click(screen.getByTestId("add-npc"));
    const id = campaign.value.npcs[0].id;
    campaign.edit("npcs", id, { standing: 4 });
    await tick();
    expect(screen.getByTestId("collection-warning").textContent).toContain("no audience");
    campaign.edit("npcs", id, { toward: "the party" });
    await tick();
    expect(screen.queryByTestId("collection-warning")).toBeNull();
  });

  it("supports keyboard navigation and labelled tab panels", async () => {
    render(App);
    const tab = screen.getByTestId("section-overview");
    await fireEvent.keyDown(tab, { key: "ArrowRight" });
    const selected = screen.getByRole("tab", { selected: true });
    expect(screen.getByRole("tabpanel").getAttribute("aria-labelledby")).toBe(selected.id);
  });
  it("does not warn about an optional conclusion", async () => {
    campaign.add("clues", { description: "Receipt", conclusion: "Optional fact" });
    render(App);
    await openSection("clues");
    expect(screen.queryByTestId("collection-warning")).toBeNull();
  });
  it("flags an essential conclusion with only one route (GM-06)", async () => {
    campaign.add("clues", { description: "Receipt", conclusion: "The meeting happened", essential: true });
    render(App);
    await openSection("clues");
    expect(screen.getByTestId("collection-warning").textContent).toContain("only one route");
    campaign.add("clues", { description: "Witness", conclusion: "The meeting happened" });
    await tick();
    expect(screen.queryByTestId("collection-warning")).toBeNull();
  });

  it("party hints use the verified injury penalty", async () => {
    campaign.add("pcs", { name: "Ana", injury: "severe", hp: 4, maxHp: 11 });
    render(App);
    await openSection("party");
    expect(screen.getByTestId("pc-row").textContent).toContain("Severe injury: -20 to directly affected tasks");
    expect(screen.getByTestId("pc-row").textContent).toContain("HP 4/11");
  });

  it("stress tracker: thresholds, band and Apply stress event follow F14 and are logged", async () => {
    // P = floor((50+40)/2) = 45: strained 23, pressured 45, overwhelmed 70.
    campaign.add("pcs", { name: "Ana", wil: 50, con: 40, stress: 20, stressIntensity: "high", stressOutcome: "failure", stressNote: "Ambush" });
    render(App);
    await openSection("party");
    const row = () => screen.getByTestId("pc-row").textContent ?? "";
    expect(row()).toContain("Resilience P = 45. Strained at 23, pressured at 45, overwhelmed at 70.");
    expect(row()).toContain("Applying this event adds 20 Stress");
    await fireEvent.click(screen.getByTestId("stress-event"));
    await tick();
    const pc = campaign.value.pcs[0];
    expect(pc.stress).toBe(40); // failure gains the full intensity (20)
    expect(String(pc.stressLog)).toContain("Ambush: high intensity, failure, +20. Stress 20 to 40 (Strained).");
    expect(pc.stressNote).toBe("");
  });

  it("stress never passes 100 and a strong success adds nothing", async () => {
    campaign.add("pcs", { name: "Bo", stress: 95, stressIntensity: "high", stressOutcome: "critical-failure" });
    render(App);
    await openSection("party");
    await fireEvent.click(screen.getByTestId("stress-event"));
    await tick();
    expect(campaign.value.pcs[0].stress).toBe(100);
    campaign.edit("pcs", campaign.value.pcs[0].id, { stress: 10, stressOutcome: "strong" });
    await tick();
    await fireEvent.click(screen.getByTestId("stress-event"));
    await tick();
    expect(campaign.value.pcs[0].stress).toBe(10);
  });

  it("stress recovery buttons use the verified GM-04 recovery table", async () => {
    campaign.add("pcs", { name: "Cy", wil: 50, con: 40, stress: 50 });
    render(App);
    await openSection("party");
    await fireEvent.click(screen.getByTestId("stress-quiet-hour"));
    await tick();
    expect(campaign.value.pcs[0].stress).toBe(45);
    await fireEvent.click(screen.getByTestId("stress-sleep"));
    await tick();
    expect(campaign.value.pcs[0].stress).toBe(25);
    await fireEvent.click(screen.getByTestId("stress-support"));
    await tick();
    expect(campaign.value.pcs[0].stress).toBe(20);
    campaign.edit("pcs", campaign.value.pcs[0].id, { stress: 3 });
    await tick();
    await fireEvent.click(screen.getByTestId("stress-sleep"));
    await tick();
    expect(campaign.value.pcs[0].stress).toBe(0);
    expect(String(campaign.value.pcs[0].stressLog)).toContain("Eight-hour sleep: -20.");
  });

  it("market tracker records a listing with the verified scarcity guidance", async () => {
    render(App);
    await openSection("markets");
    await fireEvent.click(screen.getByTestId("add-market"));
    await tick();
    expect(campaign.value.markets).toHaveLength(1);
    campaign.edit("markets", campaign.value.markets[0].id, { market: "Fenwick", item: "Batteries", scarcity: "Scarce" });
    await tick();
    const text = screen.getByTestId("market-row").textContent ?? "";
    expect(text).toContain("Batteries · Fenwick");
    expect(text).toContain("Scarce: price guidance ×5–20.");
  });

  it("handouts record when they were revealed", async () => {
    render(App);
    await openSection("handouts");
    await fireEvent.click(screen.getByTestId("add-handout"));
    const id = campaign.value.handouts[0].id;
    campaign.edit("handouts", id, { revealed: true });
    expect(campaign.value.handouts[0].revealedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    campaign.edit("handouts", id, { revealed: false });
    expect(campaign.value.handouts[0].revealedAt).toBe("");
  });

  it("calendar records the GM's date and day without applying rules", async () => {
    render(App);
    await openSection("calendar");
    await fireEvent.input(screen.getByTestId("calendar-date"), { target: { value: "14 March, 09:00" } });
    await fireEvent.click(screen.getByTestId("calendar-next-day"));
    expect(campaign.value.calendar).toEqual({ date: "14 March, 09:00", day: 2 });
  });

  it("restores a backup and keeps the campaign it replaced", () => {
    campaign.update({ name: "Before" });
    campaign.backup();
    const at = campaign.backups()[0].at;
    campaign.update({ name: "After" });
    expect(campaign.restore(at)).toBe(true);
    expect(campaign.value.name).toBe("Before");
    expect(campaign.backups().some((b) => b.name === "After")).toBe(true);
    expect(campaign.restore(-1)).toBe(false);
  });

  it("backs up the current campaign before an import replaces it, keeping the last five", () => {
    for (let i = 0; i < BACKUPS_KEPT + 2; i++) {
      campaign.update({ name: `Campaign ${i}` });
      campaign.replace({ name: `Imported ${i}` }, { backup: true });
    }
    const backups = campaign.backups();
    expect(backups).toHaveLength(BACKUPS_KEPT);
    expect(backups[0].name).toBe(`Campaign ${BACKUPS_KEPT + 1}`);
    expect(campaign.value.name).toBe(`Imported ${BACKUPS_KEPT + 1}`);
  });
});

describe("GM Screen modals onto the same campaign data", () => {
  it("every campaign section has a Ctrl+Shift shortcut, listed in Settings, and no clashes", () => {
    const keys = MODAL_SECTIONS.map((s) => s.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).not.toContain("f");
    for (const s of MODAL_SECTIONS) {
      expect(SHORTCUTS.some((x) => x.action === `campaign:${s.id}`)).toBe(true);
      expect(shortcutFor(new KeyboardEvent("keydown", { key: s.key.toUpperCase(), ctrlKey: true, shiftKey: true }))).toBe(`campaign:${s.id}`);
    }
  });

  it("Ctrl+Shift+N opens the NPC roster on the GM Screen and edits the same record the Campaign tab shows", async () => {
    campaign.add("npcs", { name: "Marta" });
    nav.go("gm-screen");
    render(App);
    await chord("N");
    const modal = screen.getByTestId("campaign-modal-npcs");
    expect(modal.textContent).toContain("Marta");
    await fireEvent.input(within(modal).getByLabelText("Name"), { target: { value: "Marta Voss" } });
    expect(campaign.value.npcs[0].name).toBe("Marta Voss");
    ui.closeAll();
    nav.go("campaign");
    nav.campaignSection = "npcs";
    await tick();
    expect(screen.getByTestId("collection-npcs").textContent).toContain("Marta Voss");
  });

  it("opens from the Quick reference menu", async () => {
    nav.go("gm-screen");
    render(App);
    await fireEvent.click(screen.getByTestId("open-quick-reference"));
    await fireEvent.click(screen.getByTestId("menu-campaign-clues"));
    expect(screen.getByTestId("campaign-modal-clues")).toBeTruthy();
  });

  it("can be pinned as a column and unpinned", async () => {
    nav.go("gm-screen");
    render(App);
    await chord("L");
    await fireEvent.click(screen.getByTestId("pin-toggle"));
    expect(settings.value.pinned).toEqual(["c:sessions"]);
    ui.closeAll();
    await tick();
    const column = screen.getByTestId("panel-c-sessions");
    // Opening a pinned section goes to its column instead of a second copy.
    await chord("L");
    expect(screen.queryByTestId("campaign-modal-sessions")).toBeNull();
    await fireEvent.click(within(column).getByTestId("unpin-c-sessions"));
    expect(settings.value.pinned).toEqual([]);
  });

  it("Ctrl+K finds campaign records and opens them", async () => {
    campaign.add("locations", { name: "Harbor warehouse", description: "Smells of diesel" });
    expect(search("diesel").some((r) => r.panelId === "c:locations")).toBe(true);
    nav.go("gm-screen");
    render(App);
    await fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    await fireEvent.input(screen.getByTestId("search-input"), { target: { value: "diesel" } });
    await fireEvent.click(screen.getAllByTestId("search-result")[0]);
    await tick();
    await tick();
    expect(screen.getByTestId("campaign-modal-locations")).toBeTruthy();
    expect(document.querySelector(".rec--landed")).toBeTruthy();
  });

  it("search from the main program goes to the Campaign tab section", async () => {
    campaign.add("threads", { text: "Who sold the manifest?" });
    render(App);
    await fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    await fireEvent.input(screen.getByTestId("search-input"), { target: { value: "manifest" } });
    await fireEvent.click(screen.getAllByTestId("search-result")[0]);
    await tick();
    await tick();
    expect(nav.campaignSection).toBe("threads");
    expect(screen.getByTestId("collection-threads")).toBeTruthy();
  });
});

describe("faction standing (F16, F23, GM-07)", () => {
  async function setup() {
    render(App);
    await openSection("factions");
    await fireEvent.click(screen.getByTestId("add-faction"));
    await fireEvent.click(screen.getByTestId("add-standing"));
    return { faction: campaign.value.factions[0], standing: campaign.value.factions[0].standings[0] };
  }
  const record = async () => fireEvent.click(screen.getByTestId("record-event"));

  it("starts at 0 toward a named audience, and an unnamed audience cannot take events", async () => {
    await setup();
    expect(screen.getByTestId("standing-value").textContent).toContain("0 Neutral");
    await fireEvent.input(screen.getByTestId("event-source"), { target: { value: "Convoy escorted" } });
    await record();
    expect(screen.getByTestId("event-error").textContent).toContain("audience");
    expect(campaign.value.factions[0].standings[0].value).toBe(0);
  });

  it("moves only on a recorded, evidenced event, by the verified step sizes", async () => {
    await setup();
    await fireEvent.input(screen.getByTestId("standing-audience"), { target: { value: "The party" } });
    await record();
    expect(screen.getByTestId("event-error").textContent).toContain("evidence");
    await fireEvent.input(screen.getByTestId("event-source"), { target: { value: "Convoy escorted" } });
    await fireEvent.change(screen.getByTestId("event-tier"), { target: { value: "major" } });
    await record();
    expect(campaign.value.factions[0].standings[0].value).toBe(STANDING_STEPS.major);
    expect(screen.getByTestId("standing-value").textContent).toContain("+3 Receptive");
    await fireEvent.input(screen.getByTestId("event-source"), { target: { value: "Medicine delivered" } });
    await fireEvent.change(screen.getByTestId("event-tier"), { target: { value: "significant" } });
    await record();
    expect(campaign.value.factions[0].standings[0].value).toBe(STANDING_STEPS.major + STANDING_STEPS.significant);
    expect(screen.getByTestId("standing-value").textContent).toContain("+5 Receptive");
    expect(screen.getAllByTestId("event-log")[0].textContent).toContain("Convoy escorted");
  });

  it("shows the standing on a meter: full scale, five bands from the rules, marker follows the value", async () => {
    await setup();
    const meters = () => screen.getAllByTestId("standing-meter");
    const big = () => meters().find((m) => !m.className.includes("meter--small"))!;
    expect(big().getAttribute("aria-valuemin")).toBe("-10");
    expect(big().getAttribute("aria-valuemax")).toBe("10");
    expect(big().getAttribute("aria-valuenow")).toBe("0");
    expect(big().getAttribute("aria-valuetext")).toBe("0, Neutral");
    // One segment group per band, widths from the verified band ranges.
    const bands = within(big()).getAllByTestId(/^meter-band-/);
    expect(bands.map((b) => b.getAttribute("data-testid"))).toEqual(STANDING_BANDS.map((b) => `meter-band-${b.label}`));
    expect(bands.map((b) => (b as HTMLElement).style.flexGrow)).toEqual(STANDING_BANDS.map((b) => String(b.max - b.min + 1)));
    const marker = () => (within(big()).getByTestId("meter-marker") as HTMLElement).style.left;
    expect(parseFloat(marker())).toBeCloseTo(50, 0);
    await fireEvent.input(screen.getByTestId("standing-audience"), { target: { value: "The party" } });
    await fireEvent.input(screen.getByTestId("event-source"), { target: { value: "Convoy escorted" } });
    await fireEvent.change(screen.getByTestId("event-tier"), { target: { value: "major" } });
    await record();
    await tick();
    expect(big().getAttribute("aria-valuenow")).toBe("3");
    expect(big().getAttribute("data-band")).toBe("Receptive");
    expect(parseFloat(marker())).toBeGreaterThan(50);
    // The small copy in the summary line agrees.
    expect(meters().some((m) => m.className.includes("meter--small") && m.getAttribute("aria-valuenow") === "3")).toBe(true);
  });

  it("faction-to-faction: aim a standing at another faction, GM-only by default, shown in the relations table", async () => {
    render(App);
    await openSection("factions");
    await fireEvent.click(screen.getByTestId("add-faction"));
    await fireEvent.click(screen.getByTestId("add-faction"));
    const [a, b] = campaign.value.factions;
    campaign.editFaction(a.id, { name: "Harbor Guild" });
    campaign.editFaction(b.id, { name: "Ridge Wardens" });
    await tick();
    const stId = campaign.addStanding(a.id);
    await tick();
    // The faction itself is never offered as its own audience; the other one is.
    const kind = screen.getAllByTestId("standing-audience-kind")[0] as HTMLSelectElement;
    expect([...kind.options].map((o) => o.textContent)).toEqual(expect.arrayContaining(["Faction: Ridge Wardens"]));
    expect([...kind.options].some((o) => /Harbor Guild/.test(o.textContent ?? ""))).toBe(false);
    campaign.editStanding(a.id, stId, { visibility: "players" });
    expect(campaign.setAudienceFaction(a.id, stId, a.id)).toContain("itself");
    expect(campaign.setAudienceFaction(a.id, stId, b.id)).toBeNull();
    await tick();
    let st = campaign.value.factions[0].standings[0];
    expect(st.audienceFactionId).toBe(b.id);
    expect(st.visibility).toBe("gm");
    expect(st.value).toBe(0);
    expect(screen.getByTestId("standing-audience-faction").textContent).toContain("Ridge Wardens");
    // Events work against a faction audience with no typed name, and move by the verified steps.
    expect(campaign.recordStandingEvent(a.id, stId, { id: "S-90", tier: "significant", direction: -1, source: "Seized a cargo", date: "d1", note: "" })).toBeNull();
    await tick();
    st = campaign.value.factions[0].standings[0];
    expect(st.value).toBe(-STANDING_STEPS.significant);
    // The relations table reads row toward column, with the GM marker.
    const cell = screen.getByTestId(`relation-${a.id}-${b.id}`);
    expect(cell.textContent).toContain(`${-STANDING_STEPS.significant}`);
    expect(cell.textContent).toContain("GM");
    expect(screen.getByTestId(`relation-${b.id}-${a.id}`).textContent).toContain("–");
    // Renaming the target faction renames the audience everywhere.
    campaign.editFaction(b.id, { name: "Ridge Guard" });
    await tick();
    expect(screen.getByTestId("standing-audience-faction").textContent).toContain("Ridge Guard");
    // Removing the target keeps the audience name but stops pointing at it.
    campaign.removeFaction(b.id);
    await tick();
    st = campaign.value.factions[0].standings[0];
    expect(st.audienceFactionId).toBe("");
    expect(st.audience).toBe("Ridge Wardens");
    expect(st.value).toBe(-STANDING_STEPS.significant);
  });

  it("one event moves a standing once, and undo reverts the last event", async () => {
    const { faction, standing } = await setup();
    campaign.editStanding(faction.id, standing.id, { audience: "The party" });
    const ev = { id: "S-9", tier: "minor" as const, direction: 1 as const, source: "Helped", date: "2026-11-29", note: "" };
    expect(campaign.recordStandingEvent(faction.id, standing.id, ev)).toBeNull();
    expect(campaign.recordStandingEvent(faction.id, standing.id, ev)).toContain("already recorded");
    expect(campaign.value.factions[0].standings[0].value).toBe(1);
    campaign.undoStandingEvent(faction.id, standing.id);
    expect(campaign.value.factions[0].standings[0].value).toBe(0);
    expect(campaign.value.factions[0].standings[0].events).toHaveLength(0);
  });

  it("clamps at the ends", async () => {
    const { faction, standing } = await setup();
    campaign.editStanding(faction.id, standing.id, { audience: "The party" });
    for (let i = 0; i < 6; i++) campaign.recordStandingEvent(faction.id, standing.id, { id: `u${i}`, tier: "major", direction: 1, source: "x", date: "", note: "" });
    expect(campaign.value.factions[0].standings[0].value).toBe(10);
    for (let i = 0; i < 9; i++) campaign.recordStandingEvent(faction.id, standing.id, { id: `d${i}`, tier: "major", direction: -1, source: "x", date: "", note: "" });
    expect(campaign.value.factions[0].standings[0].value).toBe(-10);
  });

  it("a completed clock suggests the event tier from its target, and standing never moves the clock", async () => {
    const { faction } = await setup();
    campaign.editFaction(faction.id, { clock: "Reopen the clinic", clockTarget: 6, clockSteps: 6 });
    await tick();
    expect(screen.getByTestId("clock-note").textContent).toContain("significant");
    campaign.recordStandingEvent(faction.id, faction.standings[0].id, { id: "S-1", tier: "minor", direction: 1, source: "x", date: "", note: "" });
    expect(campaign.value.factions[0].clockSteps).toBe(6);
    campaign.editFaction(faction.id, { clockSteps: 50 });
    expect(campaign.value.factions[0].clockSteps).toBe(6);
    campaign.editFaction(faction.id, { clockTarget: 5, clockSteps: 5 });
    await tick();
    expect(screen.getByTestId("clock-note").textContent).toContain("not one of the defined clock sizes");
  });

  it("is a window onto the same data on the GM Screen, and Ctrl+8 opens the rules", async () => {
    await setup();
    ui.closeAll();
    nav.go("gm-screen");
    await tick();
    await chord("A");
    expect(screen.getByTestId("campaign-modal-factions")).toBeTruthy();
    expect(screen.getByTestId("faction-section")).toBeTruthy();
    await fireEvent.keyDown(window, { key: "8", ctrlKey: true });
    expect(screen.getByTestId("reference-modal-factions")).toBeTruthy();
  });
});

describe("rules drift guards", () => {
  it("the standing bands the app uses are exactly the verified GM-07 and F16 tables", () => {
    const gm07 = reference.modals.find((m) => m.id === "social")!.sections.find((s) => s.id === "standing")!.tables[0].rows;
    const f16 = reference.modals.find((m) => m.id === "factions")!.sections.find((s) => s.id === "bands")!.tables[0].rows;
    expect(gm07.map((r) => [r[0], r[1]])).toEqual(f16.map((r) => [r[1] ? r[0] : "", r[1]]));
    expect(STANDING_BANDS.map((b) => b.label)).toEqual(gm07.map((r) => r[0]));
  });
  it("clock sizes map to tiers from the verified F23 text", () => {
    expect([4, 6, 8, 12].map(clockTier)).toEqual(["minor", "significant", "major", "major"]);
  });
});

describe("versioned campaign persistence", () => {
  it("preserves a legacy record and writes a versioned envelope", () => {
    const legacy = JSON.stringify({ ...campaign.value, name: "Legacy campaign" });
    localStorage.setItem(CAMPAIGN_KEY, legacy);
    const store = new CampaignStore();
    expect(store.value.name).toBe("Legacy campaign");
    expect(store.save()).toBe(true);
    expect(localStorage.getItem(LEGACY_CAMPAIGN_KEY)).toBe(legacy);
    expect(JSON.parse(localStorage.getItem(CAMPAIGN_KEY)!)).toMatchObject({ schemaVersion: SCHEMA_VERSION, revision: 1, campaign: { name: "Legacy campaign" } });
  });
  it("protects a newer local schema from overwrite", () => {
    const raw = JSON.stringify({ schemaVersion: 999, revision: 1, campaign: { name: "Future" } });
    localStorage.setItem(CAMPAIGN_KEY, raw);
    const store = new CampaignStore();
    store.update({ name: "Overwrite attempt" });
    expect(store.saveFailed).toBe(true);
    expect(localStorage.getItem(CAMPAIGN_KEY)).toBe(raw);
  });
  it("retains stale-window edits in memory without overwriting newer storage", () => {
    const first = new CampaignStore();
    const second = new CampaignStore();
    first.update({ name: "First window" });
    second.update({ name: "Second window" });
    expect(second.saveFailed).toBe(true);
    expect(second.value.name).toBe("Second window");
    expect(JSON.parse(localStorage.getItem(CAMPAIGN_KEY)!).campaign.name).toBe("First window");
    second.reloadFromDisk();
    expect(second.value.name).toBe("First window");
    expect(second.saveFailed).toBe(false);
  });
});
