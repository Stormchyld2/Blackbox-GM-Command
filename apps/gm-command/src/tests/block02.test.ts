import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { diceTray } from "@blackbox/dice-tray";
import { reference } from "@blackbox/rules";
import App from "../App.svelte";
import { campaign, emptyCampaign, normalizeCampaign, parseCampaign, CAMPAIGN_KEY } from "../lib/campaign.svelte";
import { fullscreen } from "../lib/fullscreen.svelte";
import { nav } from "../lib/nav.svelte";
import { defaultSettings, normalize, settings } from "../lib/settings.svelte";
import { shortcutFor } from "../lib/shortcuts";
import { search } from "../lib/search";
import { ui } from "../lib/ui.svelte";

beforeEach(async () => {
  settings.update(defaultSettings());
  campaign.replace(null);
  ui.closeAll();
  nav.go("campaign");
  nav.campaignSection = "overview";
  diceTray.close();
  await fullscreen.exit();
  diceTray.updateSettings({ animate: false });
});

const ctrl = (key: string, init: KeyboardEventInit = {}) => fireEvent.keyDown(window, { key, ctrlKey: true, ...init });

describe("main program shell", () => {
  it("starts on the campaign builder with a left nav and no GM Screen", () => {
    render(App);
    expect(screen.getByTestId("main-app")).toBeTruthy();
    expect(screen.getByTestId("campaign-view")).toBeTruthy();
    expect(screen.queryByTestId("gm-screen")).toBeNull();
    expect(screen.getByTestId("nav-campaign").getAttribute("aria-current")).toBe("page");
  });

  it("opens the GM Screen full window (no nav) and exits back with a button", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("nav-gm-screen"));
    expect(screen.getByTestId("gm-screen")).toBeTruthy();
    expect(screen.queryByTestId("main-app")).toBeNull();
    expect(screen.queryByTestId("nav-campaign")).toBeNull();
    await fireEvent.click(screen.getByTestId("exit-gm-screen"));
    expect(screen.getByTestId("main-app")).toBeTruthy();
    expect(screen.queryByTestId("gm-screen")).toBeNull();
  });

  it("puts the background texture on the main program only", async () => {
    render(App);
    expect(screen.getByTestId("main-app").getAttribute("style")).toContain("--main-bg");
    await fireEvent.click(screen.getByTestId("nav-gm-screen"));
    expect(document.querySelector("[style*='--main-bg']")).toBeNull();
  });

  it("opens the same Settings dialog from the main nav", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("nav-settings"));
    expect(screen.getByTestId("settings-dialog")).toBeTruthy();
  });

  it("ignores GM Screen-only shortcuts on the main program", async () => {
    render(App);
    await ctrl("[");
    expect(settings.value.showIndex).toBe(true);
    await ctrl("F", { shiftKey: true });
    expect(fullscreen.active).toBe(false);
  });
});

describe("era dropdown", () => {
  it("is global: the same choice shows in the main program and on the GM Screen", async () => {
    render(App);
    const select = screen.getByTestId("era-select") as HTMLSelectElement;
    expect(select.value).toBe("core");
    await fireEvent.change(select, { target: { value: "signal-lost" } });
    expect(settings.value.era).toBe("signal-lost");
    expect(screen.getByTestId("main-status").textContent).toContain("Signal Lost");
    await fireEvent.click(screen.getByTestId("nav-gm-screen"));
    expect((screen.getByTestId("era-select") as HTMLSelectElement).value).toBe("signal-lost");
  });

  it("falls back to Core for an unknown saved era", () => {
    expect(normalize({ era: "bogus" as never }).era).toBe("core");
  });
});

describe("campaign builder", () => {
  it("saves as you type, with PCs and sessions", async () => {
    render(App);
    await fireEvent.input(screen.getByTestId("campaign-name"), { target: { value: "Cold Harbor" } });
    await fireEvent.click(screen.getByTestId("section-party"));
    await fireEvent.click(screen.getByTestId("add-pc"));
    await fireEvent.click(screen.getByTestId("section-sessions"));
    await fireEvent.click(screen.getByTestId("add-session"));
    expect(screen.getAllByTestId("session-row")).toHaveLength(1);
    await fireEvent.click(screen.getByTestId("section-party"));
    expect(screen.getAllByTestId("pc-row")).toHaveLength(1);
    const saved = JSON.parse(localStorage.getItem(CAMPAIGN_KEY)!).campaign;
    expect(saved.name).toBe("Cold Harbor");
    expect(saved.sessions[0].title).toBe("Session 1");
    expect(screen.getByTestId("main-topbar").textContent).toContain("Cold Harbor");
  });

  it("the campaign era sets the global era", async () => {
    render(App);
    await fireEvent.change(screen.getByTestId("campaign-era"), { target: { value: "dead-zone" } });
    expect(settings.value.era).toBe("dead-zone");
  });

  it("round-trips through an exported file and rejects other files", () => {
    campaign.update({ name: "Round trip", era: "signal-lost" });
    campaign.add("pcs", { name: "Ana", player: "J" });
    const copy = parseCampaign(campaign.toJson());
    expect(copy.name).toBe("Round trip");
    expect(copy.pcs[0].name).toBe("Ana");
    expect(() => parseCampaign("nope")).toThrow(/not a campaign/);
    expect(() => parseCampaign(JSON.stringify({ hello: 1 }))).toThrow(/not a Blackbox GM Command campaign/);
  });

  it("keeps only known fields when loading", () => {
    const c = normalizeCampaign({ name: 5, era: "x", pcs: [null, { name: "Z", hp: 500 }], extra: 1 });
    expect(c.name).toBe("");
    expect(c.era).toBe("core");
    expect(c.pcs).toHaveLength(1);
    expect(c.pcs[0].hp).toBe(99);
    // Each new campaign gets its own id; everything else is the empty campaign.
    const blank = (c: ReturnType<typeof emptyCampaign>) => ({ ...c, id: "", finance: { ...c.finance, campaignId: "" }, inventory: { ...c.inventory, campaignId: "" } });
    expect(blank(normalizeCampaign(null))).toEqual(blank(emptyCampaign()));
  });
});

describe("reference modals (GM-05 to GM-10)", () => {
  const ids = ["npcs", "investigation", "social", "travel", "survival", "economy", "factions", "random", "rewards", "handouts", "first-session", "desk", "session-zero", "circumstances", "campaign-creation"];

  it("are extracted for the six GM aids plus factions and standing", () => {
    expect(reference.modals.map((m) => m.id)).toEqual(ids);
  });

  it("each opens from the Quick reference menu", async () => {
    render(App);
    for (const id of ids) {
      await fireEvent.click(screen.getByTestId("open-quick-reference"));
      await fireEvent.click(screen.getByTestId(`menu-${id}`));
      expect(screen.getByTestId(`reference-modal-${id}`)).toBeTruthy();
      ui.closeAll();
      await tick();
    }
  });

  it("show verified values, such as the NPC tiers and starting funds", async () => {
    render(App);
    ui.openReference("npcs");
    await tick();
    const npcs = screen.getByTestId("reference-modal-npcs");
    expect(within(npcs).getByText("Competent")).toBeTruthy();
    expect(within(npcs).getAllByText("NPC-03").length).toBeGreaterThan(0);
    ui.openReference("economy");
    await tick();
    const eco = screen.getByTestId("reference-modal-economy");
    expect(within(eco).getAllByText(/\$2,500/).length).toBeGreaterThan(0);
  });

  it("open with Ctrl+2 to Ctrl+7, on the main program and the GM Screen", async () => {
    render(App);
    await ctrl("2");
    expect(screen.getByTestId("reference-modal-npcs")).toBeTruthy();
    await ctrl("7");
    expect(screen.getByTestId("reference-modal-economy")).toBeTruthy();
    expect(screen.queryByTestId("reference-modal-npcs")).toBeNull();
    nav.go("gm-screen");
    await ctrl("4");
    expect(screen.getByTestId("reference-modal-social")).toBeTruthy();
  });

  it("do not open on a bare number key", async () => {
    render(App);
    await fireEvent.keyDown(window, { key: "2" });
    expect(ui.referenceId).toBeNull();
    expect(shortcutFor(new KeyboardEvent("keydown", { key: "2" }))).toBeNull();
  });

  it("can be pinned as a GM Screen column and unpinned", async () => {
    render(App);
    ui.openReference("travel");
    await tick();
    await fireEvent.click(screen.getByTestId("pin-toggle"));
    expect(settings.value.pinned).toEqual(["travel"]);
    ui.closeAll();
    await fireEvent.click(screen.getByTestId("nav-gm-screen"));
    const column = screen.getByTestId("panel-travel");
    expect(column).toBeTruthy();
    // Opening a pinned modal goes to its column instead of a second copy.
    ui.openReference("travel");
    await tick();
    expect(screen.queryByTestId("reference-modal-travel")).toBeNull();
    await fireEvent.click(within(column).getByTestId("unpin-travel"));
    expect(settings.value.pinned).toEqual([]);
    expect(screen.queryByTestId("panel-travel")).toBeNull();
  });

  it("show an era note for Signal Lost and Dead Zone", async () => {
    settings.update({ era: "dead-zone" });
    render(App);
    ui.openReference("economy");
    await tick();
    expect(screen.getByTestId("reference-era").textContent).toContain("Dead Zone");
    expect(screen.getByTestId("reference-era").textContent).toContain("Outline only");
  });
});

describe("search across modals", () => {
  it("finds modal content, and picking it opens that modal", async () => {
    expect(search("security guard").some((r) => r.panelId === "npcs")).toBe(true);
    render(App);
    await ctrl("k");
    await fireEvent.input(screen.getByTestId("search-input"), { target: { value: "scarcity" } });
    const hit = screen.getAllByTestId("search-result").find((b) => b.textContent?.includes("Economy"))!;
    await fireEvent.click(hit);
    await tick();
    await tick();
    expect(screen.getByTestId("reference-modal-economy")).toBeTruthy();
    expect(document.getElementById("ref-economy-scarcity")?.className).toContain("ref--landed");
  });

  it("picking a Checks result from the main program enters the GM Screen", async () => {
    render(App);
    await ctrl("k");
    await fireEvent.input(screen.getByTestId("search-input"), { target: { value: "difficulty ladder" } });
    await fireEvent.click(screen.getAllByTestId("search-result")[0]);
    await tick();
    await tick();
    expect(nav.view).toBe("gm-screen");
    expect(screen.getByTestId("gm-screen")).toBeTruthy();
  });
});
