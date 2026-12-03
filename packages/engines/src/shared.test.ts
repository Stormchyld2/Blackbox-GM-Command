import { describe, expect, it } from "vitest";
import { grantedAssets, playerContacts, playerEvidence, playerClues, playerMaps, sharedWith } from "./index";

const A1 = "a".repeat(64), A2 = "b".repeat(64);
const assetOf = (id: string) => (id === "img1" ? { id: A1, mime: "image/png", size: 10 } : id === "img2" ? { id: A2, mime: "image/jpeg", size: 20 } : undefined);
const handout = (o: Record<string, string | number | boolean> = {}) => ({ id: "h1", title: "Manifest", body: "Crate 4 left at dawn.", revealed: true, images: "img1", to: "", revealedAt: "2026-12-01", ...o });
const npc = (o: Record<string, string | number | boolean> = {}) => ({
  id: "n1", name: "Mara Voss", archetype: "Fixer", tier: "Expert", attitude: "Hostile", location: "Docks", faction: "Dock Union", factionId: "f1", toward: "The party",
  standing: -7, visibility: "gm", notes: "SECRET: sells us out to ORG-02", shareContact: true, contactTo: "", contactOccupation: "Harbor clerk", contactAffiliation: "Port office",
  contactReach: "Pier 3, ask for Mara", contactLocation: "Port Aldane", ...o,
});

describe("shared evidence", () => {
  it("shares only revealed handouts, with text and the files the server can grant", () => {
    const out = playerEvidence([handout(), handout({ id: "h2", revealed: false, title: "Unrevealed" }), handout({ id: "h3", images: "img2, missing, img1" })], "ana", "Ana", assetOf);
    expect(out.map((e) => e.id)).toEqual(["h1", "h3"]);
    expect(out[0]).toEqual({ id: "h1", title: "Manifest", body: "Crate 4 left at dawn.", assets: [{ id: A1, mime: "image/png", size: 10 }] });
    expect(out[1]!.assets.map((a) => a.id)).toEqual([A2, A1]);
  });
  it("names characters: blank is the whole party, otherwise only those named", () => {
    expect(sharedWith("", "ana", "Ana")).toBe(true);
    expect(sharedWith(" Ben , ANA ", "ana", "Someone")).toBe(true);
    expect(sharedWith("Ben", "ana", "Ana")).toBe(false);
    const h = [handout({ to: "Ben Okoye" })];
    expect(playerEvidence(h, "ana", "Ana Reyes", assetOf)).toEqual([]);
    expect(playerEvidence(h, "ben", "Ben Okoye", assetOf).length).toBe(1);
  });
  it("sends only the allow-listed fields", () => {
    const e = playerEvidence([handout()], "ana", "Ana", assetOf)[0]!;
    expect(Object.keys(e).sort()).toEqual(["assets", "body", "id", "title"]);
    expect(JSON.stringify(e)).not.toContain("revealedAt");
  });
  it("lists each granted file once", () => {
    const out = playerEvidence([handout(), handout({ id: "h2" })], "ana", "Ana", assetOf);
    expect(grantedAssets(out)).toEqual([{ id: A1, mime: "image/png", size: 10 }]);
  });
});

describe("shared contacts", () => {
  it("shares only NPCs the GM turned sharing on for, and never GM-only details", () => {
    const out = playerContacts([npc(), npc({ id: "n2", shareContact: false, name: "Hidden" })], "ana", "Ana");
    expect(out).toEqual([{ id: "n1", name: "Mara Voss", occupation: "Harbor clerk", affiliation: "Port office", reach: "Pier 3, ask for Mara", location: "Port Aldane" }]);
    const raw = JSON.stringify(out);
    for (const secret of ["SECRET", "Dock Union", "Hostile", "Fixer", "Expert", "standing", "faction", "-7", "ORG-02", "Docks"]) expect(raw).not.toContain(secret);
  });
  it("respects who the contact is shared with", () => {
    const n = [npc({ contactTo: "Ben Okoye" })];
    expect(playerContacts(n, "ana", "Ana Reyes")).toEqual([]);
    expect(playerContacts(n, "ben", "Ben Okoye").length).toBe(1);
  });
});

describe("playerMaps", () => {
  const pin = (o = {}) => ({ id: "p", n: 1, x: 0.1, y: 0.2, label: "Pier", category: "shop", gmOnly: false, showPlayers: true, ...o });
  const map = (o = {}) => ({ id: "m1", name: "Harbor", source: "", era: "", revealed: true, to: "", imageId: "img", pins: [pin(), pin({ id: "q", showPlayers: false }), pin({ id: "r", gmOnly: true })], ...o });
  const asset = () => ({ id: "h".repeat(64), mime: "image/png", size: 8 });
  it("sends revealed maps with only the player-visible pins and no notes or flags", () => {
    const r = playerMaps([map()] as never, "ana", "Ana", asset);
    expect(r).toEqual([{ id: "m1", name: "Harbor", source: "", era: "", live: false, assets: [asset()], pins: [{ id: "p", n: 1, x: 0.1, y: 0.2, label: "Pier", category: "shop" }] }]);
  });
  it("marks the live map and never a hidden one", () => {
    expect(playerMaps([map({ live: true })] as never, "ana", "Ana", asset)[0]!.live).toBe(true);
    expect(playerMaps([map({ live: true, revealed: false })] as never, "ana", "Ana", asset)).toEqual([]);
  });
  it("skips hidden maps and maps for other characters, and survives a missing image", () => {
    expect(playerMaps([map({ revealed: false })] as never, "ana", "Ana", asset)).toEqual([]);
    expect(playerMaps([map({ to: "Ben" })] as never, "ana", "Ana", asset)).toEqual([]);
    expect(playerMaps([map({ to: "ana" })] as never, "ana", "Ana", asset)).toHaveLength(1);
    expect(playerMaps([map()] as never, "ana", "Ana", () => undefined)[0]!.assets).toEqual([]);
  });
});

describe("playerClues", () => {
  const clue = (o: Record<string, string | number | boolean> = {}) => ({ id: "c1", description: "SECRET: the captain forged it", conclusion: "Captain is guilty", source: "Informant", reliability: "Solid", shareClue: true, clueTo: "", clueTitle: "Torn ledger page", clueText: "Three crates are marked in red.", clueWhere: "Behind the dock office", ...o });
  it("sends only the three player-facing fields, never the GM's own clue fields", () => {
    expect(playerClues([clue()], "ana", "Ana")).toEqual([{ id: "c1", title: "Torn ledger page", text: "Three crates are marked in red.", where: "Behind the dock office" }]);
    const raw = JSON.stringify(playerClues([clue()], "ana", "Ana"));
    for (const secret of ["SECRET", "Captain", "Informant", "Solid"]) expect(raw).not.toContain(secret);
  });
  it("shares only when the GM turned it on and the character is named, and sends nothing with no player text", () => {
    expect(playerClues([clue({ shareClue: false })], "ana", "Ana")).toEqual([]);
    expect(playerClues([clue({ clueTo: "Ben" })], "ana", "Ana")).toEqual([]);
    expect(playerClues([clue({ clueTo: "ana" })], "ana", "Ana")).toHaveLength(1);
    expect(playerClues([clue({ clueTitle: "", clueText: "  " })], "ana", "Ana")).toEqual([]);
  });
});
