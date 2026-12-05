/**
 * What one player may know about a running fight: that it is on, which round,
 * and whether it is their character's turn. Never combatant names, scores,
 * health or anything else on the Encounters board (GM-only).
 */
export interface PlayerCombat { round: number; yourTurn: boolean }

interface EncounterLike { status: string; round: number; turnId: string; combatants: { id: string; name: string; kind: string }[] }

export function playerCombat(encounters: EncounterLike[], characterName: string): PlayerCombat | null {
  const e = encounters.find((x) => x.status === "active");
  if (!e) return null;
  const turn = e.combatants.find((c) => c.id === e.turnId);
  const mine = !!turn && turn.kind === "pc" && !!characterName.trim() && turn.name.trim().toLowerCase() === characterName.trim().toLowerCase();
  return { round: e.round, yourTurn: mine };
}
