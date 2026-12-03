import type { Character } from "./characters.svelte";

/**
 * What a player device may hold of a character sheet (B2). An explicit allow-list: a field that is not named
 * here is never sent, so a new GM-only field added to `Character` later stays private by default.
 * Left out on purpose: GM notes, GM-approved gear and the GM-build flag, campaign file rules, starting faction
 * standing, advancement ledgers and assessments, history, and campaign identity.
 */
export const PLAYER_SHEET_FIELDS = [
  "name", "player", "occupation", "concept", "background", "setting", "tier", "startingAge", "portrait",
  "attributes", "skills", "competencies", "health", "stamina", "stress", "injury", "conditions",
  "armor", "armorWorn", "resolve", "identityPrompts", "dossier", "sheetTables",
] as const satisfies readonly (keyof Character)[];

export type PlayerSheet = Pick<Character, (typeof PLAYER_SHEET_FIELDS)[number]> & { sheetId: string };

export function playerSheet(c: Character): PlayerSheet {
  const out: Record<string, unknown> = { sheetId: c.id };
  for (const k of PLAYER_SHEET_FIELDS) out[k] = JSON.parse(JSON.stringify(c[k] ?? null));
  return out as PlayerSheet;
}
