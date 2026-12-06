/**
 * The GM's shared campaign file. A small file the GM sends to every player; it
 * carries only what the rules define a campaign setting for the creator:
 * the era (so the setting step is pre-set), the resource tier (F07.8) and the
 * campaign's optional rules as text. It never changes a character by itself:
 * optional rules the app does not know are shown as notes, not applied.
 */
import { STANDING_MAX, STANDING_MIN, TIERS, type Tier } from "@blackbox/engines";
import { F28_MANIFEST_VERSION, assertOptionalRuleSwitchesAllowed, isSupportedF28ManifestVersion, parseOptionalRuleSwitches, resolveComplexityConfiguration, validateOptionalRuleManifestDependencies, type ComplexityPresetId, type OptionalRuleSwitches } from "@blackbox/rules";

export const CAMPAIGN_FILE_FORMAT = "blackbox-campaign-file";
export const CAMPAIGN_FILE_VERSION = 1;

export type CampaignEra = "core" | "signal-lost" | "dead-zone";
export const CAMPAIGN_ERAS: CampaignEra[] = ["core", "signal-lost", "dead-zone"];
/** The character setting each era pre-sets. */
export const ERA_SETTING = { core: "BP", "signal-lost": "SL", "dead-zone": "DZ" } as const;
export const ERA_LABEL: Record<CampaignEra, string> = { core: "Blackbox Protocol", "signal-lost": "Signal Lost", "dead-zone": "Dead Zone" };

/** A starting standing the GM chose to share: one faction's standing toward one audience (F16, F23). The rules start every standing at 0, so a file carries these only where the campaign sets one. */
export interface StartingStanding {
  faction: string;
  audience: string;
  value: number;
}

export interface CampaignFile {
  /** Stable id of the campaign, so a character can say which campaign it was built under. */
  id: string;
  name: string;
  era: CampaignEra;
  tier: Tier;
  optionalRules: string;
  /** Optional; players see only what the GM marked as player-visible and verified. */
  startingStanding?: StartingStanding[];
  /** Optional rule switches the GM set (rule id to choice id). Only known ids and choices are kept; defaults are not listed. */
  optionalRuleSwitches?: OptionalRuleSwitches;
  /** Version-pinned F28 preset and approved module selections. */
  complexity?: { manifestVersion: string; preset: ComplexityPresetId; activeOptionIds: string[] };
  /** When the GM shared it (ISO). Later files from the same campaign replace earlier ones. */
  issuedAt: string;
}

export function campaignFileJson(file: CampaignFile): string {
  return JSON.stringify({ format: CAMPAIGN_FILE_FORMAT, version: CAMPAIGN_FILE_VERSION, ...file }, null, 2);
}
export function campaignFileName(file: Pick<CampaignFile, "name">): string {
  const slug = (file.name || "campaign").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "campaign";
  return `${slug}.blackbox-campaign-file.json`;
}

export type ParsedCampaignFile = { ok: true; file: CampaignFile } | { ok: false; error: string };

export function parseCampaignShareFile(text: string): ParsedCampaignFile {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: "That file is not a campaign file." };
  }
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  if (r.format !== CAMPAIGN_FILE_FORMAT) return { ok: false, error: "That file is not a Blackbox campaign file from a GM." };
  if (typeof r.version !== "number" || r.version > CAMPAIGN_FILE_VERSION) return { ok: false, error: "That campaign file is from a newer version of the app. Update the app, then import it again." };
  if (typeof r.id !== "string" || !r.id) return { ok: false, error: "That campaign file has no campaign id." };
  if (!CAMPAIGN_ERAS.includes(r.era as CampaignEra)) return { ok: false, error: "That campaign file names an era this app does not know." };
  if (!TIERS.includes(r.tier as Tier)) return { ok: false, error: "That campaign file names a resource tier this app does not know." };
  let switches: OptionalRuleSwitches;
  try { switches = assertOptionalRuleSwitchesAllowed(parseOptionalRuleSwitches(r.optionalRuleSwitches)); validateOptionalRuleManifestDependencies(switches); }
  catch { return { ok: false, error: "That campaign file enables a proposed or provisional optional rule that is not approved for official play." }; }
  const complexityRaw = (r.complexity && typeof r.complexity === "object" ? r.complexity : {}) as Record<string, unknown>;
  const preset = typeof complexityRaw.preset === "string" ? complexityRaw.preset : (switches.complexity ?? "standard");
  const validPresets: ComplexityPresetId[] = ["quick-start", "casual", "standard", "advanced", "simulation", "custom"];
  if (!validPresets.includes(preset as ComplexityPresetId)) return { ok: false, error: "That campaign file names an unknown F28 complexity preset." };
  const manifestVersion = typeof complexityRaw.manifestVersion === "string" ? complexityRaw.manifestVersion : F28_MANIFEST_VERSION;
  if (!isSupportedF28ManifestVersion(manifestVersion)) return { ok: false, error: "That campaign file uses an unsupported F28 manifest. Update the app before importing it." };
  const activeOptionIds = Array.isArray(complexityRaw.activeOptionIds) ? complexityRaw.activeOptionIds.filter((x): x is string => typeof x === "string") : [];
  let complexity: { manifestVersion: string; preset: ComplexityPresetId; activeOptionIds: string[] };
  try {
    const resolved = resolveComplexityConfiguration(preset as ComplexityPresetId, activeOptionIds);
    if (preset !== "custom" && activeOptionIds.length && [...activeOptionIds].sort().join("|") !== [...resolved.activeOptionIds].sort().join("|")) {
      return { ok: false, error: "That campaign file's active modules do not match its selected preset." };
    }
    complexity = { manifestVersion, preset: preset as ComplexityPresetId, activeOptionIds: resolved.activeOptionIds };
  } catch {
    return { ok: false, error: "That campaign file contains an unknown, incompatible or unapproved F28 module." };
  }
  return {
    ok: true,
    file: {
      id: r.id,
      name: typeof r.name === "string" ? r.name : "",
      era: r.era as CampaignEra,
      tier: r.tier as Tier,
      optionalRules: typeof r.optionalRules === "string" ? r.optionalRules : "",
      ...(Object.keys(switches).length ? { optionalRuleSwitches: switches } : {}),
      complexity,
      ...(parseStartingStanding(r.startingStanding).length ? { startingStanding: parseStartingStanding(r.startingStanding) } : {}),
      issuedAt: typeof r.issuedAt === "string" ? r.issuedAt : "",
    },
  };
}

/** Keeps well-formed entries only; values are whole numbers clamped to the rules' standing range. */
export function parseStartingStanding(raw: unknown): StartingStanding[] {
  if (!Array.isArray(raw)) return [];
  const out: StartingStanding[] = [];
  for (const o of raw) {
    const r = (o && typeof o === "object" ? o : {}) as Record<string, unknown>;
    if (typeof r.faction !== "string" || !r.faction.trim() || typeof r.audience !== "string" || !r.audience.trim() || typeof r.value !== "number" || !Number.isFinite(r.value)) continue;
    out.push({ faction: r.faction.trim(), audience: r.audience.trim(), value: Math.min(STANDING_MAX, Math.max(STANDING_MIN, Math.round(r.value))) });
  }
  return out;
}

/** What a new character takes from a campaign file. */
export function seedFromCampaign(file: CampaignFile) {
  return { setting: ERA_SETTING[file.era], tier: file.tier, tierSource: "campaign" as const, campaignId: file.id, campaignName: file.name, startingStanding: (file.startingStanding ?? []).map((s) => ({ ...s })), campaignRules: { ...(file.optionalRuleSwitches ?? {}) }, complexity: file.complexity ?? { manifestVersion: F28_MANIFEST_VERSION, preset: "standard", activeOptionIds: [] } };
}
