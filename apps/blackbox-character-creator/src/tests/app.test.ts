import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { CREATION, OCCUPATIONS } from "@blackbox/engines";
import App from "../App.svelte";
import { characters, wizard } from "../lib/creator.svelte";

const setNum = async (id: string, v: number) => {
  await fireEvent.input(screen.getByTestId(id), { target: { value: String(v) } });
  await tick();
};

beforeEach(() => {
  characters.list = [];
  characters.selectedId = "";
  wizard.go("setting");
});

describe("Blackbox Character Creator shell", () => {
  it("starts empty and creates a character", async () => {
    render(App);
    expect(screen.getByTestId("start")).toBeTruthy();
    await fireEvent.click(screen.getByTestId("start"));
    expect(characters.list).toHaveLength(1);
    expect(screen.getByTestId("step-panel").textContent).toContain("Setting");
  });

  it("walks setting, occupation and attributes, with Next locked until each step is valid", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("start"));
    // Setting: pick Signal Lost; the summary follows.
    await fireEvent.click(screen.getByTestId("setting-SL"));
    expect(screen.getByTestId("sum-setting").textContent).toContain("Signal Lost");
    await fireEvent.click(screen.getByTestId("next"));

    // Occupation: Next is locked until one is chosen.
    expect((screen.getByTestId("next") as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId("step-issues").textContent).toContain("Choose an occupation");
    const sl = OCCUPATIONS.find((o) => o.setting === "SL" && o.primary.length)!;
    await fireEvent.input(screen.getByTestId("occ-find"), { target: { value: sl.name } });
    await tick();
    await fireEvent.click(screen.getByTestId(`occ-${sl.id}`));
    expect(screen.getByTestId("sum-occupation").textContent).toBe(sl.name);
    expect((screen.getByTestId("next") as HTMLButtonElement).disabled).toBe(false);
    await fireEvent.click(screen.getByTestId("next"));

    // Attributes: locked until the total is exact.
    expect((screen.getByTestId("next") as HTMLButtonElement).disabled).toBe(true);
    let left = CREATION.total - CREATION.start * 7;
    for (const a of ["STR", "CON", "DEX", "INT", "PER", "WIL", "PRE"]) {
      const add = Math.min(left, CREATION.max - CREATION.start);
      await setNum(`attr-${a}`, CREATION.start + add);
      left -= add;
    }
    expect(left).toBe(0);
    expect((screen.getByTestId("next") as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByTestId("sum-STR").textContent).toBe(String(CREATION.start + Math.min(CREATION.total - CREATION.start * 7, CREATION.max - CREATION.start)));
    expect(screen.getByTestId("derived-health").textContent).toBeTruthy();
    await fireEvent.click(screen.getByTestId("next"));
    expect(screen.getByTestId("skill-budget")).toBeTruthy();
    // Skills never block Next on unspent points (those are warnings), so the walk continues to competencies.
    await fireEvent.click(screen.getByTestId("next"));
    expect(screen.getByTestId("comp-budget")).toBeTruthy();
    await fireEvent.click(screen.getByTestId("next"));
    expect(screen.getByTestId("step-soon")).toBeTruthy();
  });

  it("changing the setting drops an occupation from another setting", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("start"));
    const bp = OCCUPATIONS.find((o) => o.setting === "BP" && o.primary.length)!;
    characters.edit(characters.list[0].id, { setting: "BP", occupationId: bp.id, occupation: bp.name });
    await tick();
    await fireEvent.click(screen.getByTestId("setting-DZ"));
    expect(characters.list[0].occupationId).toBe("");
    expect(characters.list[0].setting).toBe("DZ");
  });

  it("any step can be opened from the step list, and every edit autosaves with a new version", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("start"));
    const v0 = characters.list[0].version;
    await fireEvent.click(screen.getByTestId("step-attributes"));
    await setNum("attr-DEX", 55);
    expect(characters.list[0].version).toBeGreaterThan(v0);
    expect(JSON.parse(localStorage.getItem("blackbox-character-creator:characters") ?? "[]")[0].attributes.DEX).toBe(55);
    expect(screen.getByTestId("sum-version").textContent).toContain(`version ${characters.list[0].version}`);
  });
});

describe("skills and competencies steps", () => {
  it("shows the occupation's allocation, counts points, and adds, levels and removes competencies", async () => {
    const { COMPETENCIES, SKILL_RULES, occupationById } = await import("@blackbox/engines");
    render(App);
    await fireEvent.click(screen.getByTestId("start"));
    const bp = OCCUPATIONS.find((o) => o.setting === "BP" && o.primary.length && o.grants.length)!;
    characters.setOccupation(characters.list[0].id, bp.id, bp.name, (await import("@blackbox/engines")).applyOccupation({}, bp), "BP");
    await fireEvent.click(screen.getByTestId("step-skills"));
    expect(screen.getByTestId("skill-suggest").textContent).toContain(bp.name);
    expect(screen.getByTestId("skill-budget").textContent).toContain(`/${SKILL_RULES.occupationalTotal}`);
    expect(screen.getByTestId("sum-skill-points").textContent).toContain(`/${SKILL_RULES.occupationalTotal}`);
    // A personal point shows up in the skill's total and the summary.
    const skill = bp.primary[0][0];
    const before = Number(screen.getByTestId(`skill-${skill}`).textContent);
    await fireEvent.input(screen.getByLabelText(`${skill} personal`), { target: { value: "2" } });
    await tick();
    expect(Number(screen.getByTestId(`skill-${skill}`).textContent)).toBe(before + 2);

    await fireEvent.click(screen.getByTestId("step-competencies"));
    expect(occupationById(bp.id)!.grants.length).toBeGreaterThan(0);
    const grantId = bp.grants[0][0];
    expect(screen.getByTestId(`comp-${grantId}`)).toBeTruthy();
    await fireEvent.click(screen.getByTestId(`grant-omit-${grantId}`));
    expect(screen.queryByTestId(`comp-${grantId}`)).toBeNull();
    await fireEvent.click(screen.getByTestId(`grant-include-${grantId}`));
    expect(screen.getByTestId(`comp-${grantId}`)).toBeTruthy();

    const extra = COMPETENCIES.find((x) => x.tier === "general" && !bp.grants.some(([id]) => id === x.id))!;
    await fireEvent.input(screen.getByTestId("comp-find"), { target: { value: extra.id } });
    await tick();
    await fireEvent.click(screen.getByTestId(`add-${extra.id}`));
    expect(characters.list[0].competencies[extra.id]).toBe(1);
    expect(screen.getByTestId("sum-comps").textContent).toContain(extra.name);
    await fireEvent.click(screen.getByTestId(`remove-${extra.id}`));
    expect(characters.list[0].competencies[extra.id]).toBeUndefined();
  });

  it("the competency step locks Next when the points go over the setting budget", async () => {
    const { COMPETENCIES, COMPETENCY_BUDGET } = await import("@blackbox/engines");
    render(App);
    await fireEvent.click(screen.getByTestId("start"));
    // Level V in several complex competencies is far over the BP budget.
    const heavy = COMPETENCIES.filter((x) => x.complexity >= 5).slice(0, 4);
    for (const h of heavy) characters.setCompetency(characters.list[0].id, h.id, 5);
    await fireEvent.click(screen.getByTestId("step-competencies"));
    await tick();
    expect(screen.getByTestId("comp-budget").textContent).toContain(`/${COMPETENCY_BUDGET.BP}`);
    expect((screen.getByTestId("next") as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId("step-issues").textContent).toMatch(/budget|exceed/i);
  });
});
