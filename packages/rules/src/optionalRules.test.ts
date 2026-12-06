import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { OPTIONAL_RULES, activeOptionalRules, assertOptionalRuleSwitchesAllowed, optionalRuleValue, parseOptionalRuleSwitches } from "./optionalRules";

const dir = process.env.BLACKBOX_PROTOCOL_DIR;
const available = !!dir && existsSync(join(dir, "Rules"));

describe("optional rules catalogue", () => {
  it("has 13 rules with unique ids, canonical owners and a default among the choices", () => {
    expect(OPTIONAL_RULES).toHaveLength(13);
    expect(new Set(OPTIONAL_RULES.map((r) => r.id)).size).toBe(13);
    for (const r of OPTIONAL_RULES) { expect(r.choices.map((x) => x.id)).toContain(r.default); expect(r.canonicalRuleIds.length).toBeGreaterThan(0); expect(r.source).toMatch(/^(Rules|Mechanics|Development)\\//); }
  });
  it("a campaign that sets nothing shows nothing", () => {
    expect(activeOptionalRules({})).toEqual([]);
  });
  it("keeps only known rules and choices", () => {
    expect(parseOptionalRuleSwitches({ tone: "harrowing", resolve: "luck", nope: "on" })).toEqual({ tone: "harrowing" });
    expect(parseOptionalRuleSwitches(null)).toEqual({});
    expect(parseOptionalRuleSwitches(["tone"])).toEqual({});
  });

  it("blocks proposed and provisional optional switches from official campaign state", () => {
    expect(() => assertOptionalRuleSwitchesAllowed({ resolve: "individual" })).toThrow(/Unapproved optional rule/);
    expect(() => assertOptionalRuleSwitchesAllowed({ "lingering-injuries": "on" })).toThrow(/Unapproved optional rule/);
    expect(() => assertOptionalRuleSwitchesAllowed({ "group-conflict": "on" })).toThrow(/Unapproved optional rule/);
    expect(assertOptionalRuleSwitchesAllowed({ anomalies: "on", tone: "harrowing" })).toEqual({ anomalies: "on", tone: "harrowing" });
  });

  it("keeps lethality independent from proposed Resolve and lingering-injury procedures", () => {
    expect(optionalRuleValue({ lethality: "forgiving" }, "resolve")).toBe("off");
    expect(optionalRuleValue({ lethality: "unforgiving" }, "lingering-injuries")).toBe("off");
    expect(optionalRuleValue({ resolve: "individual" }, "resolve")).toBe("individual");
    expect(activeOptionalRules({ lethality: "forgiving" }).map((r) => r.id)).toEqual(["lethality"]);
  });
});

describe.skipIf(!available)("optional rules match Blackbox-Protocol", () => {
  it("every source document still contains its anchor phrases", () => {
    for (const r of OPTIONAL_RULES) {
      const text = readFileSync(join(dir!, r.source), "utf8");
      for (const a of r.anchors) expect(text, `${r.id}: ${a}`).toContain(a);
    }
  });
});
