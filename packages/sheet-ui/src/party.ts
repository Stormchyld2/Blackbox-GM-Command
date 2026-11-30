/** How a sheet is linked to a party member; supplied by the host app (GM Command's campaign). */
export type PartyPatch = {
  name: string;
  player: string;
  hp: number;
  maxHp: number;
  stress: number;
  injury: string;
};

export interface PartyLink {
  /** Whether a party member with this ID exists. */
  has(id: string): boolean;
  edit(id: string, patch: PartyPatch): void;
  /** Add a party member and return its ID. */
  add(patch: PartyPatch): string;
}
