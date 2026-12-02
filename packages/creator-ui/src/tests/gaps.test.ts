import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { COMPETENCIES, CREATION, ATTRIBUTES, OCCUPATIONS, OUTCOME_LABELS, finalTarget, prerequisitesOf, resolveD100, validateAttributes } from "@blackbox/engines";
import { diceTray } from "@blackbox/dice-tray";
import App from "../Creator.svelte";
import { characters, session, wizard } from "../lib/creator.svelte";
import { rollContext } from "../lib/rollContext.svelte";
import { reviewFindings, stepIssues } from "../lib/wizard";

const withPre = COMPETENCIES.find((c) => prerequisitesOf(c.id).length === 1 && c.complexity <= 2)!;

beforeEach(() => {
  characters.list = [];
  characters.selectedId = "";
  session.gm = false;
  session.fix = null;
  session.view = "build";
  wizard.go("setting");
  rollContext.reset();
  diceTray.close();
  diceTray.updateSettings({ animate: false });
});

describe("competency prerequisites at creation", () => {
  it("blocks Next on the competencies step until the prerequisite is held, and a GM build only warns", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("start"));
    const id = characters.list[0].id;
    characters.setCompetency(id, withPre.id, 1);
    await tick();
    expect(stepIssues(characters.list[0], "competencies").join(" ")).toContain("needs");
    expect(reviewFindings(characters.list[0]).some((f) => f.severity === "error" && f.message.includes("needs"))).toBe(true);
    characters.edit(id, { gmBuild: true });
    expect(stepIssues(characters.list[0], "competencies").join(" ")).not.toContain("needs");
    expect(reviewFindings(characters.list[0]).some((f) => f.severity === "warning" && f.message.includes("GM build"))).toBe(true);
  });

  it("the add list says what a competency needs first", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("start"));
    wizard.go("competencies");
    await tick();
    await fireEvent.input(screen.getByTestId("comp-find"), { target: { value: withPre.id } });
    await tick();
    expect(screen.getByTestId(`need-${withPre.id}`).textContent).toContain(prerequisitesOf(withPre.id)[0].name);
  });
});

describe("quick start from an occupation", () => {
  it("asks for a portrait first: pick a placeholder, then continue to Review", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("start"));
    const o = OCCUPATIONS.find((x) => x.setting === "BP" && x.primary.length)!;
    await fireEvent.click(screen.getByTestId("step-occupation"));
    await fireEvent.click(screen.getByTestId(`occ-${o.id}`));
    await tick();
    await fireEvent.click(screen.getByTestId("quick-start"));
    await tick();
    expect(screen.getByTestId("portrait-modal")).toBeTruthy();
    expect(wizard.step).toBe("occupation");
    await fireEvent.click(screen.getByTestId("portrait-choice-silhouette:grey-short"));
    await tick();
    expect(characters.list[0].portrait).toContain("data:image/svg+xml");
    await fireEvent.click(screen.getByTestId("portrait-continue"));
    await tick();
    expect(wizard.step).toBe("review");
    expect(screen.queryByTestId("portrait-modal")).toBeNull();
  });
  it("spreads attributes evenly, keeps the occupation, and opens Review", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("start"));
    const o = OCCUPATIONS.find((x) => x.setting === "BP" && x.primary.length)!;
    await fireEvent.click(screen.getByTestId("step-occupation"));
    await fireEvent.click(screen.getByTestId(`occ-${o.id}`));
    await tick();
    await fireEvent.click(screen.getByTestId("quick-start"));
    await fireEvent.click(screen.getByTestId("portrait-continue"));
    await tick();
    const c = characters.list[0];
    expect(c.occupationId).toBe(o.id);
    expect(wizard.step).toBe("review");
    expect(ATTRIBUTES.every((a) => c.attributes[a] === CREATION.total / ATTRIBUTES.length)).toBe(true);
    expect(validateAttributes(c.attributes).filter((f) => f.severity === "error")).toEqual([]);
    expect(stepIssues(c, "attributes")).toEqual([]);
  });

  it("places the personal skill and competency points too, so Review has nothing to fix or unspent", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("start"));
    const o = OCCUPATIONS.find((x) => x.setting === "BP" && x.primary.length)!;
    await fireEvent.click(screen.getByTestId("step-occupation"));
    await fireEvent.click(screen.getByTestId(`occ-${o.id}`));
    await tick();
    await fireEvent.click(screen.getByTestId("quick-start"));
    await fireEvent.click(screen.getByTestId("portrait-continue"));
    await tick();
    const found = reviewFindings(characters.list[0]).filter((f) => ["Skills", "Competencies", "Attributes"].includes(f.step));
    expect(found).toEqual([]);
  });

  it("keeps attributes the player already set", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("start"));
    const o = OCCUPATIONS.find((x) => x.setting === "BP" && x.primary.length)!;
    const attrs = { ...characters.list[0].attributes, STR: CREATION.start + 5 };
    characters.edit(characters.list[0].id, { attributes: attrs });
    await fireEvent.click(screen.getByTestId("step-occupation"));
    await fireEvent.click(screen.getByTestId(`occ-${o.id}`));
    await tick();
    await fireEvent.click(screen.getByTestId("quick-start"));
    await fireEvent.click(screen.getByTestId("portrait-continue"));
    expect(characters.list[0].attributes.STR).toBe(CREATION.start + 5);
  });
});

async function playing() {
  render(App);
  await fireEvent.click(screen.getByTestId("start"));
  characters.edit(characters.list[0].id, { name: "Test" });
  characters.startPlay(characters.list[0].id);
  await tick();
  await fireEvent.click(screen.getByTestId("mode-play"));
}
const settle = async () => { await new Promise((r) => setTimeout(r, 30)); await tick(); };

describe("roll buttons on the play sheet", () => {
  it("one click rolls a skill against the sheet's own number and reports the R06 outcome", async () => {
    await playing();
    await fireEvent.click(screen.getByTestId("roll-skill-Athletics"));
    await settle();
    const text = screen.getByTestId("roll-latest").textContent ?? "";
    const target = Number(/target (\d+)/.exec(text)![1]);
    const rolled = Number(/rolled (\d+)/.exec(text)![1]);
    expect(text).toContain(OUTCOME_LABELS[resolveD100(rolled, target)]);
    expect(target).toBe(finalTarget({ base: target, difficulty: "standard" }));
  });

  it("offers condition and injury penalties as ticks and applies only ticked ones", async () => {
    await playing();
    const id = characters.list[0].id;
    characters.toggleCondition(id, "Unwell");
    await tick();
    const box = screen.getByTestId("offer-cond-Unwell") as HTMLInputElement;
    expect(box.checked).toBe(false);
    await fireEvent.click(screen.getByTestId("roll-attr-STR"));
    await settle();
    const base = Number(/target (\d+)/.exec(screen.getByTestId("roll-latest").textContent ?? "")![1]);
    await fireEvent.click(box);
    await fireEvent.click(screen.getByTestId("roll-attr-STR"));
    await settle();
    const lowered = Number(/target (\d+)/.exec(screen.getByTestId("roll-latest").textContent ?? "")![1]);
    expect(lowered).toBe(finalTarget({ base: base - 0, difficulty: "standard", situational: -10 }));
  });

  it("shows the effect text of an active condition on the sheet", async () => {
    await playing();
    characters.toggleCondition(characters.list[0].id, "Ill");
    await tick();
    expect(screen.getByTestId("effect-Ill").textContent).toContain("−20");
  });
});
