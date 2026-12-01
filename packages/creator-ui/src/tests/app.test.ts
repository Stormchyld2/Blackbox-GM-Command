import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { CREATION, OCCUPATIONS } from "@blackbox/engines";
import App from "../Creator.svelte";
import { characters, session, wizard } from "../lib/creator.svelte";
import { rollContext } from "../lib/rollContext.svelte";

const setNum = async (id: string, v: number) => {
  await fireEvent.input(screen.getByTestId(id), { target: { value: String(v) } });
  await tick();
};

beforeEach(() => {
  characters.list = [];
  characters.selectedId = "";
  wizard.go("setting");
  rollContext.reset();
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
    expect(screen.getByTestId("tier-select")).toBeTruthy();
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

describe("equipment, background and review", () => {
  it("builds a finished character and shows it on the review sheet, with an export file", async () => {
    const { applyOccupation, kitFor, CREATION, ATTRIBUTES } = await import("@blackbox/engines");
    const { characterFile, fileName, FILE_FORMAT } = await import("../lib/files");
    render(App);
    await fireEvent.click(screen.getByTestId("start"));
    const bp = OCCUPATIONS.find((o) => o.setting === "BP" && o.primary.length && kitFor(o.id)?.items.length)!;
    const attrs = Object.fromEntries(ATTRIBUTES.map((a) => [a, CREATION.start])) as Record<(typeof ATTRIBUTES)[number], number>;
    let left = CREATION.total - CREATION.start * 7;
    for (const a of ATTRIBUTES) { const add = Math.min(left, CREATION.max - CREATION.start); attrs[a] += add; left -= add; }
    const id = characters.list[0].id;
    characters.edit(id, { attributes: attrs });
    characters.setOccupation(id, bp.id, bp.name, applyOccupation({}, bp), "BP");

    await fireEvent.click(screen.getByTestId("step-equipment"));
    expect(screen.getByTestId("kit-table")).toBeTruthy();
    expect(screen.getByTestId("kits-status").textContent).toContain("Approved by Jason");
    expect(screen.getByTestId("armor-stack").textContent).toContain("capped at 3");
    await fireEvent.input(screen.getByTestId("cash"), { target: { value: "500" } });
    expect((screen.getByTestId("bank") as HTMLInputElement).value).toBe("2000");

    await fireEvent.click(screen.getByTestId("step-background"));
    await fireEvent.input(screen.getByTestId("char-name"), { target: { value: "Mara Voss" } });
    await tick();

    await fireEvent.click(screen.getByTestId("step-review"));
    expect(screen.getByTestId("ps-name").textContent).toBe("Mara Voss");
    expect(screen.getByTestId("ps-gear").textContent?.length).toBeGreaterThan(0);
    const text = screen.getByTestId("review-checklist").textContent ?? "";
    expect(text).not.toContain("Attributes:");
    const file = JSON.parse(characterFile(characters.list[0]));
    expect(file.format).toBe(FILE_FORMAT);
    expect(file.character.name).toBe("Mara Voss");
    expect(fileName(characters.list[0])).toBe("mara-voss.blackbox-character.json");
  });

  it("the review checklist lists what is incomplete", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("start"));
    characters.edit(characters.list[0].id, { name: "" });
    await fireEvent.click(screen.getByTestId("step-review"));
    const text = screen.getByTestId("review-checklist").textContent ?? "";
    expect(text).toContain("Occupation:");
    expect(text).toContain("Attributes:");
    expect(text).toContain("no name");
  });

  it("constrained tier locks Next until exactly the required items are left out", async () => {
    const { kitFor, CONSTRAINED_OMIT } = await import("@blackbox/engines");
    render(App);
    await fireEvent.click(screen.getByTestId("start"));
    const bp = OCCUPATIONS.find((o) => o.setting === "BP" && (kitFor(o.id)?.items.length ?? 0) > CONSTRAINED_OMIT)!;
    const id = characters.list[0].id;
    characters.setOccupation(id, bp.id, bp.name, {}, "BP");
    characters.edit(id, { tier: "constrained" });
    await fireEvent.click(screen.getByTestId("step-equipment"));
    await tick();
    expect((screen.getByTestId("next") as HTMLButtonElement).disabled).toBe(true);
    const kit = kitFor(bp.id)!;
    for (const item of kit.items.slice(0, CONSTRAINED_OMIT)) characters.toggle(id, "omitted", item);
    await tick();
    expect((screen.getByTestId("next") as HTMLButtonElement).disabled).toBe(false);
  });

  it("GM build is a GM-only switch that lifts the constrained omission block", async () => {
    const { kitFor, CONSTRAINED_OMIT } = await import("@blackbox/engines");
    render(App);
    await fireEvent.click(screen.getByTestId("start"));
    const bp = OCCUPATIONS.find((o) => o.setting === "BP" && (kitFor(o.id)?.items.length ?? 0) > CONSTRAINED_OMIT)!;
    const id = characters.list[0].id;
    characters.setOccupation(id, bp.id, bp.name, {}, "BP");
    characters.edit(id, { tier: "constrained" });
    session.setGm(false);
    await fireEvent.click(screen.getByTestId("step-equipment"));
    await tick();
    expect((screen.getByTestId("gm-build") as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByTestId("next") as HTMLButtonElement).disabled).toBe(true);
    session.setGm(true);
    await tick();
    await fireEvent.click(screen.getByTestId("gm-build"));
    await tick();
    expect(characters.list[0].gmBuild).toBe(true);
    expect((screen.getByTestId("next") as HTMLButtonElement).disabled).toBe(false);
    session.setGm(false);
  });
});

describe("initiative modifier (F11 4.1)", () => {
  it("the summary shows the D20 modifier for the Initiative stat", async () => {
    const { initiativeModifier } = await import("@blackbox/engines");
    render(App);
    await fireEvent.click(screen.getByTestId("start"));
    const id = characters.list[0].id;
    characters.edit(id, { attributes: { ...characters.list[0].attributes, DEX: 80, PER: 70 } });
    await tick();
    const im = initiativeModifier(75);
    expect(screen.getByTestId("sum-initiative-mod").textContent).toContain(`D20 ${im > 0 ? "+" : ""}${im}`);
  });
});

describe("dice tray", () => {
  it("opens with Ctrl+D (a bare D does nothing), floats without a scrim, and a D100 fills a random occupation only on click, with undo", async () => {
    const { diceTray } = await import("@blackbox/dice-tray");
    diceTray.close();
    diceTray.updateSettings({ animate: false });
    render(App);
    await fireEvent.click(screen.getByTestId("start"));
    await fireEvent.keyDown(window, { key: "d" });
    expect(screen.queryByTestId("dice-dock")).toBeNull();
    await fireEvent.keyDown(window, { key: "d", ctrlKey: true });
    expect(screen.getByTestId("dice-dock").getAttribute("aria-modal")).toBe("false");
    expect(document.querySelector(".dice-modal__scrim")).toBeNull();

    await fireEvent.click(screen.getByTestId("step-occupation"));
    expect(screen.getByTestId("roll-offer").textContent).toContain("random occupation");
    expect(characters.list[0].occupationId).toBe("");
    await fireEvent.click(screen.getByTestId("dice-quick-d100"));
    await new Promise((r) => setTimeout(r, 0));
    await tick();
    // Rolling alone changes nothing.
    expect(characters.list[0].occupationId).toBe("");
    await fireEvent.click(screen.getByTestId("roll-use"));
    await tick();
    expect(characters.list[0].occupationId).not.toBe("");
    expect(OCCUPATIONS.find((o) => o.id === characters.list[0].occupationId)?.setting).toBe("BP");
    await fireEvent.click(screen.getByTestId("roll-undo"));
    await tick();
    expect(characters.list[0].occupationId).toBe("");
    diceTray.close();
  });

  it("a D100 can add a random affordable competency, and attributes offer no roll", async () => {
    const { diceTray } = await import("@blackbox/dice-tray");
    diceTray.close();
    diceTray.updateSettings({ animate: false });
    render(App);
    await fireEvent.click(screen.getByTestId("start"));
    await fireEvent.click(screen.getByTestId("step-attributes"));
    expect(screen.queryByTestId("roll-offer")).toBeNull();
    await fireEvent.click(screen.getByTestId("step-competencies"));
    await fireEvent.keyDown(window, { key: "d", ctrlKey: true });
    await fireEvent.click(screen.getByTestId("dice-quick-d100"));
    await new Promise((r) => setTimeout(r, 0));
    await tick();
    await fireEvent.click(screen.getByTestId("roll-use"));
    await tick();
    expect(Object.keys(characters.list[0].competencies)).toHaveLength(1);
    await fireEvent.click(screen.getByTestId("roll-undo"));
    await tick();
    expect(Object.keys(characters.list[0].competencies)).toHaveLength(0);
    diceTray.close();
  });

  it("rolls a check from the sheet's own numbers and reports the R06 outcome", async () => {
    const { diceTray } = await import("@blackbox/dice-tray");
    const { resolveD100, finalTarget } = await import("@blackbox/engines");
    diceTray.close();
    diceTray.updateSettings({ animate: false });
    render(App);
    await fireEvent.click(screen.getByTestId("start"));
    await fireEvent.click(screen.getByTestId("step-review"));
    await fireEvent.change(screen.getByTestId("check-skill"), { target: { value: "Athletics" } });
    await tick();
    const target = Number(/Target (\d+)/.exec(screen.getByTestId("check-target").textContent ?? "")?.[1]);
    expect(target).toBeGreaterThan(0);
    await fireEvent.click(screen.getByTestId("check-roll"));
    await new Promise((r) => setTimeout(r, 20));
    await tick();
    const text = screen.getByTestId("check-outcome").textContent ?? "";
    const rolled = Number(/Rolled (\d+)/.exec(text)![1]);
    const { OUTCOME_LABELS } = await import("@blackbox/engines");
    expect(text).toContain(OUTCOME_LABELS[resolveD100(rolled, finalTarget({ base: target, difficulty: "standard" }))]);
    diceTray.close();
  });
});
