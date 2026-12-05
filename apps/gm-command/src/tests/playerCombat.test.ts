import { describe, expect, it } from "vitest";
import { playerCombat } from "../lib/playerCombat";

const enc = (o = {}) => ({ status: "active", round: 3, turnId: "b", combatants: [{ id: "a", name: "Ada", kind: "pc" }, { id: "b", name: "Mara", kind: "pc" }, { id: "c", name: "Thug", kind: "npc" }], ...o });

describe("playerCombat", () => {
  it("is null when nothing is active", () => {
    expect(playerCombat([enc({ status: "planning" }), enc({ status: "ended" })], "Ada")).toBeNull();
  });
  it("sends only the round and whether it is this character's turn", () => {
    expect(playerCombat([enc()], "Mara")).toEqual({ round: 3, yourTurn: true });
    expect(playerCombat([enc()], "ada")).toEqual({ round: 3, yourTurn: false });
    expect(Object.keys(playerCombat([enc()], "Ada")!).sort()).toEqual(["round", "yourTurn"]);
  });
  it("never claims an NPC's turn for a player with the same name", () => {
    expect(playerCombat([enc({ turnId: "c" })], "Thug")).toEqual({ round: 3, yourTurn: false });
  });
});
