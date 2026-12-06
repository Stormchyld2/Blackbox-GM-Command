import { describe, expect, it } from "vitest";
import {
  planComplexityMigration,
  recoverConfigurationModuleEvent,
  scheduleConfigurationModuleEvent,
  type ConfigurationCampaignState,
} from "./configuration";
import { F28_CONFIGURATION_OPTIONS } from "@blackbox/rules";

const encumbranceId = F28_CONFIGURATION_OPTIONS.find((item) => item.label.startsWith("F17A encumbrance"))!.id;
const fixture = (): ConfigurationCampaignState => ({
  id: "campaign-01",
  calendar: { day: 12, date: "Day 12" },
  configuration: { preset: "advanced", manifestVersion: "1.0.2", activeOptionIds: [encumbranceId], revision: 3 },
  configurationHistory: [],
  recoveryCommands: [],
  moduleEvents: [
    { id: "event-future", optionId: encumbranceId, dueDay: 15, status: "scheduled", visibility: "gm", payload: { effect: "maintenance-review" }, causalIds: ["event-root"] },
    { id: "event-overdue", optionId: encumbranceId, dueDay: 10, status: "scheduled", visibility: "gm", payload: { effect: "maintenance-review" }, causalIds: ["event-root"] },
    { id: "event-invalid", optionId: encumbranceId, dueDay: 18, status: "scheduled", visibility: "gm", payload: { effect: "maintenance-review" }, causalIds: ["event-root"] },
  ],
  character: { id: "pc-01", attributes: { STR: 50, CON: 55, DEX: 60, INT: 65, PER: 50, WIL: 55, PRE: 45 }, skills: { athletics: 55 }, hp: 8, stress: 20, cdr: 14 },
  inventory: { stock: [{ sku: "SKU-1", qty: 4 }], journal: ["txn-1"] },
  finance: { cash: 1250, entries: ["deposit-1"] },
  worldHistory: [{ id: "event-root", day: 8, status: "completed" }],
});

describe("F28 production migration engine", () => {
  it("plans all six preset choices without changing authoritative campaign records", () => {
    const live = fixture();
    const before = structuredClone(live);
    for (const preset of ["quick-start", "casual", "standard", "advanced", "simulation", "custom"] as const) {
      const plan = planComplexityMigration(live, preset, preset === "custom" ? [encumbranceId] : [], { gmApproved: true, meaningfulBoundary: true });
      expect(plan.snapshot).toEqual(before);
      expect(live).toEqual(before);
      expect(plan.next.configuration.preset).toBe(preset);
    }
  });


  it("migrates supported v1.0.2 campaign configuration to the current manifest without losing active modules", () => {
    const legacy = fixture();
    legacy.configuration.manifestVersion = "1.0.2";
    const plan = planComplexityMigration(legacy, "advanced", [], { gmApproved: true, meaningfulBoundary: true });
    expect(plan.next.configuration.manifestVersion).toBe("1.0.3");
    expect(plan.next.configuration.activeOptionIds).toContain(encumbranceId);
    expect(plan.snapshot.configuration.manifestVersion).toBe("1.0.2");
    const unsupported = fixture();
    unsupported.configuration.manifestVersion = "0.9.0";
    expect(() => planComplexityMigration(unsupported, "advanced", [], { gmApproved: true, meaningfulBoundary: true })).toThrow(/Unsupported source F28 manifest/);
  });

  it("requires GM approval and a meaningful campaign boundary before planning", () => {
    const live = fixture();
    expect(() => planComplexityMigration(live, "standard", [], { gmApproved: false, meaningfulBoundary: true })).toThrow(/GM approval/);
    expect(() => planComplexityMigration(live, "standard", [], { gmApproved: true, meaningfulBoundary: false })).toThrow(/meaningful campaign boundary/);
    expect(live.configuration.preset).toBe("advanced");
  });

  it("preserves character, inventory, finance, clock, history and event provenance", () => {
    const live = fixture();
    const plan = planComplexityMigration(live, "standard", [], { gmApproved: true, meaningfulBoundary: true });
    expect(plan.next.character).toEqual(live.character);
    expect(plan.next.inventory).toEqual(live.inventory);
    expect(plan.next.finance).toEqual(live.finance);
    expect(plan.next.calendar).toEqual(live.calendar);
    expect(plan.next.worldHistory).toEqual(live.worldHistory);
    expect(plan.next.moduleEvents.map((event) => event.id)).toEqual(live.moduleEvents.map((event) => event.id));
    expect(plan.next.configurationHistory).toHaveLength(1);
  });

  it("suspends pending events for disabled modules without deleting payload, visibility or causality", () => {
    const plan = planComplexityMigration(fixture(), "standard", [], { gmApproved: true, meaningfulBoundary: true });
    expect(plan.disabledOptionIds).toEqual([encumbranceId]);
    expect(plan.suspendedEventIds).toEqual(["event-future", "event-overdue", "event-invalid"]);
    for (const event of plan.next.moduleEvents) {
      expect(event.status).toBe("suspended");
      expect(event.visibility).toBe("gm");
      expect(event.payload).toEqual({ effect: "maintenance-review" });
      expect(event.causalIds).toEqual(["event-root"]);
      expect(event.suspendedAtDay).toBe(12);
      expect(event.suspendedByRevision).toBe(4);
    }
  });

  it("does not automatically resume events when the owning module is enabled again", () => {
    const disabled = planComplexityMigration(fixture(), "standard", [], { gmApproved: true, meaningfulBoundary: true }).next;
    const reenabled = planComplexityMigration(disabled, "advanced", [], { gmApproved: true, meaningfulBoundary: true }).next;
    expect(reenabled.configuration.activeOptionIds).toContain(encumbranceId);
    expect(reenabled.moduleEvents.every((event) => event.status === "suspended")).toBe(true);
  });

  it("requires explicit recovery approval and resumes only future events with valid prerequisites", () => {
    const disabled = planComplexityMigration(fixture(), "standard", [], { gmApproved: true, meaningfulBoundary: true }).next;
    const active = planComplexityMigration(disabled, "advanced", [], { gmApproved: true, meaningfulBoundary: true }).next;
    expect(() => recoverConfigurationModuleEvent(active, "event-future", "recover-1", { gmApproved: false, prerequisitesValid: true })).toThrow(/approval/);
    const future = recoverConfigurationModuleEvent(active, "event-future", "recover-1", { gmApproved: true, prerequisitesValid: true });
    expect(future.campaign.moduleEvents.find((event) => event.id === "event-future")?.status).toBe("scheduled");
    const overdue = recoverConfigurationModuleEvent(future.campaign, "event-overdue", "recover-2", { gmApproved: true, prerequisitesValid: true });
    expect(overdue.campaign.moduleEvents.find((event) => event.id === "event-overdue")?.status).toBe("review-required");
    const invalid = recoverConfigurationModuleEvent(overdue.campaign, "event-invalid", "recover-3", { gmApproved: true, prerequisitesValid: false });
    expect(invalid.campaign.moduleEvents.find((event) => event.id === "event-invalid")?.status).toBe("review-required");
  });

  it("recovery command IDs are idempotent and do not replay event effects", () => {
    const disabled = planComplexityMigration(fixture(), "standard", [], { gmApproved: true, meaningfulBoundary: true }).next;
    const active = planComplexityMigration(disabled, "advanced", [], { gmApproved: true, meaningfulBoundary: true }).next;
    const once = recoverConfigurationModuleEvent(active, "event-future", "recover-idempotent", { gmApproved: true, prerequisitesValid: true });
    const replay = recoverConfigurationModuleEvent(once.campaign, "event-future", "recover-idempotent", { gmApproved: true, prerequisitesValid: true });
    expect(replay.replay).toBe(true);
    expect(replay.campaign).toEqual(once.campaign);
  });

  it("failed persistence leaves the live campaign untouched and the snapshot can restore the prior state", () => {
    const live = fixture();
    const before = structuredClone(live);
    const plan = planComplexityMigration(live, "standard", [], { gmApproved: true, meaningfulBoundary: true });
    const persist = (ok: boolean) => { if (!ok) throw new Error("persist failed"); return plan.next; };
    expect(() => persist(false)).toThrow(/persist failed/);
    expect(live).toEqual(before);
    expect(persist(true).configuration.preset).toBe("standard");
    expect(plan.snapshot).toEqual(before);
  });

  it("rejects scheduling on disabled modules and duplicate event IDs", () => {
    const live = fixture();
    const disabled = planComplexityMigration(live, "standard", [], { gmApproved: true, meaningfulBoundary: true }).next;
    const event = { id: "new-event", optionId: encumbranceId, dueDay: 16, status: "scheduled" as const, visibility: "gm" as const, payload: {}, causalIds: [] };
    expect(() => scheduleConfigurationModuleEvent(disabled, event)).toThrow(/disabled module/);
    const active = planComplexityMigration(disabled, "advanced", [], { gmApproved: true, meaningfulBoundary: true }).next;
    const scheduled = scheduleConfigurationModuleEvent(active, event);
    expect(scheduled.moduleEvents.some((item) => item.id === "new-event")).toBe(true);
    expect(() => scheduleConfigurationModuleEvent(scheduled, event)).toThrow(/unique/);
  });
});
