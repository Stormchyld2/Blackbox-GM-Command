import { describe, expect, it } from "vitest";
import { CAMPAIGN_FILE_FORMAT, CAMPAIGN_FILE_VERSION, campaignFileJson, campaignFileName, parseCampaignShareFile, seedFromCampaign, type CampaignFile } from "@blackbox/sheet-ui";
import { normalizeCharacter } from "@blackbox/sheet-ui";

const file: CampaignFile = { id: "camp-1", name: "Cold Harbor", era: "dead-zone", tier: "constrained", optionalRules: "Slow healing", complexity: { manifestVersion: "1.0.3", preset: "standard", activeOptionIds: [] }, issuedAt: "2026-11-30T10:00:00.000Z" };

describe("campaign file", () => {
  it("round-trips era, tier and optional rules, and seeds a character from them", () => {
    const parsed = parseCampaignShareFile(campaignFileJson(file));
    expect(parsed).toEqual({ ok: true, file });
    expect(seedFromCampaign(file)).toEqual({ setting: "DZ", tier: "constrained", tierSource: "campaign", campaignId: "camp-1", campaignName: "Cold Harbor", startingStanding: [], campaignRules: {}, complexity: file.complexity });
    expect(campaignFileName(file)).toBe("cold-harbor.blackbox-campaign-file.json");
  });
  it("carries starting faction standing only when set, drops bad entries, clamps to the rules range, and seeds characters", () => {
    const withStanding: CampaignFile = { ...file, startingStanding: [{ faction: "Harbor Union", audience: "the crew", value: 3 }] };
    const parsed = parseCampaignShareFile(campaignFileJson(withStanding));
    expect(parsed).toEqual({ ok: true, file: withStanding });
    const messy = parseCampaignShareFile(JSON.stringify({ format: CAMPAIGN_FILE_FORMAT, version: CAMPAIGN_FILE_VERSION, ...file, startingStanding: [{ faction: "A", audience: "B", value: 99 }, { faction: "", audience: "B", value: 1 }, { faction: "C", audience: "D", value: "x" }, 7] }));
    expect(messy).toMatchObject({ ok: true, file: { startingStanding: [{ faction: "A", audience: "B", value: 10 }] } });
    expect(normalizeCharacter({ ...seedFromCampaign(withStanding) }).startingStanding).toEqual(withStanding.startingStanding);
    expect(normalizeCharacter({}).startingStanding).toEqual([]);
  });
  it("carries optional rule switches, drops unknown ones, and seeds a character with them", () => {
    const withRules: CampaignFile = { ...file, optionalRuleSwitches: { tone: "harrowing", anomalies: "on" } };
    expect(parseCampaignShareFile(campaignFileJson(withRules))).toEqual({ ok: true, file: withRules });
    const messy = parseCampaignShareFile(JSON.stringify({ format: CAMPAIGN_FILE_FORMAT, version: CAMPAIGN_FILE_VERSION, ...file, optionalRuleSwitches: { tone: "grim", nope: "on", anomalies: "on" } }));
    expect(messy).toMatchObject({ ok: true, file: { optionalRuleSwitches: { anomalies: "on" } } });
    expect(normalizeCharacter({ ...seedFromCampaign(withRules) }).campaignRules).toEqual({ tone: "harrowing", anomalies: "on" });
    expect(normalizeCharacter({}).campaignRules).toEqual({});
  });

  it("round-trips the F28 manifest, defaults legacy files to Standard, and rejects unknown module IDs", () => {
    const legacy = { ...file };
    delete (legacy as Partial<CampaignFile>).complexity;
    const legacyParsed = parseCampaignShareFile(campaignFileJson(legacy));
    expect(legacyParsed).toMatchObject({ ok: true, file: { complexity: { manifestVersion: "1.0.3", preset: "standard", activeOptionIds: [] } } });
    const oldManifest = parseCampaignShareFile(campaignFileJson({ ...file, complexity: { manifestVersion: "1.0.2", preset: "advanced", activeOptionIds: [] } }));
    expect(oldManifest).toMatchObject({ ok: true, file: { complexity: { manifestVersion: "1.0.2", preset: "advanced" } } });
    const invalid = parseCampaignShareFile(campaignFileJson({ ...file, complexity: { manifestVersion: "1.0.3", preset: "custom", activeOptionIds: ["unknown:module"] } }));
    expect(invalid).toMatchObject({ ok: false, error: expect.stringContaining("unknown, incompatible or unapproved") });
  });

  it("rejects campaign files that enable proposed optional procedures", () => {
    const proposed = parseCampaignShareFile(campaignFileJson({ ...file, optionalRuleSwitches: { resolve: "individual" } }));
    expect(proposed).toMatchObject({ ok: false, error: expect.stringContaining("unapproved") });
  });

  it("says why a file is refused", () => {
    const bad = (o: object) => parseCampaignShareFile(JSON.stringify({ format: CAMPAIGN_FILE_FORMAT, version: CAMPAIGN_FILE_VERSION, ...file, ...o }));
    expect(parseCampaignShareFile("nope")).toMatchObject({ ok: false, error: expect.stringContaining("not a campaign file") });
    expect(parseCampaignShareFile(JSON.stringify({ format: "blackbox-character" }))).toMatchObject({ ok: false, error: expect.stringContaining("not a Blackbox campaign file") });
    expect(bad({ version: 2 })).toMatchObject({ ok: false, error: expect.stringContaining("newer version") });
    expect(bad({ id: "" })).toMatchObject({ ok: false, error: expect.stringContaining("no campaign id") });
    expect(bad({ era: "mars" })).toMatchObject({ ok: false, error: expect.stringContaining("era") });
    expect(bad({ tier: "rich" })).toMatchObject({ ok: false, error: expect.stringContaining("tier") });
  });
  it("a character keeps where its tier came from, and a stray campaign source falls back to the player", () => {
    const c = normalizeCharacter({ ...seedFromCampaign(file) });
    expect(c).toMatchObject({ tier: "constrained", tierSource: "campaign", campaignId: "camp-1", campaignName: "Cold Harbor" });
    expect(normalizeCharacter({ tierSource: "campaign" }).tierSource).toBe("player");
    expect(normalizeCharacter({}).tierSource).toBe("player");
  });
});
