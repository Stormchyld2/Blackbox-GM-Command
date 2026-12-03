/**
 * What the GM shares with one character: handouts as evidence, and NPCs as contacts. Both are allow-lists built on the GM host,
 * so nothing GM-only is ever in the data a player device receives (F31, F33). A handout is shared only when the GM marks it
 * revealed, and only to the characters it names (blank means the whole party). An NPC becomes a contact only when the GM turns
 * sharing on for it, and only the fields the GM wrote for the player are sent: never the faction, standing, attitude, archetype,
 * visibility or GM notes.
 */
type Row = { id: string } & Record<string, string | number | boolean>;

const names = (v: unknown) => String(v ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
/** Blank means the whole party; otherwise the character must be named (by name or id). */
export const sharedWith = (to: unknown, characterId: string, name: string): boolean => {
  const t = names(to);
  return !t.length || t.includes(characterId.toLowerCase()) || (!!name && t.includes(name.trim().toLowerCase()));
};

export interface SharedAsset { id: string; mime: string; size: number }
export interface SharedEvidence { id: string; title: string; body: string; assets: SharedAsset[] }
export interface SharedContact { id: string; name: string; occupation: string; affiliation: string; reach: string; location: string }

/** `assetOf` turns a handout's local image id into the content-hashed file the server grants, or undefined when it cannot be sent. */
export function playerEvidence(handouts: Row[], characterId: string, name: string, assetOf: (localImageId: string) => SharedAsset | undefined): SharedEvidence[] {
  return handouts
    .filter((h) => h.revealed === true && sharedWith(h.to, characterId, name))
    .map((h) => ({
      id: h.id,
      title: String(h.title ?? ""),
      body: String(h.body ?? ""),
      assets: String(h.images ?? "").split(",").map((s) => s.trim()).filter(Boolean).map(assetOf).filter((a): a is SharedAsset => !!a),
    }));
}

export function playerContacts(npcs: Row[], characterId: string, name: string): SharedContact[] {
  return npcs
    .filter((n) => n.shareContact === true && sharedWith(n.contactTo, characterId, name))
    .map((n) => ({
      id: n.id,
      name: String(n.name ?? ""),
      occupation: String(n.contactOccupation ?? ""),
      affiliation: String(n.contactAffiliation ?? ""),
      reach: String(n.contactReach ?? ""),
      location: String(n.contactLocation ?? ""),
    }));
}

/** The files a character is granted, de-duplicated by content hash. */
export const grantedAssets = (evidence: SharedEvidence[]): SharedAsset[] => [...new Map(evidence.flatMap((e) => e.assets).map((a) => [a.id, a])).values()];
