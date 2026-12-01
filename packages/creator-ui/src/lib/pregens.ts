import { occupationById, type SkillAllocation } from "@blackbox/engines";
import { reference, type PregenEntry } from "@blackbox/rules";
import type { Character } from "@blackbox/sheet-ui";

/** The pregenerated characters, read from the rules (notes/PREGENERATED-CHARACTERS.md). */
export const PREGENS: PregenEntry[] = reference.pregens;

/**
 * The character a pregen becomes: attributes, skill allocation, competencies, ordinary kit,
 * background and relationship as written. Funds, contact availability and access stay GM-set,
 * so cash is 0 and the rules text is kept as the contact and access lines to confirm.
 * A campaign file only links the character to its campaign (rules and standing); era and tier
 * stay Blackbox Protocol and ordinary, because that is how the pregens were built.
 */
export function pregenSeed(p: PregenEntry, campaign: Partial<Character> = {}): Partial<Character> {
  const skills: Record<string, SkillAllocation> = {};
  for (const [skill, points] of p.occupational) skills[skill] = { occupational: points, personal: skills[skill]?.personal ?? 0 };
  for (const [skill, points] of p.personal) skills[skill] = { occupational: skills[skill]?.occupational ?? 0, personal: points };
  const grants = new Map(occupationById(p.occupationId)?.grants ?? []);
  // Only levels above the free occupational grant are personal acquisitions.
  const competencies = Object.fromEntries(p.competencies.filter(([id, level]) => level > (grants.get(id) ?? 0)));
  return {
    ...(campaign.campaignId ? { campaignId: campaign.campaignId, campaignName: campaign.campaignName, startingStanding: campaign.startingStanding ?? [], campaignRules: campaign.campaignRules ?? {} } : {}),
    origin: "pregen",
    name: p.name,
    player: "",
    occupation: p.occupation,
    occupationId: p.occupationId,
    setting: "BP",
    tier: "ordinary",
    tierSource: "player",
    excluded: [],
    omitted: [],
    competencies,
    attributes: { ...p.attributes },
    skills,
    concept: p.concept,
    background: `${p.background}\n\nRelationship: ${p.relationship}\n\nImmediate goal and complication: ${p.goal}`,
    contact: p.contact,
    access: p.access,
    notes: `Pregenerated character. Finances and obligations: ${p.finances} Confirm the funds, contact availability and access with the GM before play.`,
    cash: 0,
  };
}
