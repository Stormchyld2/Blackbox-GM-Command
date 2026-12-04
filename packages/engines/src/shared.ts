/**
 * What the GM shares with one character: handouts as evidence, and NPCs as contacts. Both are allow-lists built on the GM host,
 * so nothing GM-only is ever in the data a player device receives (F31, F33). A handout is shared only when the GM marks it
 * revealed, and only to the characters it names (blank means the whole party). An NPC becomes a contact only when the GM turns
 * sharing on for it, and only the fields the GM wrote for the player are sent: never the faction, standing, attitude, archetype,
 * visibility or GM notes.
 */
import { fogKey, normalizeFog, pointRevealed, type Fog } from "./fog";

type Row = { id: string } & Record<string, string | number | boolean>;

const names = (v: unknown) => String(v ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
/** Blank means the whole party; otherwise the character must be named (by name or id). */
export const sharedWith = (to: unknown, characterId: string, name: string): boolean => {
  const t = names(to);
  return !t.length || t.includes(characterId.toLowerCase()) || (!!name && t.includes(name.trim().toLowerCase()));
};

export interface SharedAsset { id: string; mime: string; size: number }
export interface SharedEvidence { id: string; title: string; body: string; assets: SharedAsset[] }
/** A clue as a player sees it: only the three player-facing fields the GM wrote. Never the GM's evidence text, conclusion, source, reliability, links or notes. */
export interface SharedClue { id: string; title: string; text: string; where: string }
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

/** Clues the GM turned sharing on for. Only the player-facing title, text and place are sent; if the GM wrote neither title nor text, nothing is sent. */
export function playerClues(clues: Row[], characterId: string, name: string): SharedClue[] {
  return clues
    .filter((c) => c.shareClue === true && sharedWith(c.clueTo, characterId, name))
    .map((c) => ({ id: c.id, title: String(c.clueTitle ?? "").trim(), text: String(c.clueText ?? "").trim(), where: String(c.clueWhere ?? "").trim() }))
    .filter((c) => c.title || c.text);
}

/** A pin the GM chose to show players: position, number, label and category only. Never the note, the link or GM-only pins. */
export interface SharedPin { id: string; n: number; x: number; y: number; label: string; category: string }
export interface SharedMap { id: string; name: string; source: string; era: string; /** The GM is showing this map to the table right now (Live Map). */ live: boolean; assets: SharedAsset[]; pins: SharedPin[] }
export interface MapInput { id: string; name: string; source: string; era: string; revealed: boolean; live?: boolean; to: string; imageId: string; fog?: Fog; pins: { id: string; n: number; x: number; y: number; label: string; category: string; gmOnly: boolean; showPlayers: boolean }[] }

/**
 * The maps one character may hold. A map is shared only when the GM revealed it, and only to the characters it names (blank means
 * the whole party). The image is the clean source map. Only pins the GM turned on for players are sent, and only their label and
 * place: hidden pins, GM-only pins, pin notes and links never appear in what a player device receives.
 */
export function playerMaps(maps: MapInput[], characterId: string, name: string, assetOf: (localImageId: string) => SharedAsset | undefined): SharedMap[] {
  return maps.filter((m) => m.revealed && sharedWith(m.to, characterId, name)).map((m) => {
    // With fog on, the player's picture is the fogged render, which the host prepares under its own key; the clean image is never offered.
    const fog = normalizeFog(m.fog);
    const a = m.imageId ? assetOf(fog.enabled ? fogKey(m.id, fog) : m.imageId) : undefined;
    return {
      id: m.id, name: m.name, source: m.source, era: m.era, live: m.live === true, assets: a ? [a] : [],
      pins: m.pins.filter((p) => p.showPlayers && !p.gmOnly && pointRevealed(fog, p.x, p.y)).map((p) => ({ id: p.id, n: p.n, x: p.x, y: p.y, label: p.label, category: p.category })),
    };
  });
}

/** The files a character is granted, de-duplicated by content hash. */
export const grantedAssets = (evidence: { assets: SharedAsset[] }[]): SharedAsset[] => [...new Map(evidence.flatMap((e) => e.assets).map((a) => [a.id, a])).values()];
