import { beforeEach, describe, expect, it } from "vitest";
import { campaign, parseCampaignFile } from "../lib/campaign.svelte";

beforeEach(() => campaign.replace(null));

describe("starting faction standing in the shared campaign file", () => {
  it("shares only player-visible, verified standings; GM-only and rumor standings never leave", () => {
    const fid = campaign.addFaction();
    campaign.editFaction(fid, { name: "Harbor Union", visibility: "players" });
    const f = () => campaign.value.factions[0];
    const a = campaign.addStanding(fid);
    campaign.editStanding(fid, a, { audience: "The crew", visibility: "players", verified: "Verified" });
    f().standings[0].value = 3;
    const b = campaign.addStanding(fid);
    campaign.editStanding(fid, b, { audience: "Secret ally", visibility: "gm", verified: "Verified" });
    f().standings[1].value = 9;
    const c = campaign.addStanding(fid);
    campaign.editStanding(fid, c, { audience: "Dock rumor", visibility: "players", verified: "Rumor" });
    f().standings[2].value = -5;
    expect(campaign.shareFile().startingStanding).toEqual([{ faction: "Harbor Union", audience: "The crew", value: 3 }]);
  });
  it("never exports a hidden faction or a linked hidden audience", () => {
    const hidden = campaign.addFaction();
    campaign.editFaction(hidden, { name: "Secret organization" });
    const publicId = campaign.addFaction();
    campaign.editFaction(publicId, { name: "Public organization", visibility: "players" });
    const a = campaign.addStanding(hidden);
    campaign.editStanding(hidden, a, { audience: "Party", visibility: "players" });
    const b = campaign.addStanding(publicId);
    campaign.setAudienceFaction(publicId, b, hidden);
    campaign.editStanding(publicId, b, { visibility: "players" });
    expect(campaign.shareFile().startingStanding).toBeUndefined();
    expect(JSON.stringify(campaign.shareFile())).not.toContain("Secret organization");
  });
  it("is empty when the campaign has no factions", () => {
    expect(campaign.shareFile().startingStanding).toBeUndefined();
  });
});

describe("optional rule switches in the shared campaign file", () => {
  it("lists only non-default switches, and nothing for a default campaign", () => {
    expect(campaign.shareFile().optionalRuleSwitches).toBeUndefined();
    campaign.update({ optionalRuleSwitches: { tone: "harrowing" } });
    expect(campaign.shareFile().optionalRuleSwitches).toEqual({ tone: "harrowing" });
  });
  it("drops unknown ids and choices when a campaign file is loaded", () => {
    const next = parseCampaignFile(JSON.stringify({ app: "blackbox-gm-command", campaign: { optionalRuleSwitches: { tone: "grim", anomalies: "on", nope: "on" } } })).campaign;
    expect(next.optionalRuleSwitches).toEqual({ anomalies: "on" });
  });
});

describe("campaign import validation", () => {
  const file = (campaign: unknown, version = 2) => JSON.stringify({app:"blackbox-gm-command",version,campaign});
  it("rejects future formats and malformed lists", () => {
    expect(() => parseCampaignFile(file({}, 99))).toThrow("Unsupported campaign version");
    expect(() => parseCampaignFile(file({npcs:[null]}))).toThrow("Invalid");
  });
  it("rejects duplicate record and standing-event ids", () => {
    expect(() => parseCampaignFile(file({npcs:[{id:"x"},{id:"x"}]}))).toThrow("Duplicate ID");
    expect(() => parseCampaignFile(file({factions:[{standings:[{events:[{id:"x"}]},{events:[{id:"x"}]}]}]}))).toThrow("Duplicate standing event ID");
  });
});
