import {
  F28_MANIFEST_VERSION,
  isSupportedF28ManifestVersion,
  resolveComplexityConfiguration,
  type ComplexityPresetId,
  type ComplexityResolutionContext,
} from "@blackbox/rules";

export type ModuleEventStatus = "scheduled" | "suspended" | "review-required" | "blocked" | "completed" | "cancelled";
export interface ConfigurationModuleEvent {
  id: string;
  optionId: string;
  dueDay: number;
  status: ModuleEventStatus;
  visibility: "gm" | "players";
  payload: Record<string, unknown>;
  causalIds: string[];
  suspendedAtDay?: number;
  suspendedByRevision?: number;
  recoveredByCommand?: string;
}
export interface CampaignConfigurationState {
  preset: ComplexityPresetId;
  manifestVersion: string;
  activeOptionIds: string[];
  revision: number;
}
export interface ConfigurationHistoryEntry {
  id: string;
  kind: "preset-migration" | "module-event-recovery";
  fromPreset?: ComplexityPresetId;
  toPreset?: ComplexityPresetId;
  manifestVersion: string;
  revision: number;
  day: number;
  disabledOptionIds?: string[];
  suspendedEventIds?: string[];
  eventId?: string;
  eventDisposition?: "scheduled" | "review-required";
  commandId?: string;
  snapshotAt?: number;
}
export interface ConfigurationCampaignState {
  id: string;
  calendar: { day: number; date?: string };
  configuration: CampaignConfigurationState;
  configurationHistory: ConfigurationHistoryEntry[];
  moduleEvents: ConfigurationModuleEvent[];
  recoveryCommands: string[];
  character?: unknown;
  inventory?: unknown;
  finance?: unknown;
  worldHistory?: unknown;
  clockHistory?: unknown;
}
export interface ConfigurationMigrationApproval extends ComplexityResolutionContext {
  gmApproved: boolean;
  meaningfulBoundary: boolean;
}
export interface ConfigurationMigrationPlan<T extends ConfigurationCampaignState> {
  snapshot: T;
  next: T;
  disabledOptionIds: string[];
  suspendedEventIds: string[];
}

const clone = <T>(value: T): T => structuredClone(value);

/** Pure migration planner. It never mutates the supplied campaign or performs persistence. */
export function planComplexityMigration<T extends ConfigurationCampaignState>(
  campaign: T,
  nextPreset: ComplexityPresetId,
  customOptionIds: readonly string[] = [],
  approval: ConfigurationMigrationApproval,
): ConfigurationMigrationPlan<T> {
  if (!approval.gmApproved) throw new Error("Explicit GM approval is required.");
  if (!approval.meaningfulBoundary) throw new Error("A meaningful campaign boundary is required.");
  if (!isSupportedF28ManifestVersion(campaign.configuration.manifestVersion)) throw new Error("Unsupported source F28 manifest version; campaign must be restored from a compatible backup.");

  const resolution = resolveComplexityConfiguration(nextPreset, customOptionIds, approval);
  const nextActive = resolution.activeOptionIds;
  const disabledOptionIds = campaign.configuration.activeOptionIds.filter((id) => !nextActive.includes(id));
  const nextRevision = campaign.configuration.revision + 1;
  const suspendedEventIds: string[] = [];
  const next = clone(campaign);

  next.moduleEvents = next.moduleEvents.map((event) => {
    if (disabledOptionIds.includes(event.optionId) && event.status === "scheduled") {
      suspendedEventIds.push(event.id);
      return {
        ...event,
        status: "suspended",
        suspendedAtDay: campaign.calendar.day,
        suspendedByRevision: nextRevision,
      };
    }
    return event;
  });
  next.configuration = {
    preset: nextPreset,
    manifestVersion: F28_MANIFEST_VERSION,
    activeOptionIds: nextActive,
    revision: nextRevision,
  };
  next.configurationHistory = [
    ...campaign.configurationHistory,
    {
      id: `F28-MIG-${campaign.id}-${nextRevision}`,
      kind: "preset-migration",
      fromPreset: campaign.configuration.preset,
      toPreset: nextPreset,
      manifestVersion: resolution.manifestVersion,
      revision: nextRevision,
      day: campaign.calendar.day,
      disabledOptionIds,
      suspendedEventIds,
    },
  ];
  return { snapshot: clone(campaign), next, disabledOptionIds, suspendedEventIds };
}

/** Queue a future effect only while its owning module is active. */
export function scheduleConfigurationModuleEvent<T extends ConfigurationCampaignState>(
  campaign: T,
  event: ConfigurationModuleEvent,
): T {
  if (!campaign.configuration.activeOptionIds.includes(event.optionId)) {
    throw new Error(`Cannot schedule an event for a disabled module: ${event.optionId}`);
  }
  if (!event.id.trim() || campaign.moduleEvents.some((item) => item.id === event.id)) {
    throw new Error("Module event ID must be unique and nonblank.");
  }
  if (!Number.isSafeInteger(event.dueDay) || event.dueDay < campaign.calendar.day) {
    throw new Error("Module event due day must be a valid current or future campaign day.");
  }
  const next = clone(campaign);
  next.moduleEvents = [...next.moduleEvents, { ...event, status: "scheduled" }];
  return next;
}

/**
 * Recover one suspended event after explicit GM review.
 * Future valid events may return to the queue; overdue or invalid events require
 * a separate adjudication and are never automatically caught up or replayed.
 */
export function recoverConfigurationModuleEvent<T extends ConfigurationCampaignState>(
  campaign: T,
  eventId: string,
  commandId: string,
  approval: { gmApproved: boolean; prerequisitesValid: boolean },
): { campaign: T; replay: boolean } {
  if (!approval.gmApproved) throw new Error("Explicit GM recovery approval is required.");
  if (!commandId.trim()) throw new Error("Recovery command ID is required.");
  if (campaign.recoveryCommands.includes(commandId)) return { campaign, replay: true };

  const event = campaign.moduleEvents.find((item) => item.id === eventId);
  if (!event) throw new Error("Suspended module event not found.");
  if (event.status !== "suspended") throw new Error("Only suspended events can be recovered.");
  if (!campaign.configuration.activeOptionIds.includes(event.optionId)) {
    throw new Error("The event's owning module is not active.");
  }

  const disposition = !approval.prerequisitesValid || event.dueDay <= campaign.calendar.day
    ? "review-required"
    : "scheduled";
  const next = clone(campaign);
  next.moduleEvents = next.moduleEvents.map((item) => item.id === eventId
    ? { ...item, status: disposition, recoveredByCommand: commandId }
    : item);
  next.recoveryCommands = [...campaign.recoveryCommands, commandId];
  next.configurationHistory = [
    ...campaign.configurationHistory,
    {
      id: `F28-REC-${campaign.id}-${commandId}`,
      kind: "module-event-recovery",
      manifestVersion: campaign.configuration.manifestVersion,
      revision: campaign.configuration.revision,
      day: campaign.calendar.day,
      eventId,
      eventDisposition: disposition,
      commandId,
    },
  ];
  return { campaign: next, replay: false };
}
