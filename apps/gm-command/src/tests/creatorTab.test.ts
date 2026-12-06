import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { diceTray } from "@blackbox/dice-tray";
import App from "../App.svelte";
import { campaign } from "../lib/campaign.svelte";
import { characters } from "../lib/characters.svelte";
import { nav } from "../lib/nav.svelte";
import { ui } from "../lib/ui.svelte";

beforeEach(() => {
  characters.list = [];
  characters.selectedId = "";
  campaign.replace(null);
  ui.closeAll();
  nav.go("campaign");
});

describe("Character Creator tab", () => {
  it("opens from the left nav and offers a new character", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("nav-creator"));
    expect(screen.getByTestId("creator-tab")).toBeTruthy();
    expect(screen.getByTestId("start")).toBeTruthy();
  });

  it("saves into GM Command's own characters, so the Characters tab shows them", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("nav-creator"));
    await fireEvent.click(screen.getByTestId("start"));
    await tick();
    expect(characters.list).toHaveLength(1);
    await fireEvent.click(screen.getByTestId("nav-characters"));
    expect(screen.getByTestId("character-add")).toBeTruthy();
    expect(characters.selected?.id).toBe(characters.list[0].id);
  });

  it("starts in GM mode and does not add a second dice tray", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("nav-creator"));
    await fireEvent.click(screen.getByTestId("start"));
    await tick();
    expect((screen.getByTestId("gm-mode") as HTMLInputElement).checked).toBe(true);
    // GM Command keeps its own tray button; the creator adds no second one or dock.
    expect(screen.getAllByTestId("open-dice")).toHaveLength(1);
    diceTray.open();
    await tick();
    expect(screen.queryByTestId("dice-dock")).toBeNull();
    diceTray.close();
  });

  it("Print on the Review step prints only the sheet, not the window", async () => {
    const seen: { hidden: string[]; sheetOnPath: boolean; navHidden: boolean } = { hidden: [], sheetOnPath: false, navHidden: false };
    const spy = vi.spyOn(window, "print").mockImplementation(() => {
      seen.hidden = [...document.querySelectorAll("[data-print-hide]")].map((e) => e.tagName);
      seen.sheetOnPath = !!screen.getByTestId("print-sheet").closest("[data-print-path]");
      seen.navHidden = screen.getByTestId("nav-campaign").closest("nav")!.hasAttribute("data-print-hide");
    });
    render(App);
    await fireEvent.click(screen.getByTestId("nav-creator"));
    await fireEvent.click(screen.getByTestId("start"));
    await fireEvent.click(screen.getByTestId("step-review"));
    await fireEvent.click(screen.getByTestId("print"));
    expect(spy).toHaveBeenCalledOnce();
    expect(seen.sheetOnPath).toBe(true);
    expect(seen.navHidden).toBe(true);
    expect(seen.hidden.length).toBeGreaterThan(3);
    window.dispatchEvent(new Event("afterprint"));
    expect(document.querySelectorAll("[data-print-hide], [data-print-path]")).toHaveLength(0);
    spy.mockRestore();
  });
});

describe("Campaign file and the GM's own campaign", () => {
  it("the Overview sets the resource tier and saves a campaign file with only era, tier and optional rules", async () => {
    campaign.update({ name: "Cold Harbor", era: "dead-zone", optionalRules: "Slow healing" });
    nav.go("campaign");
    nav.campaignSection = "overview";
    render(App);
    await fireEvent.change(screen.getByTestId("campaign-tier"), { target: { value: "constrained" } });
    expect(campaign.value.resourceTier).toBe("constrained");
    let blob: Blob | null = null;
    const orig = URL.createObjectURL;
    URL.createObjectURL = ((b: Blob) => { blob = b; return "blob:x"; }) as typeof URL.createObjectURL;
    try {
      await fireEvent.click(screen.getByTestId("campaign-share"));
    } finally {
      URL.createObjectURL = orig;
    }
    const json = JSON.parse(await (blob as unknown as Blob).text());
    expect(json).toMatchObject({ format: "blackbox-campaign-file", version: 1, id: campaign.value.id, name: "Cold Harbor", era: "dead-zone", tier: "constrained", optionalRules: "Slow healing" });
    // Nothing else from the campaign leaves with the file.
    expect(Object.keys(json).sort()).toEqual(["complexity", "era", "format", "id", "issuedAt", "name", "optionalRules", "tier", "version"]);
  });

  it("an older campaign without a tier or id loads with ordinary and a fresh id", () => {
    campaign.replace({ name: "Old", era: "core" });
    expect(campaign.value.resourceTier).toBe("ordinary");
    expect(campaign.value.id).toBeTruthy();
    campaign.replace({ name: "Bad", resourceTier: "rich" });
    expect(campaign.value.resourceTier).toBe("ordinary");
  });

  it("the Character Creator tab uses the GM's own campaign, with no file to import", async () => {
    campaign.update({ name: "Cold Harbor", era: "signal-lost", resourceTier: "well-supported", optionalRules: "No luck points" });
    render(App);
    await fireEvent.click(screen.getByTestId("nav-creator"));
    await tick();
    expect(screen.getByTestId("campaign-chip").textContent).toContain("Cold Harbor");
    expect(screen.getByTestId("campaign-chip").textContent).toContain("Signal Lost");
    expect(screen.queryByTestId("campaign-file-input")).toBeNull();
    expect(screen.queryByTestId("campaign-file-clear")).toBeNull();
    await fireEvent.click(screen.getByTestId("start"));
    await tick();
    expect(characters.list[0]).toMatchObject({ setting: "SL", tier: "well-supported", tierSource: "campaign", campaignId: campaign.value.id, campaignName: "Cold Harbor" });
    // Changing the campaign changes what the tab offers next.
    campaign.update({ resourceTier: "constrained" });
    await tick();
    expect(screen.getByTestId("campaign-chip").textContent).toContain("constrained");
  });
});
