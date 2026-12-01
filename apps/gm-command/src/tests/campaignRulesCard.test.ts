import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/svelte";
import { campaign } from "../lib/campaign.svelte";
import CampaignRulesCard from "../components/CampaignRulesCard.svelte";

beforeEach(() => campaign.replace(null));

describe("Campaign rules card", () => {
  it("sets a switch, and returning to the default removes it", async () => {
    render(CampaignRulesCard);
    await fireEvent.change(screen.getByTestId("rule-tone"), { target: { value: "harrowing" } });
    expect(campaign.value.optionalRuleSwitches).toEqual({ tone: "harrowing" });
    await fireEvent.change(screen.getByTestId("rule-tone"), { target: { value: "tense" } });
    expect(campaign.value.optionalRuleSwitches).toEqual({});
  });
  it("shows Forgiving lethality turning Resolve on until Resolve is set directly", async () => {
    render(CampaignRulesCard);
    await fireEvent.change(screen.getByTestId("rule-lethality"), { target: { value: "forgiving" } });
    expect((screen.getByTestId("rule-resolve") as HTMLSelectElement).value).toBe("individual");
  });
});
