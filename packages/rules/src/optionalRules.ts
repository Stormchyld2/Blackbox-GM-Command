/**
 * The optional rules a GM can switch on in a campaign (see docs/design/OPTIONAL-RULES-PLAN.md).
 *
 * Ids, names and choice labels follow Blackbox-Protocol; defaults are the
 * approved canon, so a campaign that sets nothing plays the standard game.
 * `anchors` are phrases that must still appear in the source document: the
 * verify test (set BLACKBOX_PROTOCOL_DIR) fails if the rules text moves on, so
 * this list cannot silently drift. Nothing here holds a rules number.
 */

export interface OptionalRuleChoice {
  id: string;
  label: string;
}

export interface OptionalRule {
  id: string;
  name: string;
  /** Source document in Blackbox-Protocol. */
  source: string;
  /** Phrases that must appear in `source`. */
  anchors: string[];
  choices: OptionalRuleChoice[];
  /** The approved canon: what a table gets by doing nothing. */
  default: string;
  /** What switching it on changes for a character, in a sentence. */
  effect: string;
}

const c = (id: string, label: string): OptionalRuleChoice => ({ id, label });
const onOff = (def: "off" | "on" = "off"): { choices: OptionalRuleChoice[]; default: string } => ({ choices: [c("off", "Off"), c("on", "On")], default: def });

export const OPTIONAL_RULES: OptionalRule[] = [
  { id: "complexity", name: "Complexity preset", source: "docs/rules/publishing-and-tools/F28-Complexity-and-Optional-Rules.md", anchors: ["Quick Start guided subset", "Standard default complete core", "Simulation optional granular accounting"],
    choices: [c("quick-start", "Quick Start"), c("casual", "Casual"), c("standard", "Standard"), c("advanced", "Advanced"), c("simulation", "Simulation"), c("custom", "Custom")], default: "standard",
    effect: "Detail and record keeping only; core arithmetic never changes." },
  { id: "tone", name: "Tone dial", source: "docs/rules/publishing-and-tools/F28B-Tone-and-Lethality-Dials.md", anchors: ["| **Tone** | Grounded | **Tense** | Harrowing |"],
    choices: [c("grounded", "Grounded"), c("tense", "Tense"), c("harrowing", "Harrowing")], default: "tense",
    effect: "How often and how hard the GM brings pressure. Adds no number." },
  { id: "lethality", name: "Lethality dial", source: "docs/rules/publishing-and-tools/F28B-Tone-and-Lethality-Dials.md", anchors: ["| **Lethality** | Forgiving | **Standard** | Unforgiving |"],
    choices: [c("forgiving", "Forgiving"), c("standard", "Standard"), c("unforgiving", "Unforgiving")], default: "standard",
    effect: "Deterioration boxes for an unstable character, and bundles Resolve and lingering injuries; the individual switches below override it." },
  { id: "resolve", name: "Resolve module", source: "docs/rules/publishing-and-tools/F28A-Hero-Resource-and-Shared-Resolve.md", anchors: ["Each player character has **Resolve**", "Team Resolve"],
    choices: [c("off", "Off"), c("individual", "Individual pool"), c("team", "Team Resolve")], default: "off",
    effect: "Individual pool: each character carries a Resolve box on the sheet. Team Resolve is one party pool the GM tracks." },
  { id: "lingering-injuries", name: "Lingering injuries", source: "docs/rules/core-rules/F13A-Lingering-Injuries.md", anchors: ["Lingering Injuries (optional addendum)"], ...onOff(),
    effect: "Shown on the sheet as campaign context." },
  { id: "mortality", name: "Death and taken-out variant", source: "docs/rules/characters/F07A-Personal-Identity-Age-and-Succession.md", anchors: ["| **Standard** | A character who reaches three boxes dies.", "| **Gentle** *(optional rule, approved 2026-12-01)* |", "| **No death** *(optional rule, approved 2026-12-01)* |"],
    choices: [c("standard", "Standard"), c("gentle", "Gentle"), c("no-death", "No death")], default: "standard",
    effect: "Shown on the sheet as campaign context." },
  { id: "group-conflict", name: "Group conflict at scale (forces)", source: "docs/rules/core-rules/F12C-Minor-NPCs-NPC-Groups-and-Group-Conflict.md", anchors: ["Group conflict at scale: forces"], ...onOff(),
    effect: "GM tool only." },
  { id: "anomalies", name: "Anomalies and optional horror", source: "docs/rules/world-systems/F25-Anomalies-and-Optional-Horror.md", anchors: ["## Optional module"], ...onOff(),
    effect: "Shown on the sheet as campaign context." },
  { id: "aging-review", name: "Long-campaign aging review", source: "docs/rules/characters/F07A-Personal-Identity-Age-and-Succession.md", anchors: ["Optional: long-campaign aging review"], ...onOff(),
    effect: "Play edits: the GM can log an aging review for a character aged 50 or older." },
  { id: "identity-prompts", name: "Personal identity prompts", source: "docs/rules/characters/F07A-Personal-Identity-Age-and-Succession.md", anchors: ["Personal identity prompts (optional)"], ...onOff(),
    effect: "The Background step offers the seven prompts. They have no mechanical effect." },
  { id: "circumstance-d20", name: "Circumstance D20 (R04)", source: "docs/rules/publishing-and-tools/F28B-Tone-and-Lethality-Dials.md", anchors: ["Circumstance D20 (R04)"], ...onOff(),
    effect: "GM tool only." },
  { id: "crafting-quality-risk", name: "Crafting quality-risk roll", source: "docs/rules/world-systems/F21-Crafting-and-Manufacturing.md", anchors: ["optional quality-risk roll"],
    choices: [c("guaranteed", "Guaranteed Standard"), c("quality-risk", "Quality-risk roll")], default: "guaranteed",
    effect: "Shown on the sheet as campaign context." },
  { id: "map-exploration", name: "Map-based exploration", source: "docs/rules/world-systems/F19D-Exploration-and-Extended-Activities.md", anchors: ["Optional map-based exploration"], ...onOff(),
    effect: "GM tool only." },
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

/** The choice in force for a rule: the switch if set, else the default. Lethality bundles two rules unless they are set directly. */
export function optionalRuleValue(switches: OptionalRuleSwitches, id: string): string {
  const rule = optionalRuleById(id);
  if (!rule) return "";
  const own = switches[id];
  if (own) return own;
  const lethality = switches.lethality ?? "standard";
  if (id === "resolve" && lethality === "forgiving") return "individual";
  if (id === "lingering-injuries" && lethality === "unforgiving") return "on";
  return rule.default;
}

/** Only what differs from the default, as "Name: Choice" lines, so a default campaign shows nothing. */
export function activeOptionalRules(switches: OptionalRuleSwitches): { id: string; name: string; label: string }[] {
  return OPTIONAL_RULES.flatMap((r) => {
    const v = optionalRuleValue(switches, r.id);
    return v === r.default ? [] : [{ id: r.id, name: r.name, label: r.choices.find((x) => x.id === v)?.label ?? v }];
  });
}
