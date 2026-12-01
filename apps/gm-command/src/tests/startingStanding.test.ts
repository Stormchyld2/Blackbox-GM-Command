import { beforeEach, describe, expect, it } from "vitest";
import { campaign } from "../lib/campaign.svelte";

beforeEach(() => campaign.replace(null));

describe("starting faction standing in the shared campaign file", () => {
  it("shares only player-visible, verified standings; GM-only and rumor standings never leave", () => {
    const fid = campaign.addFaction();
    campaign.editFaction(fid, { name: "Harbor Union" });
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
  it("is empty when the campaign has no factions", () => {
    expect(campaign.shareFile().startingStanding).toBeUndefined();
  });
});
