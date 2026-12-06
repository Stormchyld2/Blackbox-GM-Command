import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/svelte";
import { campaign } from "../lib/campaign.svelte";
import { F28_CONFIGURATION_OPTIONS } from "@blackbox/rules";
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
  it("applies Advanced only after an explicit campaign-boundary confirmation", async () => {
    render(CampaignRulesCard);
    await fireEvent.change(screen.getByTestId("complexity-preset"), { target: { value: "advanced" } });
    const apply = screen.getByTestId("apply-complexity-preset") as HTMLButtonElement;
    expect(apply.disabled).toBe(true);
    await fireEvent.click(screen.getByTestId("complexity-boundary"));
    expect(apply.disabled).toBe(false);
    await fireEvent.click(apply);
    expect(campaign.value.configuration.preset).toBe("advanced");
    expect(campaign.value.configuration.manifestVersion).toBe("1.0.3");
    expect(campaign.value.configuration.activeOptionIds).toContain(F28_CONFIGURATION_OPTIONS.find(x => x.label.startsWith("F17A encumbrance"))!.id);
    expect(campaign.backups().length).toBeGreaterThan(0);
  });

  it("Custom exposes only approved complexity modules and persists explicit selections", async () => {
    render(CampaignRulesCard);
    await fireEvent.change(screen.getByTestId("complexity-preset"), { target: { value: "custom" } });
    const option = F28_CONFIGURATION_OPTIONS.find(x => x.label.startsWith("F17A encumbrance"))!;
    await fireEvent.click(screen.getByTestId(`complexity-option-${option.id}`));
    await fireEvent.click(screen.getByTestId("complexity-boundary"));
    await fireEvent.click(screen.getByTestId("apply-complexity-preset"));
    expect(campaign.value.configuration.preset).toBe("custom");
    expect(campaign.value.configuration.activeOptionIds).toEqual([option.id]);
  });

  it("suspends queued module events when a preset disables their owner", async () => {
    const option = F28_CONFIGURATION_OPTIONS.find(x => x.label.startsWith("F17A encumbrance"))!;
    expect(campaign.applyComplexityChange("advanced", [], { gmApproved: true, meaningfulBoundary: true }).ok).toBe(true);
    expect(campaign.scheduleModuleEvent({ id: "future-1", optionId: option.id, dueDay: 4, status: "scheduled", visibility: "gm", payload: { effect: "maintenance" }, causalIds: ["root-1"] }).ok).toBe(true);
    render(CampaignRulesCard);
    await fireEvent.change(screen.getByTestId("complexity-preset"), { target: { value: "standard" } });
    await fireEvent.click(screen.getByTestId("complexity-boundary"));
    await fireEvent.click(screen.getByTestId("apply-complexity-preset"));
    expect(campaign.value.moduleEvents[0].status).toBe("suspended");
    expect(campaign.value.moduleEvents[0].payload).toEqual({ effect: "maintenance" });
    expect(campaign.value.moduleEvents[0].causalIds).toEqual(["root-1"]);
    await fireEvent.change(screen.getByTestId("complexity-preset"), { target: { value: "advanced" } });
    await fireEvent.click(screen.getByTestId("complexity-boundary"));
    await fireEvent.click(screen.getByTestId("apply-complexity-preset"));
    await fireEvent.click(screen.getByTestId("approve-recovery-future-1"));
    await fireEvent.click(screen.getByTestId("verify-recovery-future-1"));
    await fireEvent.click(screen.getByTestId("recover-event-future-1"));
    expect(campaign.value.moduleEvents[0].status).toBe("scheduled");
  });

});
