import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import App from "../Creator.svelte";
import { characters, session, wizard } from "../lib/creator.svelte";
import { rollContext } from "../lib/rollContext.svelte";
import { SKILLS } from "@blackbox/engines";
import { currentSkillLines, effectiveAttributesOf, openMarks } from "@blackbox/sheet-ui";

const input = async (id: string, value: string) => { await fireEvent.input(screen.getByTestId(id), { target: { value } }); await tick(); };

async function started() {
  render(App);
  await fireEvent.click(screen.getByTestId("start"));
  const id = characters.list[0].id;
  characters.edit(id, { name: "Test" });
  characters.startPlay(id);
  await tick();
  await fireEvent.click(screen.getByTestId("mode-play"));
  return id;
}
const valueOf = (id: string, skill: string) => currentSkillLines(characters.list.find((c) => c.id === id)!).find((l) => l.skill.name === skill)!.total;

beforeEach(() => {
  characters.list = [];
  characters.selectedId = "";
  session.gm = false;
  session.fix = null;
  session.view = "build";
  wizard.go("setting");
  rollContext.reset();
});

describe("checkpoint store", () => {
  it("refuses everything before play starts", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("start"));
    const id = characters.list[0].id;
    expect(characters.addMark(id, { skill: "Stealth", evidence: "x", date: "2026-12-01" })[0]).toContain("starts when play starts");
  });

  it("resolves marks oldest first and applies the F10B steps", async () => {
    const id = await started();
    const skill = SKILLS[0].name;
    expect(characters.addMark(id, { skill, evidence: "stakes", date: "2026-12-01" })).toEqual([]);
    expect(characters.addMark(id, { skill, evidence: "again", date: "2026-12-02" })).toEqual([]);
    const marks = openMarks(characters.list[0]);
    expect(marks).toHaveLength(2);
    expect(characters.resolveMark(id, marks[1].id, 99, 20).errors.length).toBeGreaterThan(0);
    const before = valueOf(id, skill);
    // a roll at or below the value fails and spends the mark
    const fail = characters.resolveMark(id, marks[0].id, 1, null);
    expect(fail.errors).toEqual([]);
    expect(valueOf(id, skill)).toBe(before);
    expect(openMarks(characters.list[0])).toHaveLength(1);
    // success needs the D20
    const pending = characters.resolveMark(id, marks[1].id, 100, null);
    expect(pending.errors.length).toBeGreaterThan(0);
    expect(characters.resolveMark(id, marks[1].id, 100, 13).errors).toEqual([]);
    expect(valueOf(id, skill)).toBe(Math.min(99, before + 3));
    expect(characters.list[0].skillChecks).toHaveLength(2);
  });

  it("turns 40 practice hours into a mark and carries the rest", async () => {
    const id = await started();
    const skill = SKILLS[0].name;
    const r = characters.addPractice(id, { skill, hours: 50, evidence: "drills", date: "2026-12-01" });
    expect(r).toMatchObject({ errors: [], marks: 1, carry: 10 });
    expect(openMarks(characters.list[0])).toHaveLength(1);
  });

  it("gates the attribute checkpoint on hours, evidence, approval and one per month", async () => {
    const id = await started();
    const base = { attribute: "PER", month: "2026-12", date: "2026-12-31", hours: 24, evidence: "survey work", approval: "GM", d100: 100 };
    expect(characters.checkAttribute(id, { ...base, hours: 10 }).errors.length).toBeGreaterThan(0);
    expect(characters.checkAttribute(id, { ...base, approval: "" }).errors.length).toBeGreaterThan(0);
    const before = effectiveAttributesOf(characters.list[0]).PER;
    expect(characters.checkAttribute(id, base).errors).toEqual([]);
    expect(effectiveAttributesOf(characters.list[0]).PER).toBe(before + 1);
    expect(characters.checkAttribute(id, { ...base, d100: 100 }).errors.length).toBeGreaterThan(0);
  });
});

describe("checkpoints panel", () => {
  it("records a mark and resolves it through the form", async () => {
    const id = await started();
    const skill = SKILLS[0].name;
    await input("mark-evidence", "risky climb");
    await fireEvent.click(screen.getByTestId("mark-add"));
    await tick();
    expect(screen.getAllByTestId("open-mark")).toHaveLength(1);
    await input("roll-d100", "100");
    await tick();
    await input("roll-d20", "20");
    await fireEvent.click(screen.getByTestId("record-mark"));
    await tick();
    expect(screen.getByTestId("resolve-result")).toBeTruthy();
    expect(openMarks(characters.list[0])).toHaveLength(0);
    expect(valueOf(id, skill)).toBeGreaterThan(0);
  });

  it("disables the GM approval field outside GM mode", async () => {
    await started();
    expect((screen.getByTestId("attr-approval") as HTMLInputElement).disabled).toBe(true);
  });
});
