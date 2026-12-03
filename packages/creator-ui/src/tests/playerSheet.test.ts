import { describe, expect, it } from "vitest";
import { blankCharacter, PLAYER_SHEET_FIELDS, playerSheet } from "@blackbox/sheet-ui";

describe("playerSheet allow-list", () => {
  const c = blankCharacter({
    name: "Ana", occupation: "Medic", notes: "GM secret", gmBuild: true, approved: ["rare-gun"],
    startingStanding: [{ factionId: "f1", value: 5 } as never], campaignId: "camp-1", campaignName: "Secret campaign",
    conditions: ["Unwell"], campaignRules: { x: true } as never, history: [{ x: 1 } as never],
  });
  it("carries the sheet the player owns and the conditions", () => {
    const s = playerSheet(c);
    expect(s.name).toBe("Ana");
    expect(s.occupation).toBe("Medic");
    expect(s.conditions).toEqual(["Unwell"]);
    expect(s.sheetId).toBe(c.id);
  });
  it("never carries GM-only or internal fields", () => {
    const text = JSON.stringify(playerSheet(c));
    for (const secret of ["GM secret", "rare-gun", "Secret campaign", "camp-1", "gmBuild", "startingStanding", "campaignRules", "ledger", "assessments", "notes"]) {
      expect(text).not.toContain(secret);
    }
  });
  it("sends only the named fields plus the sheet id, and copies rather than shares", () => {
    const s = playerSheet(c);
    expect(Object.keys(s).sort()).toEqual([...PLAYER_SHEET_FIELDS, "sheetId"].sort());
    s.conditions.push("Ill");
    expect(c.conditions).toEqual(["Unwell"]);
  });
});
