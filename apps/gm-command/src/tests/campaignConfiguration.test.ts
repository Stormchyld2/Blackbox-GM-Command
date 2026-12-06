import { beforeEach, describe, expect, it, vi } from "vitest";
import { F28_CONFIGURATION_OPTIONS, F28_MANIFEST_VERSION } from "@blackbox/rules";
import { CAMPAIGN_KEY, CampaignStore, campaign, normalizeCampaign, SCHEMA_VERSION } from "../lib/campaign.svelte";

const encumbrance = F28_CONFIGURATION_OPTIONS.find((option) => option.label.startsWith("F17A encumbrance"))!;
const resolve = F28_CONFIGURATION_OPTIONS.find((option) => option.label.startsWith("F28A Resolve"))!;

beforeEach(() => {
  localStorage.clear();
  campaign.reloadFromDisk();
  campaign.replace(null);
});

describe("CampaignStore F28 configuration persistence", () => {
  it("applies a preset with a pre-change backup and a version-pinned manifest", () => {
    const result = campaign.applyComplexityChange("advanced", [], { gmApproved: true, meaningfulBoundary: true });
    expect(result.ok).toBe(true);
    expect(campaign.value.configuration).toMatchObject({
      preset: "advanced",
      manifestVersion: F28_MANIFEST_VERSION,
      activeOptionIds: [encumbrance.id],
      revision: 1,
    });
    expect(campaign.value.optionalRuleSwitches.complexity).toBe("advanced");
    expect(campaign.backups()).toHaveLength(1);
    expect(campaign.value.configurationHistory[0].snapshotAt).toBe(campaign.backups()[0].at);
  });

  it("refuses unapproved, mid-scene and proposed module selections without changing the campaign", () => {
    const before = JSON.parse(JSON.stringify(campaign.value)) as typeof campaign.value;
    expect(campaign.applyComplexityChange("advanced", [], { gmApproved: false, meaningfulBoundary: true }).ok).toBe(false);
    expect(campaign.applyComplexityChange("advanced", [], { gmApproved: true, meaningfulBoundary: false }).ok).toBe(false);
    const proposed = campaign.applyComplexityChange("custom", [resolve.id], { gmApproved: true, meaningfulBoundary: true });
    expect(proposed.ok).toBe(false);
    expect(campaign.value).toEqual(before);
  });

  it("migrates a supported older F28 manifest only after explicit approval at a boundary", () => {
    const legacyCampaign = {
      ...campaign.value,
      configuration: { ...campaign.value.configuration, preset: "advanced" as const, manifestVersion: "1.0.2", activeOptionIds: [encumbrance.id], revision: 4 },
      optionalRuleSwitches: { complexity: "advanced" },
    };
    localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({
      schemaVersion: SCHEMA_VERSION,
      revision: 1,
      updatedAt: new Date().toISOString(),
      campaign: legacyCampaign,
    }));
    const store = new CampaignStore();
    expect(store.value.configuration.manifestVersion).toBe("1.0.2");
    const result = store.applyComplexityChange("advanced", [], { gmApproved: true, meaningfulBoundary: true });
    expect(result.ok).toBe(true);
    expect(store.value.configuration.manifestVersion).toBe(F28_MANIFEST_VERSION);
    expect(store.value.configuration.revision).toBe(5);
  });

  it("preserves v4 campaign data and supplies the Standard manifest defaults", () => {
    const current = campaign.toJson();
    const exported = JSON.parse(current);
    exported.version = 4;
    delete exported.campaign.configuration;
    delete exported.campaign.configurationHistory;
    delete exported.campaign.moduleEvents;
    delete exported.campaign.recoveryCommands;
    localStorage.setItem(CAMPAIGN_KEY, JSON.stringify({
      schemaVersion: 4,
      revision: 2,
      updatedAt: new Date().toISOString(),
      campaign: exported.campaign,
    }));
    const store = new CampaignStore();
    expect(store.value.configuration.preset).toBe("standard");
    expect(store.value.configuration.manifestVersion).toBe(F28_MANIFEST_VERSION);
    expect(store.value.configuration.activeOptionIds).toEqual([]);
    expect(store.value.id).toBe(exported.campaign.id);
  });

  it("leaves live campaign untouched on storage failure and can restore the pre-migration snapshot", () => {
    const before = JSON.parse(JSON.stringify(campaign.value)) as typeof campaign.value;
    const originalSetItem = Storage.prototype.setItem;
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, key: string, value: string) {
      if (key === CAMPAIGN_KEY) throw new DOMException("Storage full", "QuotaExceededError");
      return originalSetItem.call(this, key, value);
    });
    try {
      const failed = campaign.applyComplexityChange("advanced", [], { gmApproved: true, meaningfulBoundary: true });
      expect(failed.ok).toBe(false);
      expect(campaign.value).toEqual(before);
      expect(campaign.backups()).toHaveLength(1);
    } finally {
      spy.mockRestore();
    }
    const restored = campaign.restore(campaign.backups()[0].at);
    expect(restored).toBe(true);
    expect(campaign.value).toEqual(before);
  });

  it("restores the full prior configuration, event queue and campaign state", () => {
    campaign.applyComplexityChange("advanced", [], { gmApproved: true, meaningfulBoundary: true });
    campaign.backup();
    const before = JSON.parse(JSON.stringify(campaign.value)) as typeof campaign.value;
    const backupAt = campaign.backups()[0].at;
    campaign.update({ name: "Changed after migration", calendar: { date: "Day 9", day: 9 } });
    expect(campaign.restore(backupAt)).toBe(true);
    expect(campaign.value.name).toBe(before.name);
    expect(campaign.value.configuration).toEqual(before.configuration);
    expect(campaign.value.moduleEvents).toEqual(before.moduleEvents);
  });

  it("suspends future module events and requires explicit recovery after re-enabling", () => {
    expect(campaign.applyComplexityChange("advanced", [], { gmApproved: true, meaningfulBoundary: true }).ok).toBe(true);
    expect(campaign.scheduleModuleEvent({ id: "future-1", optionId: encumbrance.id, dueDay: 15, status: "scheduled", visibility: "gm", payload: { action: "review" }, causalIds: ["root-1"] }).ok).toBe(true);
    expect(campaign.scheduleModuleEvent({ id: "overdue-1", optionId: encumbrance.id, dueDay: 10, status: "scheduled", visibility: "gm", payload: { action: "review" }, causalIds: ["root-1"] }).ok).toBe(true);
    campaign.update({ calendar: { date: "Day 12", day: 12 } });
    expect(campaign.applyComplexityChange("standard", [], { gmApproved: true, meaningfulBoundary: true }).ok).toBe(true);
    expect(campaign.value.moduleEvents.every((event) => event.status === "suspended")).toBe(true);
    expect(campaign.applyComplexityChange("advanced", [], { gmApproved: true, meaningfulBoundary: true }).ok).toBe(true);
    expect(campaign.value.moduleEvents.every((event) => event.status === "suspended")).toBe(true);

    const future = campaign.recoverModuleEvent("future-1", "recover-future", { gmApproved: true, prerequisitesValid: true });
    expect(future).toMatchObject({ ok: true, replay: false, status: "scheduled" });
    expect(campaign.value.configurationHistory.at(-1)?.snapshotAt).toBe(campaign.backups()[0].at);
    const overdue = campaign.recoverModuleEvent("overdue-1", "recover-overdue", { gmApproved: true, prerequisitesValid: true });
    expect(overdue).toMatchObject({ ok: true, replay: false, status: "review-required" });
    expect(campaign.recoverModuleEvent("future-1", "recover-future", { gmApproved: true, prerequisitesValid: true })).toMatchObject({ ok: true, replay: true });
  });


  it("quarantines unknown module IDs, proposed optional rules and malformed event records", () => {
    expect(() => normalizeCampaign({ ...campaign.value, optionalRuleSwitches: { resolve: "individual" } })).toThrow(/Unapproved optional rule/);
    expect(() => normalizeCampaign({
      ...campaign.value,
      configuration: { ...campaign.value.configuration, preset: "custom", activeOptionIds: ["unknown:module"] },
    })).toThrow(/Unknown F28 configuration option/);
    expect(() => normalizeCampaign({
      ...campaign.value,
      moduleEvents: [{ id: "bad-event", optionId: encumbrance.id, dueDay: "tomorrow", status: "scheduled", payload: {}, causalIds: [] }],
    })).toThrow(/Invalid module event due day/);
  });

  it("does not expose module event queues in the player campaign file", () => {
    const shared = campaign.shareFile();
    expect(shared.complexity).toMatchObject({ manifestVersion: F28_MANIFEST_VERSION, preset: "standard", activeOptionIds: [] });
    expect(shared).not.toHaveProperty("moduleEvents");
    expect(shared).not.toHaveProperty("configurationHistory");
  });
});
