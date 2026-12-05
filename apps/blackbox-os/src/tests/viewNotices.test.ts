import { describe, expect, it } from "vitest";
import { diffView } from "../lib/viewNotices";
import type { CachedView } from "../lib/profiles";

const base = (o: Partial<CachedView> = {}): CachedView => ({ name: "Ada", campaignId: "c1", characterId: "p1", clues: [], evidence: [], maps: [], contacts: [], mail: [], missions: [], combat: null, ...o });

describe("diffView", () => {
  it("says nothing on the first sync or for another character", () => {
    expect(diffView(null, base({ clues: [{ id: "a", title: "T", text: "", where: "" }] }))).toEqual([]);
    expect(diffView(base({ characterId: "p2" }), base({ clues: [{ id: "a", title: "T", text: "", where: "" }] }))).toEqual([]);
  });
  it("announces new clues, evidence, maps, contacts, jobs and incoming mail", () => {
    const next = base({
      clues: [{ id: "c", title: "Torn badge", text: "", where: "" }],
      evidence: [{ id: "e", title: "Photo", body: "", assets: [] }],
      maps: [{ id: "m", name: "Dock", source: "", era: "core", live: false, assets: [], pins: [] }],
      contacts: [{ id: "k", name: "Vee", occupation: "", affiliation: "", reach: "", location: "" }],
      mail: [{ id: "x", direction: "in", from: "GM" } as never, { id: "y", direction: "out", from: "Ada" } as never],
    });
    expect(diffView(base(), next).map((n) => n.title)).toEqual(["New clue", "New evidence", "New map", "New contact", "New message"]);
  });
  it("does not announce what the older GM Command never sent", () => {
    expect(diffView({ ...base(), clues: undefined }, base({ clues: [{ id: "c", title: "T", text: "", where: "" }] }))).toEqual([]);
  });
  it("announces combat start, rounds, your turn and the end, using only round and turn flag", () => {
    expect(diffView(base(), base({ combat: { round: 1, yourTurn: false } })).map((n) => n.title)).toEqual(["Combat begins"]);
    expect(diffView(base({ combat: { round: 1, yourTurn: false } }), base({ combat: { round: 2, yourTurn: true } })).map((n) => n.title)).toEqual(["Round 2 begins", "It's your turn"]);
    expect(diffView(base({ combat: { round: 2, yourTurn: true } }), base()).map((n) => n.title)).toEqual(["Combat ended"]);
    expect(diffView({ ...base(), combat: undefined }, base({ combat: { round: 1, yourTurn: false } }))).toEqual([]);
  });
});
