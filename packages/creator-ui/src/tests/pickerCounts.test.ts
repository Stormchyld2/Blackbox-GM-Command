import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { COMPETENCIES, OCCUPATIONS } from "@blackbox/engines";
import App from "../Creator.svelte";
import { characters, session, wizard } from "../lib/creator.svelte";

beforeEach(() => {
  characters.list = [];
  characters.selectedId = "";
  session.gm = false;
  wizard.go("setting");
});

describe("pickers list everything in the rules", () => {
  it("the occupation picker lists every occupation of the era, including Teacher", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("start"));
    await fireEvent.click(screen.getByTestId("step-occupation"));
    await tick();
    const bp = OCCUPATIONS.filter((o) => o.setting === "BP");
    expect(bp.length).toBeGreaterThan(100);
    expect(screen.getByTestId("occ-list").querySelectorAll("li")).toHaveLength(bp.length);
    expect(screen.getByTestId(`occ-${OCCUPATIONS.find((o) => o.name === "Teacher")!.id}`)).toBeTruthy();
  });
  it("the data holds all 352 occupations and 550 competencies from the rules", () => {
    expect(OCCUPATIONS).toHaveLength(352);
    expect(COMPETENCIES.length).toBeGreaterThanOrEqual(550);
  });
});
