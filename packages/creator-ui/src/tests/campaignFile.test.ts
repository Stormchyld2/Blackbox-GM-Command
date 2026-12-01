import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import { tick } from "svelte";
import { campaignFileJson, type CampaignFile } from "@blackbox/sheet-ui";
import Creator from "../Creator.svelte";
import { campaignContext, characters, session, wizard } from "../lib/creator.svelte";
import { rollContext } from "../lib/rollContext.svelte";

const file: CampaignFile = { id: "camp-1", name: "Cold Harbor", era: "dead-zone", tier: "constrained", optionalRules: "Slow healing\nNo luck points", issuedAt: "2026-11-30T10:00:00.000Z" };

beforeEach(() => {
  characters.list = [];
  characters.selectedId = "";
  campaignContext.clear();
  campaignContext.managed = false;
  session.setGm(false);
  wizard.go("setting");
  rollContext.reset();
});

const importFile = async (text: string) => {
  await fireEvent.change(screen.getByTestId("campaign-file-input"), { target: { files: [new File([text], "c.json", { type: "application/json" })] } });
  await tick();
};

describe("GM campaign file in the creator", () => {
  it("imports, shows the campaign, and seeds new characters with its era and tier", async () => {
    render(Creator);
    await importFile(campaignFileJson(file));
    await waitFor(() => expect(screen.getByTestId("campaign-chip").textContent).toContain("Cold Harbor"));
    expect(screen.getByTestId("campaign-chip").textContent).toContain("Dead Zone");
    expect(screen.getByTestId("campaign-chip").textContent).toContain("constrained");
    await fireEvent.click(screen.getByTestId("start"));
    await tick();
    const c = characters.list[0];
    expect(c).toMatchObject({ setting: "DZ", tier: "constrained", tierSource: "campaign", campaignId: "camp-1", campaignName: "Cold Harbor" });
    expect((screen.getByTestId("setting-DZ") as HTMLInputElement).checked).toBe(true);
    expect(screen.getByTestId("campaign-rules").textContent).toContain("No luck points");
  });

  it("shows starting faction standing on the background step only when the file sets one, and prints it", async () => {
    render(Creator);
    await importFile(campaignFileJson({ ...file, startingStanding: [{ faction: "Harbor Union", audience: "the crew", value: 3 }] }));
    await waitFor(() => expect(screen.getByTestId("campaign-chip")).toBeTruthy());
    await fireEvent.click(screen.getByTestId("start"));
    await tick();
    expect(characters.list[0].startingStanding).toEqual([{ faction: "Harbor Union", audience: "the crew", value: 3 }]);
    wizard.go("background");
    await tick();
    expect(screen.getByTestId("start-standing").textContent).toContain("Harbor Union toward the crew: +3");
    wizard.go("review");
    await tick();
    expect(screen.getByTestId("ps-standing").textContent).toContain("Harbor Union toward the crew +3");
  });

  it("shows the identity prompts only when the campaign turns them on, and prints answers and the active rules", async () => {
    render(Creator);
    await importFile(campaignFileJson({ ...file, optionalRuleSwitches: { "identity-prompts": "on", tone: "harrowing" } }));
    await waitFor(() => expect(screen.getByTestId("campaign-chip")).toBeTruthy());
    await fireEvent.click(screen.getByTestId("start"));
    await tick();
    wizard.go("background");
    await tick();
    await fireEvent.input(screen.getByTestId("prompt-Manner"), { target: { value: "Quiet, watches doors" } });
    expect(characters.list[0].identityPrompts.Manner).toBe("Quiet, watches doors");
    wizard.go("review");
    await tick();
    expect(screen.getByTestId("ps-rules").textContent).toContain("Tone dial: Harrowing");
    expect(screen.getByTestId("p5-prompts").textContent).toContain("Quiet, watches doors");
  });

  it("shows no prompts and no rules line for a default campaign", async () => {
    render(Creator);
    await fireEvent.click(screen.getByTestId("start"));
    wizard.go("background");
    await tick();
    expect(screen.queryByTestId("prompt-Manner")).toBeNull();
    wizard.go("review");
    await tick();
    expect(screen.queryByTestId("ps-rules")).toBeNull();
  });

  it("keeps the file across a reload, and Remove forgets it", async () => {
    render(Creator);
    await importFile(campaignFileJson(file));
    await waitFor(() => expect(localStorage.getItem("blackbox-character-creator:campaign-file")).toContain("camp-1"));
    await fireEvent.click(screen.getByTestId("campaign-file-clear"));
    await tick();
    expect(screen.queryByTestId("campaign-chip")).toBeNull();
    expect(localStorage.getItem("blackbox-character-creator:campaign-file")).toBeNull();
  });

  it("refuses a bad file and an older file from the same campaign, keeping the current one", async () => {
    render(Creator);
    await importFile("nope");
    expect(screen.getByTestId("campaign-file-error").textContent).toContain("not a campaign file");
    await importFile(campaignFileJson(file));
    await importFile(campaignFileJson({ ...file, tier: "well-supported", issuedAt: "2026-11-29T10:00:00.000Z" }));
    await waitFor(() => expect(screen.getByTestId("campaign-file-error").textContent).toContain("older"));
    expect(campaignContext.file?.tier).toBe("constrained");
  });

  it("locks the tier for players, lets the GM change it, and says who set it", async () => {
    render(Creator);
    await importFile(campaignFileJson(file));
    await fireEvent.click(screen.getByTestId("start"));
    await fireEvent.click(screen.getByTestId("step-equipment"));
    await tick();
    expect(screen.getByTestId("tier-source").textContent).toContain("set by the campaign “Cold Harbor”");
    expect(screen.getByTestId("tier-source").textContent).toContain("Only the GM can change it");
    expect((screen.getByTestId("tier-select") as HTMLSelectElement).disabled).toBe(true);
    await fireEvent.click(screen.getByTestId("gm-mode"));
    await tick();
    expect((screen.getByTestId("tier-select") as HTMLSelectElement).disabled).toBe(false);
    await fireEvent.change(screen.getByTestId("tier-select"), { target: { value: "ordinary" } });
    await tick();
    expect(characters.list[0].tier).toBe("ordinary");
    expect(characters.list[0].tierSource).toBe("campaign");
    expect(screen.getByTestId("tier-source").textContent).toContain("A GM changed it from the campaign's constrained");
    // And the offer to go back to the campaign's tier is there.
    await fireEvent.click(screen.getByTestId("tier-apply"));
    await tick();
    expect(characters.list[0].tier).toBe("constrained");
  });

  it("offers a character started without the file the campaign's tier, never applying it silently", async () => {
    render(Creator);
    await fireEvent.click(screen.getByTestId("start"));
    expect(characters.list[0]).toMatchObject({ tier: "ordinary", tierSource: "player", campaignId: "" });
    await importFile(campaignFileJson(file));
    await fireEvent.click(screen.getByTestId("step-equipment"));
    await tick();
    expect(characters.list[0].tier).toBe("ordinary");
    expect(screen.getByTestId("tier-source").textContent).toContain("chosen by the player");
    await fireEvent.click(screen.getByTestId("tier-apply"));
    await tick();
    expect(characters.list[0]).toMatchObject({ tier: "constrained", tierSource: "campaign", campaignId: "camp-1" });
    expect(screen.queryByTestId("tier-offer")).toBeNull();
  });

  it("shows optional rules as notes on the Review step without applying anything", async () => {
    render(Creator);
    await importFile(campaignFileJson(file));
    await fireEvent.click(screen.getByTestId("start"));
    await fireEvent.click(screen.getByTestId("step-review"));
    await tick();
    expect(screen.getByTestId("review-campaign-rules").textContent).toContain("does not apply these");
    expect(screen.getByTestId("review-campaign-rules").textContent).toContain("Slow healing");
  });

  it("with no file, the player picks the tier and the step says so", async () => {
    render(Creator);
    await fireEvent.click(screen.getByTestId("start"));
    await fireEvent.click(screen.getByTestId("step-equipment"));
    await tick();
    expect(screen.getByTestId("tier-source").textContent).toContain("chosen by the player");
    expect((screen.getByTestId("tier-select") as HTMLSelectElement).disabled).toBe(false);
  });
});
