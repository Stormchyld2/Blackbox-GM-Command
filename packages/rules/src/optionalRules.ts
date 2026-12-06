/**
 * Campaign-level optional choices. Canonical rule IDs and source anchors point
 * into the current Rules/ and Mechanics/ structure in Blackbox-Protocol.
 * Complexity preset resolution itself is provided by complexityManifest.ts.
 */

export interface OptionalRuleChoice {
  id: string;
  label: string;
}

export type OptionalRuleStatus = "approved" | "proposed" | "provisional" | "owner-governed";

export interface OptionalRule {
  id: string;
  name: string;
  /** Canonical owner rule IDs in Blackbox-Protocol. */
  canonicalRuleIds: string[];
  /** Source document in Blackbox-Protocol. */
  source: string;
  /** Current approval boundary from the owning rule. */
  status: OptionalRuleStatus;
  /** Phrases that must appear in source. */
  anchors: string[];
  choices: OptionalRuleChoice[];
  /** The approved canon: what a table gets by doing nothing. */
  default: string;
  /** What switching it on changes, in a sentence. */
  effect: string;
}

const c = (id: string, label: string): OptionalRuleChoice => ({ id, label });
const onOff = (def: "off" | "on" = "off"): { choices: OptionalRuleChoice[]; default: string } => ({ choices: [c("off", "Off"), c("on", "On")], default: def });

export const OPTIONAL_RULES: OptionalRule[] = [
  { id: "complexity", name: "Complexity preset", canonicalRuleIds: ["F28"], source: "Rules/Optional-and-Configuration/F28-Complexity-and-Optional-Rules.md", status: "approved", anchors: ["Quick Start guided subset", "Standard default complete core", "Simulation optional granular accounting"],
    choices: [c("quick-start", "Quick Start"), c("casual", "Casual"), c("standard", "Standard"), c("advanced", "Advanced"), c("simulation", "Simulation"), c("custom", "Custom")], default: "standard",
    effect: "Detail and record keeping only; core arithmetic never changes." },
  { id: "tone", name: "Tone dial", canonicalRuleIds: ["F28B"], source: "Rules/Optional-and-Configuration/F28B-Tone-and-Lethality-Dials.md", status: "approved", anchors: ["## 2. Tone dial"],
    choices: [c("grounded", "Grounded"), c("tense", "Tense"), c("harrowing", "Harrowing")], default: "tense",
    effect: "How often and how hard the GM brings pressure. Adds no number." },
  { id: "lethality", name: "Lethality dial", canonicalRuleIds: ["F28B", "F13"], source: "Rules/Optional-and-Configuration/F28B-Tone-and-Lethality-Dials.md", status: "approved", anchors: ["## 3. Lethality dial"],
    choices: [c("forgiving", "Forgiving"), c("standard", "Standard"), c("unforgiving", "Unforgiving")], default: "standard",
    effect: "Deterioration boxes and approved independent alternatives; proposed dependent modules are not ratified by the dial." },
  { id: "resolve", name: "Resolve module", canonicalRuleIds: ["F28A", "R02", "R04", "F14"], source: "Rules/Optional-and-Configuration/F28A-Hero-Resource-and-Shared-Resolve.md", status: "proposed", anchors: ["Each player character has **Resolve**", "Team Resolve"],
    choices: [c("off", "Off"), c("individual", "Individual pool"), c("team", "Team Resolve")], default: "off",
    effect: "Optional module concept approved; numerical pool and use procedures remain proposed." },
  { id: "lingering-injuries", name: "Lingering injuries", canonicalRuleIds: ["F13A", "F13", "F14"], source: "Rules/Combat-and-Health/F13A-Lingering-Injuries.md", status: "proposed", anchors: ["# F13A — Lingering Injuries (optional addendum)", "**Status: Proposed, optional, playtest required.**"], ...onOff(),
    effect: "Proposed optional injury detail; off in official presets pending ratification." },
  { id: "mortality", name: "Death and taken-out variant", canonicalRuleIds: ["F07A", "F13"], source: "Rules/Characters/F07A-Personal-Identity-Age-and-Succession.md", status: "approved", anchors: ["| **Gentle** *(optional rule, approved 2026-12-01)* |", "| **No death** *(optional rule, approved 2026-12-01)* |"],
    choices: [c("standard", "Standard"), c("gentle", "Gentle"), c("no-death", "No death")], default: "standard",
    effect: "Independent Session Zero choice; does not alter harm arithmetic." },
  { id: "group-conflict", name: "Group conflict at scale (forces)", canonicalRuleIds: ["F12C", "F11", "F12", "F23"], source: "Rules/Combat-and-Health/F12C-Minor-NPCs-NPC-Groups-and-Group-Conflict.md", status: "provisional", anchors: ["## 4. Group conflict at scale: forces *(optional)* *(P)*"], ...onOff(),
    effect: "Optional force-clash abstraction; use only within its recorded approval and playtest boundary." },
  { id: "anomalies", name: "Anomalies and optional horror", canonicalRuleIds: ["F25", "F15", "F14", "F24"], source: "Rules/World-Systems/F25-Anomalies-and-Optional-Horror.md", status: "approved", anchors: ["## Optional module"], ...onOff(),
    effect: "Independent campaign opt-in; grounded play remains complete without anomalies." },
  { id: "aging-review", name: "Long-campaign aging review", canonicalRuleIds: ["F07A", "F10"], source: "Rules/Characters/F07A-Personal-Identity-Age-and-Succession.md", status: "proposed", anchors: ["### 2.3 Optional: long-campaign aging review *(P)*"], ...onOff(),
    effect: "Proposed procedure; do not activate as approved canon." },
  { id: "identity-prompts", name: "Personal identity prompts", canonicalRuleIds: ["F07A"], source: "Rules/Characters/F07A-Personal-Identity-Age-and-Succession.md", status: "approved", anchors: ["## 1. Personal identity prompts (optional)"], ...onOff(),
    effect: "Optional narrative prompts with no mechanical effect." },
  { id: "circumstance-d20", name: "Circumstance D20 (R04)", canonicalRuleIds: ["R04"], source: "Development/DESIGN-NOTES.md", status: "approved", anchors: ["### R04 Circumstance D20"], ...onOff(),
    effect: "Independent optional GM die; never inferred from complexity." },
  { id: "crafting-quality-risk", name: "Crafting quality-risk roll", canonicalRuleIds: ["F21", "F11", "F17", "F20"], source: "Mechanics/Crafting-and-Construction/F21-Crafting-and-Manufacturing.md", status: "approved", anchors: ["Player-approved design: qualified routine projects may be completed without a roll at **Standard** quality"],
    choices: [c("guaranteed", "Guaranteed Standard"), c("quality-risk", "Quality-risk roll")], default: "guaranteed",
    effect: "Player may elect one quality-risk roll instead of guaranteed Standard for qualified routine work." },
  { id: "map-exploration", name: "Map-based exploration", canonicalRuleIds: ["F19D", "F19", "F24"], source: "Rules/World-Systems/F19D-Exploration-and-Extended-Activities.md", status: "proposed", anchors: ["Optional map-based exploration:"], ...onOff(),
    effect: "Proposed optional map-based exploration application; requires explicit playtest approval." },
];

export type OptionalRuleSwitches = Record<string, string>;
export const optionalRuleById = (id: string) => OPTIONAL_RULES.find((r) => r.id === id);

/** Keeps only known rules with a known choice; anything else is dropped. */
export function parseOptionalRuleSwitches(raw: unknown): OptionalRuleSwitches {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: OptionalRuleSwitches = {};
  for (const r of OPTIONAL_RULES) {
    const v = (raw as Record<string, unknown>)[r.id];
    if (typeof v === "string" && r.choices.some((x) => x.id === v)) out[r.id] = v;
  }
  return out;
}

/** The choice in force for a rule: the switch if set, else the default. */
export function optionalRuleValue(switches: OptionalRuleSwitches, id: string): string {
  const rule = optionalRuleById(id);
  if (!rule) return "";
  const own = switches[id];
  if (own) return own;
  return rule.default;
}

/** Only what differs from the default, as "Name: Choice" lines. */
export function activeOptionalRules(switches: OptionalRuleSwitches): { id: string; name: string; label: string }[] {
  return OPTIONAL_RULES.flatMap((r) => {
    const v = optionalRuleValue(switches, r.id);
    return v === r.default ? [] : [{ id: r.id, name: r.name, label: r.choices.find((x) => x.id === v)?.label ?? v }];
  });
}

/** Reject proposed or provisional choices in official campaign state. */
export function assertOptionalRuleSwitchesAllowed(switches: OptionalRuleSwitches): OptionalRuleSwitches {
  for (const rule of OPTIONAL_RULES) {
    const selected = switches[rule.id];
    if (selected && selected !== rule.default && (rule.status === "proposed" || rule.status === "provisional")) {
      throw new Error(`Unapproved optional rule cannot be active in an official campaign: ${rule.id}`);
    }
  }
  return switches;
}
