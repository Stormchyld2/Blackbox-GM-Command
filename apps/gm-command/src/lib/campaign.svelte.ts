/**
 * The campaign: one record, saved on this device only. The Campaign tab edits
 * it in full; the GM Screen's modals and pinned columns are windows onto the
 * same data. Export and import use a plain JSON file, and the current campaign
 * is backed up locally before an import replaces it.
 */
import { TIERS as RESOURCE_TIERS, type Tier } from "@blackbox/engines";
import type { CampaignFile } from "@blackbox/sheet-ui";
import { F28_CONFIGURATION_OPTIONS, F28_MANIFEST_VERSION, assertOptionalRuleSwitchesAllowed, isSupportedF28ManifestVersion, parseOptionalRuleSwitches, resolveComplexityConfiguration, validateOptionalRuleManifestDependencies, type ComplexityPresetId, type OptionalRuleSwitches } from "@blackbox/rules";
import { imageIds } from "./handoutImages";
import { STANDING_MAX, STANDING_MIN, STANDING_START, STANDING_STEPS, isValidStanding, moveStanding, type StandingTier } from "@blackbox/engines";
import { COLLECTIONS, COLLECTION_BY_KEY, blankItem, normalizeItem, type CollectionKey, type Item } from "./collections";
import { isEra, type EraId } from "./era";
import { defaultMissionSettings, emptyLedger, normalizeLedger, normalizeMail, normalizeMissionSettings, type FinanceLedger, type MailMessage, type MissionSettings } from "@blackbox/engines";
import { reconcileMarketplaceStock, reconcileCommerceInventory, migrateLegacyInventory, type LegacyInventoryRow, applyInventoryTrade, type InventoryTrade, emptyInventory, validateInventory, applyInventoryCommand, type InventoryLedger, type InventoryCommand } from "@blackbox/engines";
import { readJson, writeJson } from "./storage";
import { planComplexityMigration, recoverConfigurationModuleEvent, scheduleConfigurationModuleEvent, type CampaignConfigurationState, type ConfigurationHistoryEntry, type ConfigurationModuleEvent } from "@blackbox/engines";

export const CAMPAIGN_KEY = "blackbox-gm-command:campaign";
export const BACKUPS_KEY = "blackbox-gm-command:campaign-backups";
export const BACKUPS_KEPT = 10;
export const SCHEMA_VERSION = 5;

export interface Combatant {
  id: string;
  name: string;
  kind: "pc" | "npc";
  dex: number;
  per: number;
  /** The Initiative stat, floor((DEX+PER)/2). */
  initiative: number;
  /** The one D20 rolled for this encounter (F11 4.1); 0 = not rolled yet. */
  d20: number;
  aware: boolean;
  /** Surprised at encounter start (F11 4.2): no main, move or reaction in round 1. */
  surprised: boolean;
  /** Unable to act: skips their turn (F11 4.4). */
  unable: boolean;
  /** Delaying: has not acted yet this round (F11 4.3). */
  delaying: boolean;
  /** Delayed: sits directly behind this participant's slot (F11 4.3), or "". */
  after: string;
  /** Readied response and its trigger (F11 4.3), or "". */
  readied: string;
  /** First round this participant acts (joiners, F11 4.4). */
  firstRound: number;
  band: string;
  main: boolean;
  move: boolean;
  reaction: boolean;
  hp: number;
  maxHp: number;
  armor: number;
  note: string;
}
export interface Encounter {
  id: string;
  name: string;
  round: number;
  /** Combatant whose turn it is, or "". */
  turnId: string;
  /** Quick option (F11 4.1): the Initiative stat is the score, nothing rolled. */
  quick: boolean;
  notes: string;
  combatants: Combatant[];
  /** planning: set up, nobody has acted. active: combat is running. ended: the GM ended it (can be resumed). */
  status: EncounterStatus;
}
export type EncounterStatus = "planning" | "active" | "ended";

export interface StandingEvent {
  /** Event ID: unique, so one event moves a standing once. */
  id: string;
  tier: StandingTier;
  direction: 1 | -1;
  from: number;
  to: number;
  source: string;
  date: string;
  note: string;
}
/** A faction's standing toward ONE named audience (F16, F23). */
export interface Standing {
  id: string;
  /** The audience's name. When `audienceFactionId` is set this is a snapshot of that faction's name. */
  audience: string;
  /** Faction-to-faction standing (F23): the id of the faction that is the audience, or "" for any other audience. */
  audienceFactionId: string;
  scope: string;
  verified: "Verified" | "Rumor";
  visibility: "gm" | "players";
  value: number;
  events: StandingEvent[];
}
export interface Faction {
  id: string;
  name: string;
  goal: string;
  clock: string;
  clockSteps: number;
  clockTarget: number;
  visibility: "gm" | "players";
  notes: string;
  standings: Standing[];
}

export interface Campaign extends Record<CollectionKey, Item[]> {
  /** Stable id, so a shared campaign file says which campaign a character was built under. */
  id: string;
  name: string;
  /** F07.8 resource tier, shared with players in the campaign file. Ordinary is the occupation's kit. */
  resourceTier: Tier;
  era: EraId;
  eraLabel: string;
  startDate: string;
  location: string;
  premise: string;
  optionalRules: string;
  /** Optional rule switches (rule id to choice id); empty means every default. Shared in the campaign file. */
  optionalRuleSwitches: OptionalRuleSwitches;
  /** Version-pinned F28 complexity profile and approved active module IDs. */
  configuration: CampaignConfigurationState;
  /** Append-only configuration migration and module-event recovery audit. */
  configurationHistory: ConfigurationHistoryEntry[];
  /** Future effects owned by optional modules; F24 owns scheduling and recovery boundaries. */
  moduleEvents: ConfigurationModuleEvent[];
  /** Idempotency keys for explicit module-event recovery commands. */
  recoveryCommands: string[];
  /** The GM's in-world date and day count. F11 owns elapsed time; this only records it. */
  calendar: { date: string; day: number };
  encounters: Encounter[];
  factions: Faction[];
  /** Cindrix Financial ledger (F18B): agreements, payments and repossessions of THIS campaign only. Added in schema 3; older saves start empty. */
  finance: FinanceLedger;
  /** F17 authoritative campaign inventory; not included in player campaign exports. */
  inventory: InventoryLedger;
  /** Weekly job generator settings (F26 default: two jobs per in-game week). Added after schema 3; older saves get the defaults. */
  missionSettings: MissionSettings;
  /** The mailbox (docs/BLACKBOX-OS-MAILBOX.md): every message sent to the GM, between characters, or by the GM. */
  mail: MailMessage[];
  /** When "hold" is on, messages between characters wait for the GM to release them. Off by default. */
  mailSettings: { hold: boolean };
}

const uid = () => Math.random().toString(36).slice(2, 10);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const int = (v: unknown, min: number, max: number, fallback = 0) =>
  typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.floor(v))) : fallback;

export function emptyCampaign(): Campaign {
  const c = {
    name: "",
    id: uid(),
    resourceTier: "ordinary" as Tier,
    era: "core" as EraId,
    eraLabel: "",
    startDate: "",
    location: "",
    premise: "",
    optionalRules: "",
    optionalRuleSwitches: {} as OptionalRuleSwitches,
    configuration: { preset: "standard", manifestVersion: F28_MANIFEST_VERSION, activeOptionIds: [], revision: 0 },
    configurationHistory: [],
    moduleEvents: [],
    recoveryCommands: [],
    calendar: { date: "", day: 1 },
    encounters: [] as Encounter[],
    factions: [] as Faction[],
  } as unknown as Campaign;
  c.finance = emptyLedger(c.id);
  c.inventory = emptyInventory(c.id);
  c.missionSettings = defaultMissionSettings();
  c.mail = [];
  c.mailSettings = { hold: false };
  for (const spec of COLLECTIONS) c[spec.key] = [];
  return c;
}

export function blankCombatant(seed: Partial<Combatant> = {}): Combatant {
  return { id: uid(), name: "", kind: "npc", dex: 0, per: 0, initiative: 0, d20: 0, aware: true, surprised: false, unable: false, delaying: false, after: "", readied: "", firstRound: 1, band: "", main: false, move: false, reaction: false, hp: 0, maxHp: 0, armor: 0, note: "", ...seed };
}

function normalizeCombatant(raw: unknown): Combatant {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    id: str(r.id) || uid(),
    name: str(r.name),
    kind: r.kind === "pc" ? "pc" : "npc",
    dex: int(r.dex, 0, 100),
    per: int(r.per, 0, 100),
    initiative: int(r.initiative, 0, 100),
    d20: int(r.d20, 0, 20),
    aware: r.aware !== false,
    surprised: r.surprised === true,
    unable: r.unable === true,
    delaying: r.delaying === true,
    after: str(r.after),
    readied: str(r.readied),
    firstRound: int(r.firstRound, 1, 9999, 1),
    band: str(r.band),
    main: r.main === true,
    move: r.move === true,
    reaction: r.reaction === true,
    hp: int(r.hp, 0, 99),
    maxHp: int(r.maxHp, 0, 99),
    armor: int(r.armor, 0, 3),
    note: str(r.note),
  };
}

function normalizeEncounter(raw: unknown): Encounter {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const combatants = (Array.isArray(r.combatants) ? r.combatants : []).map(normalizeCombatant);
  const turnId = str(r.turnId);
  return {
    id: str(r.id) || uid(),
    name: str(r.name),
    round: int(r.round, 1, 9999, 1),
    turnId: combatants.some((c) => c.id === turnId) ? turnId : "",
    // Encounters saved before the D20 rule keep the order they had (the stat is the score).
    quick: r.quick === undefined ? combatants.length > 0 : r.quick === true,
    notes: str(r.notes),
    combatants,
    // Encounters saved before the status existed: running if a round or turn had started.
    status: r.status === "planning" || r.status === "active" || r.status === "ended" ? r.status : (int(r.round, 1, 9999, 1) > 1 || turnId !== "" ? "active" : "planning"),
  };
}

const vis = (v: unknown): "gm" | "players" => (v === "players" ? "players" : "gm");
const TIERS = Object.keys(STANDING_STEPS) as StandingTier[];

function normalizeStanding(raw: unknown): Standing {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const events = (Array.isArray(r.events) ? r.events : []).map((e): StandingEvent => {
    const x = (e && typeof e === "object" ? e : {}) as Record<string, unknown>;
    return {
      id: str(x.id) || uid(),
      tier: TIERS.includes(x.tier as StandingTier) ? (x.tier as StandingTier) : "minor",
      direction: x.direction === -1 ? -1 : 1,
      from: int(x.from, STANDING_MIN, STANDING_MAX, STANDING_START),
      to: int(x.to, STANDING_MIN, STANDING_MAX, STANDING_START),
      source: str(x.source),
      date: str(x.date),
      note: str(x.note),
    };
  });
  return {
    id: str(r.id) || uid(),
    audience: str(r.audience),
    audienceFactionId: str(r.audienceFactionId),
    scope: str(r.scope),
    verified: r.verified === "Rumor" ? "Rumor" : "Verified",
    visibility: vis(r.visibility),
    value: int(r.value, STANDING_MIN, STANDING_MAX, STANDING_START),
    events,
  };
}

function normalizeFaction(raw: unknown): Faction {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    id: str(r.id) || uid(),
    name: str(r.name),
    goal: str(r.goal),
    clock: str(r.clock),
    clockSteps: int(r.clockSteps, 0, 99),
    clockTarget: int(r.clockTarget, 0, 99),
    visibility: vis(r.visibility),
    notes: str(r.notes),
    standings: (Array.isArray(r.standings) ? r.standings : []).map(normalizeStanding),
  };
}

/** Accept anything saved or imported, keeping only known fields. */
export function normalizeCampaign(raw: unknown): Campaign {
  const base = emptyCampaign();
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Record<string, unknown>;
  const c: Campaign = {
    ...base,
    id: str(r.id) || base.id,
    resourceTier: RESOURCE_TIERS.includes(r.resourceTier as Tier) ? (r.resourceTier as Tier) : "ordinary",
    name: str(r.name),
    era: isEra(r.era) ? r.era : base.era,
    eraLabel: str(r.eraLabel),
    startDate: str(r.startDate),
    location: str(r.location),
    premise: str(r.premise),
    optionalRules: str(r.optionalRules),
    optionalRuleSwitches: (() => { const switches = assertOptionalRuleSwitchesAllowed(parseOptionalRuleSwitches(r.optionalRuleSwitches)); validateOptionalRuleManifestDependencies(switches); return switches; })(),
  };
  const cal = (r.calendar && typeof r.calendar === "object" ? r.calendar : {}) as Record<string, unknown>;
  c.calendar = { date: str(cal.date), day: int(cal.day, 1, 99999, 1) };
  for (const spec of COLLECTIONS) {
    const list = r[spec.key];
    c[spec.key] = Array.isArray(list) ? list.filter((o) => o && typeof o === "object").map((o) => normalizeItem(spec, o, uid)) : [];
  }
  c.factions = (Array.isArray(r.factions) ? r.factions : []).filter((o) => o && typeof o === "object").map(normalizeFaction);
  c.finance = normalizeLedger(r.finance, c.id);
  if (r.inventory === undefined) c.inventory = emptyInventory(c.id);
  else {
    const inventory = r.inventory as InventoryLedger;
    if (!validateInventory(inventory) || inventory.campaignId !== c.id) throw Error("Invalid campaign inventory. Original record protected.");
    c.inventory = inventory;
  }
  c.missionSettings = normalizeMissionSettings(r.missionSettings);
  c.mail = normalizeMail(r.mail);
  c.mailSettings = { hold: (r.mailSettings as { hold?: unknown } | undefined)?.hold === true };
  const rawConfiguration = (r.configuration && typeof r.configuration === "object" && !Array.isArray(r.configuration) ? r.configuration : {}) as Record<string, unknown>;
  const presetValue = typeof rawConfiguration.preset === "string" ? rawConfiguration.preset : (c.optionalRuleSwitches.complexity ?? "standard");
  const presetIds: ComplexityPresetId[] = ["quick-start", "casual", "standard", "advanced", "simulation", "custom"];
  if (!presetIds.includes(presetValue as ComplexityPresetId)) throw Error("Unknown F28 complexity preset. Original campaign protected.");
  const manifestVersion = typeof rawConfiguration.manifestVersion === "string" ? rawConfiguration.manifestVersion : F28_MANIFEST_VERSION;
  if (!isSupportedF28ManifestVersion(manifestVersion)) throw Error("Campaign uses an unsupported F28 manifest version. Update the app or migrate from a compatible build.");
  if (rawConfiguration.activeOptionIds !== undefined && (!Array.isArray(rawConfiguration.activeOptionIds) || rawConfiguration.activeOptionIds.some((x) => typeof x !== "string"))) throw Error("Invalid F28 module ID list. Original campaign protected.");
  const activeOptionIds = Array.isArray(rawConfiguration.activeOptionIds) ? rawConfiguration.activeOptionIds as string[] : [];
  const resolvedConfiguration = resolveComplexityConfiguration(presetValue as ComplexityPresetId, activeOptionIds, { accountingMode: typeof rawConfiguration.accountingMode === "string" ? rawConfiguration.accountingMode : undefined });
  if (presetValue !== "custom" && activeOptionIds.length && [...activeOptionIds].sort().join("|") !== [...resolvedConfiguration.activeOptionIds].sort().join("|")) {
    throw Error("Campaign complexity modules do not match the selected preset. Original campaign protected.");
  }
  c.configuration = {
    preset: presetValue as ComplexityPresetId,
    manifestVersion,
    activeOptionIds: resolvedConfiguration.activeOptionIds,
    revision: int(rawConfiguration.revision, 0, Number.MAX_SAFE_INTEGER),
  };
  const allowedModuleIds = new Set(F28_CONFIGURATION_OPTIONS.map((option) => option.id));
  const rawEvents = Array.isArray(r.moduleEvents) ? r.moduleEvents : [];
  if (rawEvents.length > 10000) throw Error("Invalid or oversized module event queue.");
  const seenModuleEventIds = new Set<string>();
  c.moduleEvents = rawEvents.map((value): ConfigurationModuleEvent => {
    const e = (value && typeof value === "object" && !Array.isArray(value) ? value : {}) as Record<string, unknown>;
    const id = str(e.id);
    const optionId = str(e.optionId);
    if (!id || seenModuleEventIds.has(id)) throw Error("Module event IDs must be unique and nonblank.");
    seenModuleEventIds.add(id);
    if (!allowedModuleIds.has(optionId)) throw Error("Module event references an unknown F28 option. Original campaign protected.");
    if (!Number.isSafeInteger(e.dueDay) || (e.dueDay as number) < 1) throw Error("Invalid module event due day. Original campaign protected.");
    const status = ["scheduled", "suspended", "review-required", "blocked", "completed", "cancelled"].includes(String(e.status)) ? e.status as ConfigurationModuleEvent["status"] : "blocked";
    if (e.payload !== undefined && (!e.payload || typeof e.payload !== "object" || Array.isArray(e.payload))) throw Error("Invalid module event payload. Original campaign protected.");
    if (e.causalIds !== undefined && (!Array.isArray(e.causalIds) || e.causalIds.some((x) => typeof x !== "string"))) throw Error("Invalid module event causality. Original campaign protected.");
    const payload = e.payload && typeof e.payload === "object" ? e.payload as Record<string, unknown> : {};
    return {
      id, optionId, dueDay: int(e.dueDay, 1, 999999, 1), status,
      visibility: e.visibility === "players" ? "players" : "gm",
      payload, causalIds: Array.isArray(e.causalIds) ? e.causalIds as string[] : [],
      ...(typeof e.suspendedAtDay === "number" ? { suspendedAtDay: int(e.suspendedAtDay, 1, 999999, 1) } : {}),
      ...(typeof e.suspendedByRevision === "number" ? { suspendedByRevision: int(e.suspendedByRevision, 0, Number.MAX_SAFE_INTEGER) } : {}),
      ...(typeof e.recoveredByCommand === "string" ? { recoveredByCommand: e.recoveredByCommand } : {}),
    };
  });
  c.configurationHistory = Array.isArray(r.configurationHistory)
    ? r.configurationHistory.slice(-10000).filter((x): x is ConfigurationHistoryEntry => !!x && typeof x === "object" && typeof (x as Record<string, unknown>).id === "string" && typeof (x as Record<string, unknown>).kind === "string")
    : [];
  c.recoveryCommands = Array.isArray(r.recoveryCommands)
    ? [...new Set(r.recoveryCommands.filter((x): x is string => typeof x === "string" && !!x.trim()))].slice(-10000)
    : [];
  c.encounters = (Array.isArray(r.encounters) ? r.encounters : []).filter((o) => o && typeof o === "object").map(normalizeEncounter);
  c.npcs = c.npcs.map(n => {
    const linked = c.factions.find(f => f.id === n.factionId);
    if (linked) return { ...n, faction: linked.name };
    const matches = c.factions.filter(f => f.name.trim() && f.name === n.faction);
    return { ...n, factionId: !n.factionId && matches.length === 1 ? matches[0].id : "", faction: String(n.faction ?? "") };
  });
  return c;
}

/** Parse an exported file. Throws a readable error when it is not one. */
export function parseCampaign(text: string): Campaign {
  return parseCampaignFile(text).campaign;
}
/** The campaign plus any handout images embedded in the file (see lib/handoutImages.ts). */
export function parseCampaignFile(text: string): { campaign: Campaign; images: unknown } {
  if (text.length > 256 * 1024 * 1024) throw new Error("Campaign file exceeds the size limit.");
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("That file is not a campaign file.");
  }
  const d = data as { app?: unknown; version?: unknown; campaign?: unknown; images?: unknown };
  if (!d || d.app !== "blackbox-gm-command" || !d.campaign) throw new Error("That file is not a Blackbox GM Command campaign.");
  if (d.version !== undefined && (typeof d.version !== "number" || !Number.isInteger(d.version) || d.version < 1 || d.version > SCHEMA_VERSION)) throw new Error("Unsupported campaign version. Open it with a compatible build.");
  if (typeof d.campaign !== "object" || Array.isArray(d.campaign)) throw new Error("Invalid campaign record.");
  const raw = d.campaign as Record<string, unknown>;
  const unique = (items: unknown, label: string): Record<string, unknown>[] => {
    if (items === undefined) return [];
    if (!Array.isArray(items) || items.length > 10000) throw new Error("Invalid or oversized " + label);
    const ids = new Set<string>();
    for (const item of items) {
      if (!item || typeof item !== "object" || Array.isArray(item)) throw new Error("Invalid " + label + " record");
      if (typeof item.id === "string" && item.id) {
        if (ids.has(item.id)) throw new Error("Duplicate ID in " + label);
        ids.add(item.id);
      }
    }
    return items;
  };
  for (const spec of COLLECTIONS) unique(raw[spec.key], spec.key);
  const eventIds = new Set<string>();
  for (const f of unique(raw.factions, "factions")) for (const s of unique(f.standings, "standings")) for (const e of unique(s.events, "standing events")) {
    if (typeof e.id === "string" && e.id) {
      if (eventIds.has(e.id)) throw new Error("Duplicate standing event ID");
      eventIds.add(e.id);
    }
  }
  for (const e of unique(raw.encounters, "encounters")) unique(e.combatants, "combatants");
  if (typeof d.version === "number" && d.version >= 4 && raw.inventory === undefined) throw Error("Campaign inventory missing.");
  return { campaign: normalizeCampaign(raw), images: d.images };
}

export const LEGACY_CAMPAIGN_KEY = CAMPAIGN_KEY + ":legacy-before-migration";
interface LocalCampaignEnvelope { schemaVersion: number; revision: number; updatedAt: string; campaign: Campaign }
function localRaw(): string | null { return localStorage.getItem(CAMPAIGN_KEY); }
function decodeLocal(raw: string | null): { campaign: Campaign; revision: number; legacy: boolean } {
  if (raw === null) return { campaign: normalizeCampaign(null), revision: 0, legacy: false };
  const data = JSON.parse(raw);
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Invalid local campaign record.");
  if (!Object.hasOwn(data, "schemaVersion")) {
    if (typeof data.id !== "string" || typeof data.name !== "string") throw new Error("Invalid legacy campaign. The original record is protected.");
    return { campaign: parseCampaignFile(JSON.stringify({app:"blackbox-gm-command",version:1,campaign:data})).campaign, revision: 0, legacy: true };
  }
  if (!Number.isInteger(data.schemaVersion) || data.schemaVersion < 1 || data.schemaVersion > SCHEMA_VERSION || !Number.isSafeInteger(data.revision) || data.revision < 1 || !data.campaign || typeof data.campaign !== "object") throw new Error("Unsupported or damaged local campaign. The original record is protected.");
  return { campaign: parseCampaignFile(JSON.stringify({app:"blackbox-gm-command",version:data.schemaVersion,campaign:data.campaign})).campaign, revision: data.revision, legacy: data.schemaVersion !== SCHEMA_VERSION };
}

export class CampaignStore {
  value = $state<Campaign>(normalizeCampaign(null));
  persistenceError = $state("");
  private baseline: string | null = null;
  private revision = 0;
  private legacy = false;
  private blocked = false;
  constructor() {
    this.loadLocal();
  }
  /** Explicitly discard unsaved edits and reopen the persisted record. */
  reloadFromDisk() {
    this.clearUndo();
    this.loadLocal();
    if (!this.blocked) this.saveFailed = false;
  }
  private loadLocal() {
    try {
      const raw = localRaw();
      const decoded = decodeLocal(raw);
      this.baseline = raw;
      this.revision = decoded.revision;
      this.legacy = decoded.legacy;
      this.value = decoded.campaign;
      this.blocked = false;
      this.persistenceError = "";
    } catch (e) {
      this.blocked = true;
      this.saveFailed = true;
      this.persistenceError = e instanceof Error ? e.message : "Local campaign cannot be opened.";
    }
  }
  /** Detect stale writers even if a storage event has not arrived. Never overwrite another window's record. */
  checkExternalChange(): boolean {
    try {
      if (this.blocked || localRaw() !== this.baseline) {
        this.saveFailed = true;
        this.persistenceError ||= "Campaign storage changed in another window. Export your edits, then reopen the app.";
        return false;
      }
      return true;
    } catch {
      this.saveFailed = true;
      this.persistenceError = "Campaign storage is unavailable.";
      return false;
    }
  }
  private persist(next: Campaign): boolean {
    if (!this.checkExternalChange()) return false;
    try {
      if (this.legacy && this.baseline !== null) {
        const old = localStorage.getItem(LEGACY_CAMPAIGN_KEY);
        if (old === null) localStorage.setItem(LEGACY_CAMPAIGN_KEY, this.baseline);
        if (localStorage.getItem(LEGACY_CAMPAIGN_KEY) !== this.baseline) throw new Error("Cannot verify the legacy migration backup.");
      }
      const envelope: LocalCampaignEnvelope = { schemaVersion: SCHEMA_VERSION, revision: this.revision + 1, updatedAt: new Date().toISOString(), campaign: next };
      if (!writeJson(CAMPAIGN_KEY, envelope)) throw new Error("Campaign save failed.");
      this.baseline = JSON.stringify(envelope);
      this.revision = envelope.revision;
      this.legacy = false;
      this.persistenceError = "";
      return true;
    } catch (e) {
      this.persistenceError = e instanceof Error ? e.message : "Campaign save failed.";
      return false;
    }
  }
  savedAt = $state<number | null>(null);
  saveFailed = $state(false);
  undoAvailable = $state(false);
  private undoAction: (() => void) | null = null;
  private undoTimer: ReturnType<typeof setTimeout> | undefined;
  private rememberRemoval(action: () => void) {
    clearTimeout(this.undoTimer);
    this.undoAction = action;
    this.undoAvailable = true;
    this.undoTimer = setTimeout(() => this.clearUndo(), 30000);
  }
  private clearUndo() {
    clearTimeout(this.undoTimer);
    this.undoAction = null;
    this.undoAvailable = false;
  }
  undoRemoval() {
    const action = this.undoAction;
    this.clearUndo();
    action?.();
  }
  removeHandoutImage(handoutId: string, imageId: string) {
    const item = this.value.handouts.find(h => h.id === handoutId);
    if (!item) return;
    const before = imageIds(item.images);
    if (!before.includes(imageId)) return;
    this.rememberRemoval(() => {
      const current = this.value.handouts.find(h => h.id === handoutId);
      if (current) this.edit("handouts", handoutId, { images: [...new Set([...imageIds(current.images), imageId])].join(",") });
    });
    this.edit("handouts", handoutId, { images: before.filter(id => id !== imageId).join(",") });
  }


  update(patch: Partial<Campaign>) {
    this.value = { ...this.value, ...patch };
    this.save();
  }

  /** Apply a versioned F28 preset at an explicitly approved campaign boundary. */
  applyComplexityChange(
    preset: ComplexityPresetId,
    selectedOptionIds: readonly string[] = [],
    approval: { gmApproved: boolean; meaningfulBoundary: boolean; allowProposedPlaytest?: boolean; tableAgreement?: boolean; accountingMode?: string } = { gmApproved: false, meaningfulBoundary: false },
  ): { ok: true; disabledOptionIds: string[]; suspendedEventIds: string[]; revision: number } | { ok: false; reason: string } {
    if (!this.checkExternalChange()) return { ok: false, reason: this.persistenceError || "campaign_changed" };
    let plan;
    try {
      plan = planComplexityMigration(JSON.parse(JSON.stringify(this.value)) as Campaign, preset, selectedOptionIds, approval);
    } catch (error) {
      return { ok: false, reason: error instanceof Error ? error.message : "configuration_invalid" };
    }
    if (!this.backup()) return { ok: false, reason: "prechange_backup_failed" };
    const snapshotAt = this.backups()[0]?.at;
    const configurationHistory = [...plan.next.configurationHistory];
    if (snapshotAt !== undefined && configurationHistory.length) {
      configurationHistory[configurationHistory.length - 1] = { ...configurationHistory[configurationHistory.length - 1], snapshotAt };
    }
    const next: Campaign = {
      ...plan.next,
      configurationHistory,
      optionalRuleSwitches: { ...this.value.optionalRuleSwitches, complexity: preset },
    };
    if (!this.persist(next)) return { ok: false, reason: this.persistenceError || "save_failed" };
    this.value = next;
    this.savedAt = Date.now();
    this.saveFailed = false;
    return { ok: true, disabledOptionIds: plan.disabledOptionIds, suspendedEventIds: plan.suspendedEventIds, revision: next.configuration.revision };
  }

  /** Queue one future effect only when its owning F28 module is active. */
  scheduleModuleEvent(event: ConfigurationModuleEvent): { ok: true } | { ok: false; reason: string } {
    try {
      const next = scheduleConfigurationModuleEvent(JSON.parse(JSON.stringify(this.value)) as Campaign, event);
      if (!this.persist(next)) return { ok: false, reason: this.persistenceError || "save_failed" };
      this.value = next;
      this.savedAt = Date.now();
      return { ok: true };
    } catch (error) {
      return { ok: false, reason: error instanceof Error ? error.message : "event_invalid" };
    }
  }

  /** Explicitly recover one suspended module event; command IDs make retries idempotent. */
  recoverModuleEvent(eventId: string, commandId: string, approval: { gmApproved: boolean; prerequisitesValid: boolean }): { ok: true; replay: boolean; status?: string } | { ok: false; reason: string } {
    let result;
    try {
      result = recoverConfigurationModuleEvent(JSON.parse(JSON.stringify(this.value)) as Campaign, eventId, commandId, approval);
    } catch (error) {
      return { ok: false, reason: error instanceof Error ? error.message : "recovery_invalid" };
    }
    if (result.replay) return { ok: true, replay: true };
    if (!this.backup()) return { ok: false, reason: "pre-recovery backup failed" };
    const snapshotAt = this.backups()[0]?.at;
    const nextHistory = [...result.campaign.configurationHistory];
    if (snapshotAt !== undefined && nextHistory.length) nextHistory[nextHistory.length - 1] = { ...nextHistory[nextHistory.length - 1], snapshotAt };
    const next = { ...result.campaign, configurationHistory: nextHistory };
    if (!this.persist(next)) return { ok: false, reason: this.persistenceError || "save_failed" };
    this.value = next;
    this.savedAt = Date.now();
    return { ok: true, replay: false, status: next.moduleEvents.find((event) => event.id === eventId)?.status };
  }

  // ---- generic collections --------------------------------------------------
  add(key: CollectionKey, seed: Partial<Item> = {}): string {
    const spec = COLLECTION_BY_KEY[key];
    const n = this.value[key].length + 1;
    const defaults: Partial<Item> =
      key === "sessions" ? { title: `Session ${n}`, date: new Date().toISOString().slice(0, 10) } : {};
    const item = blankItem(spec, uid(), { ...defaults, ...seed });
    this.update({ [key]: [...this.value[key], item] } as Partial<Campaign>);
    return item.id;
  }
  edit(key: CollectionKey, id: string, patch: Partial<Item>) {
    const spec = COLLECTION_BY_KEY[key];
    this.update({
      [key]: this.value[key].map((i) => (i.id === id ? { ...i, ...(spec.onEdit ? spec.onEdit(i, patch) : patch) } : i)),
    } as Partial<Campaign>);
  }
  remove(key: CollectionKey, id: string) {
    const item = this.value[key].find(i => i.id === id);
    if (!item) return;
    const snapshot = { ...item };
    this.rememberRemoval(() => {
      if (!this.value[key].some(i => i.id === id)) this.update({ [key]: [...this.value[key], snapshot] } as Partial<Campaign>);
    });
    // Keep image blobs: active records and backups may still reference them.
    this.update({ [key]: this.value[key].filter((i) => i.id !== id) } as Partial<Campaign>);
  }

  // ---- encounters -----------------------------------------------------------
  addEncounter(): string {
    const e = normalizeEncounter({ name: `Encounter ${this.value.encounters.length + 1}` });
    this.update({ encounters: [...this.value.encounters, e] });
    return e.id;
  }
  editEncounter(id: string, patch: Partial<Encounter>) {
    this.update({ encounters: this.value.encounters.map((e) => (e.id === id ? { ...e, ...patch } : e)) });
  }
  removeEncounter(id: string) {
    const e = this.value.encounters.find(x => x.id === id);
    if (!e) return;
    const snapshot = $state.snapshot(e);
    this.rememberRemoval(() => { if (!this.value.encounters.some(x => x.id === id)) this.update({ encounters: [...this.value.encounters, snapshot] }); });
    this.update({ encounters: this.value.encounters.filter((e) => e.id !== id) });
  }
  addCombatant(encounterId: string, seed: Partial<Combatant> = {}): string {
    const c = blankCombatant(seed);
    const e = this.value.encounters.find((x) => x.id === encounterId);
    if (e) this.editEncounter(encounterId, { combatants: [...e.combatants, c] });
    return c.id;
  }
  editCombatant(encounterId: string, id: string, patch: Partial<Combatant>) {
    const e = this.value.encounters.find((x) => x.id === encounterId);
    if (e) this.editEncounter(encounterId, { combatants: e.combatants.map((c) => (c.id === id ? { ...c, ...patch } : c)) });
  }
  removeCombatant(encounterId: string, id: string) {
    const e = this.value.encounters.find((x) => x.id === encounterId);
    const removed = e?.combatants.find(c => c.id === id);
    if (e && removed) this.rememberRemoval(() => {
      const current = this.value.encounters.find(x => x.id === encounterId);
      if (current && !current.combatants.some(c => c.id === id)) this.editEncounter(encounterId, { combatants: [...current.combatants, removed] });
    });
    if (e) this.editEncounter(encounterId, { combatants: e.combatants.filter((c) => c.id !== id), turnId: e.turnId === id ? "" : e.turnId });
  }

  // ---- factions and standing ------------------------------------------------
  addFaction(): string {
    const f = normalizeFaction({ name: "" });
    this.update({ factions: [...this.value.factions, f] });
    return f.id;
  }
  editFaction(id: string, patch: Partial<Omit<Faction, "standings">>) {
    this.update({
      ...(typeof patch.name === "string" ? { npcs: this.value.npcs.map(n => n.factionId === id ? { ...n, faction: patch.name! } : n) } : {}),
      factions: this.value.factions.map((f) => {
        if (f.id !== id) return f;
        const next = { ...f, ...patch };
        // A progress clock never goes past its target (F23).
        if (next.clockTarget > 0 && next.clockSteps > next.clockTarget) next.clockSteps = next.clockTarget;
        return next;
      }),
    });
  }
  removeFaction(id: string) {
    const removed = this.value.factions.find(f => f.id === id);
    if (!removed) return;
    const snapshot = $state.snapshot(removed);
    const linkedNpcs = this.value.npcs.filter(n => n.factionId === id).map(n => n.id);
    const linked = this.value.factions.flatMap(f => f.standings.filter(s => s.audienceFactionId === id).map(s => ({ factionId: f.id, standingId: s.id })));
    this.rememberRemoval(() => {
      if (this.value.factions.some(f => f.id === id)) return;
      this.update({ npcs: this.value.npcs.map(n => linkedNpcs.includes(n.id) && !n.factionId && n.faction === snapshot.name ? { ...n, factionId: id } : n), factions: [...this.value.factions, snapshot].map(f => ({ ...f, standings: f.standings.map(s => linked.some(l => l.factionId === f.id && l.standingId === s.id) && !s.audienceFactionId ? { ...s, audienceFactionId: id } : s) })) });
    });
    // A standing toward a removed faction keeps its audience name but stops pointing at the faction.
    this.update({
      npcs: this.value.npcs.map(n => n.factionId === id ? { ...n, factionId: "" } : n),
      factions: this.value.factions
        .filter((f) => f.id !== id)
        .map((f) => (f.standings.some((s) => s.audienceFactionId === id) ? { ...f, standings: f.standings.map((s) => (s.audienceFactionId === id ? { ...s, audienceFactionId: "" } : s)) } : f)),
    });
  }
  /** The audience as shown: another faction's current name when linked, else the typed audience. */
  audienceName(s: Standing): string {
    const linked = s.audienceFactionId ? this.value.factions.find((f) => f.id === s.audienceFactionId) : undefined;
    return linked ? linked.name.trim() || "Unnamed faction" : s.audience;
  }
  /** Aim a standing at another faction (or back at a typed audience with "" ). A faction cannot hold a standing toward itself. */
  setAudienceFaction(factionId: string, standingId: string, targetId: string): string | null {
    if (targetId === factionId) return "A faction cannot hold a standing toward itself.";
    const target = targetId ? this.value.factions.find((f) => f.id === targetId) : undefined;
    if (targetId && !target) return "That faction no longer exists.";
    this.mapStanding(factionId, standingId, (s) => ({
      ...s,
      audienceFactionId: targetId,
      audience: target ? target.name.trim() || "Unnamed faction" : s.audience,
      // Faction-to-faction standing is GM-only unless observable (F23): linking defaults it to GM-only.
      visibility: target ? "gm" : s.visibility,
    }));
    return null;
  }
  addStanding(factionId: string): string {
    const st = normalizeStanding({});
    this.update({ factions: this.value.factions.map((f) => (f.id === factionId ? { ...f, standings: [...f.standings, st] } : f)) });
    return st.id;
  }
  /** Audience, scope and visibility are editable. The value is not: only an evidenced event moves it. */
  editStanding(factionId: string, id: string, patch: Partial<Pick<Standing, "audience" | "scope" | "verified" | "visibility">>) {
    this.mapStanding(factionId, id, (s) => ({ ...s, ...patch }));
  }
  removeStanding(factionId: string, id: string) {
    const removed = this.value.factions.find(f => f.id === factionId)?.standings.find(s => s.id === id);
    if (!removed) return;
    const snapshot = $state.snapshot(removed);
    this.rememberRemoval(() => this.update({ factions: this.value.factions.map(f => f.id === factionId && !f.standings.some(s => s.id === id) ? { ...f, standings: [...f.standings, snapshot] } : f) }));
    this.update({ factions: this.value.factions.map((f) => (f.id === factionId ? { ...f, standings: f.standings.filter((s) => s.id !== id) } : f)) });
  }
  /** Has this event ID been used anywhere? One event moves a standing once. */
  eventIdUsed(eventId: string): boolean {
    return this.value.factions.some((f) => f.standings.some((s) => s.events.some((e) => e.id === eventId)));
  }
  nextEventId(): string {
    let n = this.value.factions.reduce((sum, f) => sum + f.standings.reduce((m, s) => m + s.events.length, 0), 0) + 1;
    while (this.eventIdUsed(`S-${n}`)) n++;
    return `S-${n}`;
  }
  /** Record one evidenced event and move the standing. Returns an error message, or null on success. */
  recordStandingEvent(factionId: string, standingId: string, e: Omit<StandingEvent, "from" | "to">): string | null {
    const faction = this.value.factions.find((f) => f.id === factionId);
    const st = faction?.standings.find((s) => s.id === standingId);
    if (!st) return "That standing no longer exists.";
    if (!isValidStanding(this.audienceName(st))) return "Name the audience first. A standing with no audience is invalid (F16).";
    if (!e.source.trim()) return "An event needs its evidence: enter the source.";
    const id = e.id.trim();
    if (!id) return "Give the event an ID.";
    if (this.eventIdUsed(id)) return `Event ${id} was already recorded. One event moves a standing once.`;
    const to = moveStanding(st.value, e.tier, e.direction);
    this.mapStanding(factionId, standingId, (s) => ({ ...s, value: to, events: [...s.events, { ...e, id, from: st.value, to }] }));
    return null;
  }
  /** Undo the most recent event on a standing (a correction, not a rules move). */
  undoStandingEvent(factionId: string, standingId: string) {
    this.mapStanding(factionId, standingId, (s) => {
      const last = s.events[s.events.length - 1];
      return last ? { ...s, value: last.from, events: s.events.slice(0, -1) } : s;
    });
  }
  private mapStanding(factionId: string, id: string, f: (s: Standing) => Standing) {
    this.update({
      factions: this.value.factions.map((fac) => (fac.id === factionId ? { ...fac, standings: fac.standings.map((s) => (s.id === id ? f(s) : s)) } : fac)),
    });
  }

  // ---- whole campaign -------------------------------------------------------
  /** Replace the campaign, first backing up the current one on this device. */
  replace(raw: unknown, { backup = false }: { backup?: boolean } = {}) {
    if (!this.checkExternalChange()) throw new Error(this.persistenceError);
    if (backup && !this.backup()) throw new Error("Backup failed. The current campaign was not replaced. Export it first.");
    const next = normalizeCampaign(raw);
    if (!this.persist(next)) {
      this.saveFailed = true;
      throw new Error("Could not save replacement. The current campaign was not replaced.");
    }
    this.clearUndo();
    this.value = next;
    this.saveFailed = false;
    this.savedAt = Date.now();
  }
  clear() {
    this.replace(null);
  }
  backups(): { at: number; name: string; campaign: Campaign }[] {
    return readJson<{ at: number; name: string; campaign: Campaign }[]>(BACKUPS_KEY) ?? [];
  }
  backup() {
    const list = [{ at: Date.now(), name: this.value.name || "Unnamed campaign", campaign: this.value }, ...this.backups()].slice(0, BACKUPS_KEPT);
    return writeJson(BACKUPS_KEY, list);
  }
  /** Restore a backup (by its timestamp). The current campaign is backed up first, so a restore can be undone. */
  restore(at: number): boolean {
    const found = this.backups().find((b) => b.at === at);
    if (!found) return false;
    try {
      this.replace(found.campaign, { backup: true });
      return true;
    } catch {
      return false;
    }
  }
  /** The small file the GM shares with players: era, resource tier and optional rules (see sheet-ui campaignFile). */
  shareFile(): CampaignFile {
    const v = this.value;
    const startingStanding = this.startingStanding();
    return { id: v.id, name: v.name, era: v.era, tier: v.resourceTier, optionalRules: v.optionalRules, complexity: { manifestVersion: v.configuration.manifestVersion, preset: v.configuration.preset, activeOptionIds: [...v.configuration.activeOptionIds] }, ...(startingStanding.length ? { startingStanding } : {}), ...(Object.keys(v.optionalRuleSwitches).length ? { optionalRuleSwitches: { ...v.optionalRuleSwitches } } : {}), issuedAt: new Date().toISOString() };
  }
  /** Standings the GM marked player-visible and verified, shared as the campaign's starting standing. GM-only and rumor standings never go in the file. */
  startingStanding(): { faction: string; audience: string; value: number }[] {
    return this.value.factions.filter((f) => f.visibility === "players").flatMap((f) => f.standings.filter((s) => s.visibility === "players" && s.verified === "Verified" && (!s.audienceFactionId || this.value.factions.some((target) => target.id === s.audienceFactionId && target.visibility === "players"))).map((s) => ({ faction: f.name, audience: this.audienceName(s), value: s.value })));
  }
  /** Image ids a handout (or, with no id, every handout) lists. */
  handoutImageIds(handoutId?: string): string[] {
    return this.value.handouts.filter((h) => !handoutId || h.id === handoutId).flatMap((h) => imageIds(h.images));
  }
  /** The campaign as an export file. `images` embeds the handout images the campaign uses. */
  toJson(images?: Record<string, unknown>) {
    return JSON.stringify({ app: "blackbox-gm-command", version: SCHEMA_VERSION, campaign: this.value, ...(images && Object.keys(images).length ? { images } : {}) }, null, 2);
  }
  /**
   * Apply a finance ledger change. The whole campaign is saved first and the change is shown only if that save worked,
   * so a financial transaction is never reported before it is persisted and a failed save leaves the old state in place.
   */
  /** Saves a new ledger, with the mailbox if the change wrote system notices, in one write: both are stored or neither. */
  commitFinance(ledger: FinanceLedger, mail?: MailMessage[]): boolean {
    const before=$state.snapshot(this.value.finance) as FinanceLedger;
    const stock=reconcileMarketplaceStock($state.snapshot(this.value.inventory) as InventoryLedger,before,ledger);
    if(!stock.ok){this.persistenceError=stock.reason;this.saveFailed=true;return false;}
    const bridge = reconcileCommerceInventory(stock.ledger,before,ledger);
    if(!bridge.ok){this.persistenceError=bridge.reason;this.saveFailed=true;return false;}
    const next = { ...this.value, finance: ledger, inventory:bridge.ledger, ...(mail ? { mail } : {}) };
    const ok = this.persist(next);
    this.saveFailed = !ok;
    if (!ok) return false;
    this.value = next;
    this.savedAt = Date.now();
    return true;
  }
  /** Explicit GM-resolved migration; the original source records are not deleted here. */
  migrateInventory(rows: readonly LegacyInventoryRow[]): {ok:true;imported:number}|{ok:false;reason:string} {
    const result = migrateLegacyInventory($state.snapshot(this.value.inventory) as InventoryLedger, rows);
    if (!result.ok) return result;
    if (!result.imported) return this.checkExternalChange()?{ok:true,imported:0}:{ok:false,reason:"save_failed"};
    const next={...this.value,inventory:result.ledger};
    const ok=this.persist(next);
    this.saveFailed=!ok;
    if(!ok)return {ok:false,reason:"save_failed"};
    this.value=next;this.savedAt=Date.now();
    return {ok:true,imported:result.imported};
  }
  /** Apply a host-authorized command and publish only after the campaign write succeeds. */
  runInventory(command: InventoryCommand): {ok:true; replay:boolean} | {ok:false; reason:string} {
    const result = applyInventoryCommand($state.snapshot(this.value.inventory) as InventoryLedger, command);
    if (!result.ok) return result;
    if (result.replay) return this.checkExternalChange() ? {ok:true,replay:true} : {ok:false,reason:"save_failed"};
    const next = {...this.value, inventory:result.ledger};
    const ok = this.persist(next);
    this.saveFailed = !ok;
    if (!ok) return {ok:false,reason:"save_failed"};
    this.value = next;
    this.savedAt = Date.now();
    return {ok:true,replay:false};
  }
  /** Host-authorized local trade: inventory and finance commit together. */
  runInventoryTrade(command: InventoryTrade): {ok:true;replay:boolean}|{ok:false;reason:string} {
    const result=applyInventoryTrade($state.snapshot(this.value.inventory) as InventoryLedger,$state.snapshot(this.value.finance) as FinanceLedger,command);
    if(!result.ok)return result;
    if(result.replay)return this.checkExternalChange()?{ok:true,replay:true}:{ok:false,reason:"save_failed"};
    const next={...this.value,inventory:result.inventory,finance:result.finance};
    const ok=this.persist(next);this.saveFailed=!ok;
    if(!ok)return {ok:false,reason:"save_failed"};
    this.value=next;this.savedAt=Date.now();return {ok:true,replay:false};
  }
  save(): boolean {
    const ok = this.persist(this.value);
    this.saveFailed = !ok;
    if (ok) this.savedAt = Date.now();
    return ok;
  }
}
export const campaign = new CampaignStore();
if (typeof window !== "undefined") window.addEventListener("storage", event => { if (event.key === CAMPAIGN_KEY || event.key === null) campaign.checkExternalChange(); });
