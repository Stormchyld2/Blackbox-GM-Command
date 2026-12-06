import rawManifest from "./generated/f28-module-manifest.json";

export type ComplexityPresetId = "quick-start" | "casual" | "standard" | "advanced" | "simulation" | "custom";
export type ComplexityPresetKey = "quickStart" | "casual" | "standard" | "advanced" | "simulation" | "custom";
export type ManifestRuleStatus = "approved" | "owner-governed" | "proposed" | "provisional" | "software-only";

export interface CanonicalRuleSource {
  ruleId: string;
  authority: "canonical-owner";
  sourceFiles: { path: string; blobSha: string; version: string; anchor?: string }[];
}
export interface F28ConfigurationOption {
  id: string;
  label: string;
  ownerRuleIds: string[];
  status: ManifestRuleStatus;
  dimension: "complexity" | "independent-rule" | "session-zero" | "software" | "governance";
  availablePresets: ComplexityPresetId[];
  selection: string;
  defaultPolicy: string;
  sourceLine: number;
  dependencies: { ruleId: string; version: string; kind: "owner" | "canonical-prerequisite" }[];
  moduleDependencies: string[];
  conflicts: { type: string; key: string; value: string }[];
  presetActivation: Record<ComplexityPresetKey, boolean | string>;
}
export interface F28SubsystemSetting {
  id: string;
  family: string;
  ownerLabel: string;
  ownerRuleIds: string[];
  presetValues: Record<ComplexityPresetKey, string>;
  approvalStatus: string;
  sourceLine: number;
}
export interface F28Manifest {
  manifestId: string;
  manifestVersion: string;
  schemaVersion: number;
  canonicalSource: { repository: string; branch: string; commit: string; path: string; blobSha: string; authority: string };
  invariants: string[];
  presets: { id: ComplexityPresetId; label: string; semantics: string; default: boolean }[];
  ruleSources: CanonicalRuleSource[];
  subsystemSettings: F28SubsystemSetting[];
  configurationOptions: F28ConfigurationOption[];
  moduleLifecycle: Record<string, string>;
  unresolvedProductionGates: string[];
}

export const F28_MODULE_MANIFEST = rawManifest as unknown as F28Manifest;
export const COMPLEXITY_PRESETS = F28_MODULE_MANIFEST.presets;
export const F28_SUBSYSTEM_SETTINGS = F28_MODULE_MANIFEST.subsystemSettings;
export const F28_CONFIGURATION_OPTIONS = F28_MODULE_MANIFEST.configurationOptions;
export const F28_MANIFEST_VERSION = F28_MODULE_MANIFEST.manifestVersion;
export const SUPPORTED_F28_MANIFEST_VERSIONS = [F28_MANIFEST_VERSION, "1.0.2"] as const;
export const isSupportedF28ManifestVersion = (version: string): boolean => (SUPPORTED_F28_MANIFEST_VERSIONS as readonly string[]).includes(version);

/** F27's canonical precedence. Official source records are never mutated by a campaign override. */
export const F27_LAYER_ORDER = ["core", "settings", "supplements", "homebrew", "campaign"] as const;
export type F27Layer = typeof F27_LAYER_ORDER[number];

export interface ComplexityResolutionContext {
  accountingMode?: string;
  allowProposedPlaytest?: boolean;
  tableAgreement?: boolean;
}
export interface ComplexityResolution {
  preset: ComplexityPresetId;
  manifestVersion: string;
  activeOptionIds: string[];
  subsystemSettings: { id: string; ownerRuleIds: string[]; value: string }[];
  dependencyRuleIds: string[];
}

const ruleSourceById = new Map(F28_MODULE_MANIFEST.ruleSources.map((rule) => [rule.ruleId, rule]));
const optionById = new Map(F28_CONFIGURATION_OPTIONS.map((option) => [option.id, option]));
const presetIds = new Set(F28_MODULE_MANIFEST.presets.map((preset) => preset.id));

function resolveOptionIds(
  selectedIds: readonly string[],
  context: ComplexityResolutionContext,
  allowedDimensions: readonly F28ConfigurationOption["dimension"][],
  preset?: ComplexityPresetId,
): { activeOptionIds: string[]; dependencyRuleIds: string[] } {
  const resolved = new Set<string>();
  const visiting = new Set<string>();
  const dependencyRuleIds = new Set<string>();
  const visit = (id: string) => {
    const option = optionById.get(id);
    if (!option) throw new Error(`Unknown F28 configuration option: ${id}`);
    if (!allowedDimensions.includes(option.dimension)) throw new Error(`F28 option belongs to a separate configuration dimension: ${id}`);
    if (preset && !option.availablePresets.includes(preset)) throw new Error(`F28 option is not available in preset ${preset}: ${id}`);
    if (resolved.has(id)) return;
    if (visiting.has(id)) throw new Error(`F27 configuration dependency cycle: ${id}`);
    if (option.status === "software-only") throw new Error(`Software preference is not a tabletop module: ${id}`);
    if (option.status === "proposed" || option.status === "provisional") {
      if (!context.allowProposedPlaytest || !context.tableAgreement) throw new Error(`Unapproved F28 option blocked: ${id}`);
    }
    visiting.add(id);
    for (const dependency of option.dependencies) {
      const source = ruleSourceById.get(dependency.ruleId);
      if (!source) throw new Error(`Missing F27 canonical dependency: ${dependency.ruleId}`);
      if (!source.sourceFiles.some((file) => file.version === dependency.version)) {
        throw new Error(`F27 canonical dependency version mismatch: ${dependency.ruleId}`);
      }
      dependencyRuleIds.add(dependency.ruleId);
    }
    for (const dependencyId of option.moduleDependencies ?? []) visit(dependencyId);
    for (const conflict of option.conflicts ?? []) {
      if (context[conflict.key as keyof ComplexityResolutionContext] === conflict.value) {
        throw new Error(`F27 configuration conflict: ${id} conflicts with ${conflict.key}=${conflict.value}`);
      }
    }
    visiting.delete(id);
    resolved.add(id);
  };
  selectedIds.forEach(visit);
  return { activeOptionIds: [...resolved].sort(), dependencyRuleIds: [...dependencyRuleIds].sort() };
}

/** Resolve complexity-only modules. Session Zero, independent rules, software preferences and packages stay separate. */
export function resolveComplexityConfiguration(
  preset: ComplexityPresetId,
  selectedOptionIds: readonly string[] = [],
  context: ComplexityResolutionContext = {},
): ComplexityResolution {
  if (!presetIds.has(preset)) throw new Error(`Unknown F28 preset: ${preset}`);
  const presetKey: ComplexityPresetKey = preset === "quick-start" ? "quickStart" : preset;
  const defaults = preset === "custom" ? [] : F28_CONFIGURATION_OPTIONS
    .filter((option) => option.dimension === "complexity" && option.presetActivation[presetKey] === true)
    .map((option) => option.id);
  const selected = [...new Set([...defaults, ...selectedOptionIds])];
  const resolved = resolveOptionIds(selected, context, ["complexity"], preset);
  return {
    preset,
    manifestVersion: F28_MANIFEST_VERSION,
    activeOptionIds: resolved.activeOptionIds,
    subsystemSettings: F28_SUBSYSTEM_SETTINGS.map((setting) => ({
      id: setting.id,
      ownerRuleIds: setting.ownerRuleIds,
      value: setting.presetValues[presetKey],
    })),
    dependencyRuleIds: resolved.dependencyRuleIds,
  };
}

/** Resolve independent tabletop/Session Zero choices without mixing them into the complexity preset. */
export function resolveIndependentConfigurationOptions(
  selectedOptionIds: readonly string[],
  context: ComplexityResolutionContext = {},
): { activeOptionIds: string[]; dependencyRuleIds: string[] } {
  return resolveOptionIds(selectedOptionIds, context, ["independent-rule", "session-zero"]);
}

/** Validate independent optional-rule switches against their canonical F28/F27 owner dependencies. */
export function validateOptionalRuleManifestDependencies(switches: Readonly<Record<string, string>>): void {
  const mappings: Record<string, { label: string; active: (value: string) => boolean }> = {
    tone: { label: "F28B tone/lethality dials", active: () => true },
    lethality: { label: "F28B tone/lethality dials", active: () => true },
    mortality: { label: "F07A Gentle death", active: (value) => value !== "standard" },
    anomalies: { label: "F25 anomaly/horror content", active: (value) => value === "on" },
    "circumstance-d20": { label: "R02 Push and R04 circumstance D20", active: (value) => value === "on" },
    "crafting-quality-risk": { label: "F21 workmanship/quality detail", active: (value) => value === "quality-risk" },
  };
  const selected: string[] = [];
  for (const [switchId, mapping] of Object.entries(mappings)) {
    const value = switches[switchId];
    if (!value || !mapping.active(value)) continue;
    const option = F28_CONFIGURATION_OPTIONS.find((item) => item.label.startsWith(mapping.label));
    if (!option) throw new Error(`Missing canonical F28 manifest option for ${switchId}`);
    selected.push(option.id);
  }
  resolveIndependentConfigurationOptions(selected);
}

/** F27 dependency-closure check for data-only packages. Dependencies pin an exact canonical rule-source revision. */
export function validateF27PackageDependencies(
  packages: readonly { id: string; approved: boolean; dependencies: readonly { ruleId: string; version: string }[]; packageDependencies?: readonly string[]; conflicts?: readonly string[] }[],
  selectedPackageIds: readonly string[],
): string[] {
  const byId = new Map(packages.map((pack) => [pack.id, pack]));
  if (byId.size !== packages.length) throw new Error("Duplicate F27 package ID.");
  const visiting = new Set<string>();
  const resolved = new Set<string>();
  const visit = (id: string) => {
    const pack = byId.get(id);
    if (!pack) throw new Error(`Missing F27 package dependency: ${id}`);
    if (!pack.approved) throw new Error(`Unapproved F27 package: ${id}`);
    if (resolved.has(id)) return;
    if (visiting.has(id)) throw new Error(`F27 package dependency cycle: ${id}`);
    visiting.add(id);
    for (const dep of pack.dependencies) {
      const source = ruleSourceById.get(dep.ruleId);
      if (!source || !source.sourceFiles.some((file) => file.version === dep.version)) {
        throw new Error(`Missing or incompatible F27 canonical dependency: ${dep.ruleId}`);
      }
    }
    for (const dependencyId of pack.packageDependencies ?? []) visit(dependencyId);
    visiting.delete(id);
    resolved.add(id);
  };
  selectedPackageIds.forEach(visit);
  for (const id of resolved) {
    for (const conflict of byId.get(id)?.conflicts ?? []) {
      if (resolved.has(conflict)) throw new Error(`F27 package conflict: ${id} / ${conflict}`);
    }
  }
  return [...resolved].sort();
}
