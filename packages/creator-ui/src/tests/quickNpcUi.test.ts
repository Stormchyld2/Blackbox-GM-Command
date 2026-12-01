import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import App from "../Creator.svelte";
import { characters, session, wizard } from "../lib/creator.svelte";
import { rollContext } from "../lib/rollContext.svelte";
import { QUICK_NPC_OCCUPATIONS } from "../lib/quickNpc";

beforeEach(() => {
  characters.list = [];
  characters.selectedId = "";
  session.gm = false;
  wizard.go("setting");
  rollContext.reset();
});

describe("Quick NPC panel", () => {
  const id = QUICK_NPC_OCCUPATIONS[0].id;

  it("rolls an NPC from an occupation and opens its sheet", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("quick-npc-open"));
    await fireEvent.click(screen.getByTestId(`quick-npc-pick-${id}`));
    expect(screen.getByTestId("quick-npc-result").textContent).toContain(QUICK_NPC_OCCUPATIONS[0].name);
    await fireEvent.click(screen.getByTestId("quick-npc-sheet"));
    await tick();
    expect(characters.list).toHaveLength(1);
    expect(characters.selected?.occupationId).toBe(id);
    expect(wizard.step).toBe("review");
  });

  it("only offers Add to campaign when the host provides it, and passes the name and notes", async () => {
    const { unmount } = render(App);
    await fireEvent.click(screen.getByTestId("quick-npc-open"));
    await fireEvent.click(screen.getByTestId(`quick-npc-pick-${id}`));
    expect(screen.queryByTestId("quick-npc-campaign")).toBeNull();
    unmount();
    const add = vi.fn();
    render(App, { props: { onAddToCampaign: add } });
    await fireEvent.click(screen.getByTestId("quick-npc-open"));
    await fireEvent.click(screen.getByTestId(`quick-npc-pick-${id}`));
    await fireEvent.click(screen.getByTestId("quick-npc-campaign"));
    await fireEvent.input(screen.getByLabelText("Roster location"), { target: { value: "Harbor" } });
    expect((screen.getByTestId("quick-npc-campaign") as HTMLButtonElement).disabled).toBe(true);
    await fireEvent.click(screen.getByTestId("quick-npc-campaign"));
    expect(add).toHaveBeenCalledOnce();
    expect(add.mock.calls[0][0].name).toBeTruthy();
    expect(add.mock.calls[0][0].notes).toContain("STR");
    expect(add.mock.calls[0][0].tier).toBe("Competent");
    expect(characters.list).toHaveLength(0);
  });
});
