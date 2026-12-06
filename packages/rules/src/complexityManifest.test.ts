import { describe, expect, it } from "vitest";
import {
  COMPLEXITY_PRESETS,
  F27_LAYER_ORDER,
  F28_CONFIGURATION_OPTIONS,
  F28_MODULE_MANIFEST,
  F28_SUBSYSTEM_SETTINGS,
  resolveComplexityConfiguration,
  resolveIndependentConfigurationOptions,
  validateF27PackageDependencies,
  validateOptionalRuleManifestDependencies,
} from "./complexityManifest";

const option = (prefix: string) => {
  const found = F28_CONFIGURATION_OPTIONS.find((item) => item.label.startsWith(prefix));
  if (!found) throw new Error(`Missing manifest option: ${prefix}`);
  return found;
};
const sourceVersion = (ruleId: string) => {
  const source = F28_MODULE_MANIFEST.ruleSources.find((item) => item.ruleId === ruleId);
  if (!source) throw new Error(`Missing canonical rule source: ${ruleId}`);
  return source.sourceFiles[0].version;
};

describe("F28 versioned complexity manifest", () => {
  it("pins all six presets and Standard remains the only default", () => {
    expect(COMPLEXITY_PRESETS.map((preset) => preset.id)).toEqual(["quick-start", "casual", "standard", "advanced", "simulation", "custom"]);
    expect(COMPLEXITY_PRESETS.filter((preset) => preset.default).map((preset) => preset.id)).toEqual(["standard"]);
    expect(F28_MODULE_MANIFEST.manifestVersion).toBe("1.0.3");
  });

  it("imports the complete six-preset owner matrix from F28.1 through F28.8", () => {
    expect(F28_SUBSYSTEM_SETTINGS).toHaveLength(165);
    for (const setting of F28_SUBSYSTEM_SETTINGS) {
      expect(setting.ownerRuleIds.length).toBeGreaterThan(0);
      expect(Object.keys(setting.presetValues).sort()).toEqual(["advanced", "casual", "custom", "quickStart", "simulation", "standard"]);
      for (const owner of setting.ownerRuleIds) expect(F28_MODULE_MANIFEST.ruleSources.some((rule) => rule.ruleId === owner)).toBe(true);
    }
  });

  it("pins canonical source files by Git blob revision, not test or audit substitutes", () => {
    const ids = F28_MODULE_MANIFEST.ruleSources.map((rule) => rule.ruleId);
    expect(new Set(ids).size).toBe(ids.length);
    for (const rule of F28_MODULE_MANIFEST.ruleSources) {
      expect(rule.sourceFiles.length).toBeGreaterThan(0);
      for (const file of rule.sourceFiles) {
        expect(file.blobSha).toMatch(/^[a-f0-9]{40}$/);
        expect(file.version).toBe(`git:${file.blobSha}`);
        expect(file.path).not.toMatch(/^(tests|Development\/Audits)\//);
      }
    }
  });

  it("Advanced and Simulation resolve approved encumbrance; other presets do not auto-enable it", () => {
    const id = option("F17A encumbrance").id;
    for (const preset of ["quick-start", "casual", "standard"] as const) {
      expect(resolveComplexityConfiguration(preset).activeOptionIds).not.toContain(id);
    }
    expect(resolveComplexityConfiguration("advanced").activeOptionIds).toContain(id);
    expect(resolveComplexityConfiguration("simulation").activeOptionIds).toContain(id);
  });

  it("Custom activates only explicitly selected compatible options", () => {
    const id = option("F17A encumbrance").id;
    const result = resolveComplexityConfiguration("custom", [id]);
    expect(result.activeOptionIds).toEqual([id]);
    expect(result.dependencyRuleIds).toEqual(["F11", "F12", "F17", "F17A", "F19B"]);
  });

  it("keeps proposed and provisional procedures outside official presets and the Custom complexity layer", () => {
    const proposed = F28_CONFIGURATION_OPTIONS.filter((item) => ["proposed", "provisional"].includes(item.status));
    expect(proposed.length).toBeGreaterThan(0);
    for (const item of proposed) {
      expect(item.dimension).not.toBe("complexity");
      expect(Object.values(item.presetActivation).every((value) => value !== true)).toBe(true);
      expect(() => resolveComplexityConfiguration("custom", [item.id])).toThrow(/separate configuration dimension/);
    }
    const resolve = option("F28A Resolve");
    expect(() => resolveIndependentConfigurationOptions([resolve.id])).toThrow(/Unapproved F28 option blocked/);
    expect(resolveIndependentConfigurationOptions([resolve.id], { allowProposedPlaytest: true, tableAgreement: true }).activeOptionIds).toContain(resolve.id);
  });

  it("rejects incompatible cash and Means accounting selections without folding them into complexity", () => {
    const means = option("F18 Means 0–6");
    expect(means.dimension).toBe("independent-rule");
    expect(() => resolveIndependentConfigurationOptions([means.id], { accountingMode: "cash" })).toThrow(/configuration conflict/);
    expect(resolveIndependentConfigurationOptions([means.id], { accountingMode: "means" }).activeOptionIds).toContain(means.id);
    expect(() => resolveComplexityConfiguration("custom", [means.id])).toThrow(/separate configuration dimension/);
  });

  it("keeps F18A lifestyle and income calibration as an owner-approved baseline, not itemized bills", () => {
    const row = F28_SUBSYSTEM_SETTINGS.find((item) => item.ownerLabel.startsWith("F18A lifestyle costs and net-income bands"));
    expect(row).toBeTruthy();
    expect(row!.ownerRuleIds).toEqual(["F18A"]);
    expect(row!.presetValues.standard).toBe("Reference costs and net-income bands");
    expect(row!.presetValues.advanced).toBe("Same");
    expect(row!.presetValues.simulation).toBe("Same");
    expect(row!.presetValues.custom).toContain("Means campaigns use Means only");
  });

  it("rejects stale canonical rule pins and dependency cycles", () => {
    // A stale canonical source pin is rejected by the F27 package validator.
    expect(() => validateF27PackageDependencies([{ id: "local:pack:stale", approved: true, dependencies: [{ ruleId: "F17A", version: "git:0000000000000000000000000000000000000000" }] }], ["local:pack:stale"])).toThrow(/Missing or incompatible/);
    const cyclic = [
      { id: "local:pack:a", approved: true, dependencies: [{ ruleId: "F17A", version: sourceVersion("F17A") }], packageDependencies: ["local:pack:b"] },
      { id: "local:pack:b", approved: true, dependencies: [{ ruleId: "F17", version: sourceVersion("F17") }], packageDependencies: ["local:pack:a"] },
    ];
    expect(() => validateF27PackageDependencies(cyclic, ["local:pack:a"])).toThrow(/dependency cycle/);
  });

  it("validates transitive F27 package dependency closure and approval", () => {
    const packages = [
      { id: "local:pack:base", approved: true, dependencies: [{ ruleId: "F17", version: sourceVersion("F17") }] },
      { id: "local:pack:detail", approved: true, dependencies: [{ ruleId: "F17A", version: sourceVersion("F17A") }], packageDependencies: ["local:pack:base"] },
    ];
    expect(validateF27PackageDependencies(packages, ["local:pack:detail"])).toEqual(["local:pack:base", "local:pack:detail"]);
    expect(() => validateF27PackageDependencies([{ ...packages[0], approved: false }], ["local:pack:base"])).toThrow(/Unapproved F27 package/);
    expect(() => validateF27PackageDependencies([{ ...packages[0], packageDependencies: ["local:pack:missing"] }], ["local:pack:base"])).toThrow(/Missing F27 package dependency/);
    const transitiveConflict = [
      { id: "local:pack:root", approved: true, dependencies: [{ ruleId: "F17", version: sourceVersion("F17") }], packageDependencies: ["local:pack:base"] },
      { id: "local:pack:base", approved: true, dependencies: [{ ruleId: "F17A", version: sourceVersion("F17A") }], conflicts: ["local:pack:detail"] },
      { id: "local:pack:detail", approved: true, dependencies: [{ ruleId: "F17", version: sourceVersion("F17") }] },
    ];
    expect(() => validateF27PackageDependencies(transitiveConflict, ["local:pack:root", "local:pack:detail"])).toThrow(/F27 package conflict/);
    expect(() => validateF27PackageDependencies([packages[0], packages[0]], ["local:pack:base"])).toThrow(/Duplicate F27 package ID/);
  });


  it("validates independent Session Zero selections against their pinned canonical dependencies", () => {
    expect(() => validateOptionalRuleManifestDependencies({ tone: "harrowing", anomalies: "on", "crafting-quality-risk": "quality-risk", "circumstance-d20": "on" })).not.toThrow();
  });

  it("preserves F27's canonical layer precedence", () => {
    expect(F27_LAYER_ORDER).toEqual(["core", "settings", "supplements", "homebrew", "campaign"]);
  });
});
