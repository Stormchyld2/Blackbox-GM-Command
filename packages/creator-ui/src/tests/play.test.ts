import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { COMPETENCIES, ROMAN_LEVELS, prerequisitesOf, targetHours } from "@blackbox/engines";
import App from "../Creator.svelte";
import { characters, session, wizard } from "../lib/creator.svelte";
import { rollContext } from "../lib/rollContext.svelte";

const simple = COMPETENCIES.find((c) => c.complexity === 1 && prerequisitesOf(c.id).length === 0)!;
const withPre = COMPETENCIES.find((c) => c.complexity <= 2 && prerequisitesOf(c.id).length > 0)!;
const input = async (id: string, value: string) => { await fireEvent.input(screen.getByTestId(id), { target: { value } }); await tick(); };
const change = async (id: string, value: string) => { await fireEvent.change(screen.getByTestId(id), { target: { value } }); await tick(); };

async function startedCharacter() {
  render(App);
  await fireEvent.click(screen.getByTestId("start"));
  characters.edit(characters.list[0].id, { name: "Test" });
  characters.startPlay(characters.list[0].id);
  await tick();
}
async function logHours(competencyId: string, hours: number, over: { evidence?: string; date?: string; mode?: string } = {}) {
  await input("train-find", competencyId);
  await change("train-competency", competencyId);
  await input("train-hours", String(hours));
  await input("train-date", over.date ?? "2026-12-01");
  await input("train-source", "downtime");
  await input("train-evidence", over.evidence ?? "practised");
  if (over.mode) await change("train-mode", over.mode);
  await fireEvent.click(screen.getByTestId("train-add"));
  await tick();
}

beforeEach(() => {
  characters.list = [];
  characters.selectedId = "";
  session.gm = false;
  session.fix = null;
  session.view = "build";
  wizard.go("setting");
  rollContext.reset();
});

describe("starting play", () => {
  it("is confirmed on the review step, locks creation choices, and logs it", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("start"));
    expect((screen.getByTestId("mode-play") as HTMLButtonElement).disabled).toBe(true);
    await fireEvent.click(screen.getByTestId("step-review"));
    await fireEvent.click(screen.getByTestId("start-play-btn"));
    expect(characters.list[0].playStarted).toBe(false);
    await fireEvent.click(screen.getByTestId("start-play-confirm"));
    expect(characters.list[0].playStarted).toBe(true);
    expect(characters.list[0].history[0].kind).toBe("start-play");
    expect(screen.getByTestId("play-started").textContent).toContain("locked");
    expect(screen.getByTestId("step-panel").getAttribute("data-locked")).toBe("true");
    expect((screen.getByTestId("mode-play") as HTMLButtonElement).disabled).toBe(false);
  });
});

describe("training ledger", () => {
  it("rejects an entry without evidence and accepts a complete one", async () => {
    await startedCharacter();
    await fireEvent.click(screen.getByTestId("mode-play"));
    await logHours(simple.id, 2, { evidence: "" });
    expect(characters.list[0].ledger).toHaveLength(0);
    expect(screen.getByTestId("train-issues").textContent).toContain("evidence");
    await logHours(simple.id, 2);
    expect(characters.list[0].ledger).toHaveLength(1);
    expect(screen.getByTestId(`progress-${simple.id}`).textContent).toContain(`2 of ${targetHours(1, 1)} effective hours`);
  });

  it("credits hours at the mode multiplier and needs GM approval for 2.00×", async () => {
    await startedCharacter();
    await fireEvent.click(screen.getByTestId("mode-play"));
    await logHours(simple.id, 2, { mode: "field" });
    expect(screen.getByTestId(`progress-${simple.id}`).textContent).toContain("3 of");
    await change("train-mode", "intensive");
    expect(screen.getByTestId("train-gm").hasAttribute("disabled")).toBe(true);
    await logHours(simple.id, 1, { mode: "intensive", date: "2026-12-02" });
    expect(characters.list[0].ledger).toHaveLength(1);
    expect(screen.getByTestId("train-issues").textContent).toContain("GM approval");
  });

  it("never counts more than 24 actual hours on one day", async () => {
    await startedCharacter();
    await fireEvent.click(screen.getByTestId("mode-play"));
    await logHours(simple.id, 20);
    await logHours(simple.id, 5);
    expect(characters.list[0].ledger).toHaveLength(1);
    expect(screen.getByTestId("train-issues").textContent).toContain("never counted twice");
  });
});

describe("assessment", () => {
  it("shows no assessment controls outside GM mode, and eligibility without proficiency", async () => {
    await startedCharacter();
    await fireEvent.click(screen.getByTestId("mode-play"));
    await logHours(simple.id, targetHours(1, 1));
    expect(screen.getByTestId(`eligible-${simple.id}`)).toBeTruthy();
    expect(screen.queryByTestId(`assess-pass-${simple.id}`)).toBeNull();
    expect(characters.list[0].advanced[simple.id]).toBeUndefined();
  });

  it("a GM passes an eligible assessment with a note: the level rises and the history logs it", async () => {
    await startedCharacter();
    session.setGm(true);
    await tick();
    await fireEvent.click(screen.getByTestId("mode-play"));
    await logHours(simple.id, targetHours(1, 1));
    await fireEvent.click(screen.getByTestId(`assess-pass-${simple.id}`));
    expect(screen.getByTestId(`assess-errors-${simple.id}`).textContent).toContain("needs a note");
    await input(`assess-note-${simple.id}`, "Cooked the sample dish");
    await fireEvent.click(screen.getByTestId(`assess-pass-${simple.id}`));
    await tick();
    expect(characters.list[0].advanced[simple.id]).toBe(1);
    expect(characters.list[0].assessments[0].result).toBe("pass");
    expect(characters.list[0].history.at(-1)?.changes[0]).toContain(`level 1`);
    // The next project targets level II.
    expect(screen.getByTestId(`project-${simple.id}`).textContent).toContain(`${ROMAN_LEVELS[1]} → ${ROMAN_LEVELS[2]}`);
  });

  it("cannot pass without the hours, unless the GM overrides with a note; a failure keeps the hours", async () => {
    await startedCharacter();
    session.setGm(true);
    await tick();
    await fireEvent.click(screen.getByTestId("mode-play"));
    await logHours(simple.id, 1);
    await input(`assess-note-${simple.id}`, "Tried early");
    await fireEvent.click(screen.getByTestId(`assess-pass-${simple.id}`));
    expect(characters.list[0].advanced[simple.id]).toBeUndefined();
    expect(screen.getByTestId(`assess-errors-${simple.id}`).textContent).toContain("effective hours");
    await fireEvent.click(screen.getByTestId(`assess-fail-${simple.id}`));
    await tick();
    expect(characters.list[0].assessments.at(-1)?.result).toBe("fail");
    expect(characters.list[0].ledger).toHaveLength(1);
    await fireEvent.click(screen.getByTestId(`assess-override-${simple.id}`));
    await input(`assess-note-${simple.id}`, "GM accepts the demonstration");
    await fireEvent.click(screen.getByTestId(`assess-pass-${simple.id}`));
    await tick();
    expect(characters.list[0].advanced[simple.id]).toBe(1);
    expect(characters.list[0].assessments.at(-1)?.override).toBe(true);
  });

  it("blocks a level while a prerequisite is missing", async () => {
    await startedCharacter();
    session.setGm(true);
    await tick();
    await fireEvent.click(screen.getByTestId("mode-play"));
    await logHours(withPre.id, targetHours(withPre.complexity, 1));
    expect(screen.getByTestId(`blockers-${withPre.id}`).textContent).toContain("Prerequisite");
    await input(`assess-note-${withPre.id}`, "Passed");
    await fireEvent.click(screen.getByTestId(`assess-pass-${withPre.id}`));
    expect(characters.list[0].advanced[withPre.id]).toBeUndefined();
  });
});

describe("GM fixes after play starts", () => {
  it("only the GM can open a fix; it needs a note, and the history records what changed", async () => {
    await startedCharacter();
    expect(screen.queryByTestId("fix-panel")).toBeNull();
    session.setGm(true);
    await tick();
    await fireEvent.click(screen.getByTestId("fix-begin"));
    expect(screen.getByTestId("step-panel").getAttribute("data-locked")).toBe("false");
    await fireEvent.click(screen.getByTestId("step-attributes"));
    await input("attr-STR", "40");
    expect(screen.getByTestId("fix-changes").textContent).toContain("attributes");
    await fireEvent.click(screen.getByTestId("fix-save"));
    expect(screen.getByTestId("fix-errors").textContent).toContain("needs a note");
    await input("fix-note", "Typo in STR");
    await fireEvent.click(screen.getByTestId("fix-save"));
    await tick();
    const last = characters.list[0].history.at(-1)!;
    expect(last.kind).toBe("gm-fix");
    expect(last.note).toBe("Typo in STR");
    expect(last.changes).toContain("attributes");
    expect(screen.getByTestId("step-panel").getAttribute("data-locked")).toBe("true");
  });

  it("cancelling a fix restores the character", async () => {
    await startedCharacter();
    session.setGm(true);
    await tick();
    const before = characters.list[0].attributes.STR;
    await fireEvent.click(screen.getByTestId("fix-begin"));
    await fireEvent.click(screen.getByTestId("step-attributes"));
    await input("attr-STR", "33");
    expect(characters.list[0].attributes.STR).toBe(33);
    await fireEvent.click(screen.getByTestId("fix-cancel"));
    await tick();
    expect(characters.list[0].attributes.STR).toBe(before);
    expect(characters.list[0].history.filter((h) => h.kind === "gm-fix")).toHaveLength(0);
  });
});

describe("conditions (F20A effects)", () => {
  it("ticks a condition in the Play panel, saves it, and prints it", async () => {
    await startedCharacter();
    session.view = "play";
    await tick();
    await fireEvent.click(screen.getByTestId("cond-Sleepless"));
    await tick();
    expect(characters.list[0].conditions).toEqual(["Sleepless"]);
    await fireEvent.click(screen.getByTestId("cond-Unwell"));
    expect(characters.list[0].conditions).toEqual(["Unwell", "Sleepless"]);
    await fireEvent.click(screen.getByTestId("cond-Sleepless"));
    expect(characters.list[0].conditions).toEqual(["Unwell"]);
    session.view = "build";
    wizard.go("review");
    await tick();
    expect(screen.getByTestId("ps-conditions").textContent).toContain("Unwell");
  });
  it("unknown condition names in a file are dropped", async () => {
    await startedCharacter();
    characters.toggleCondition(characters.list[0].id, "Made up");
    expect(characters.list[0].conditions).toEqual([]);
  });
});

describe("Resolve and aging review (optional modules)", () => {
  it("Resolve shows only when the campaign turns on the individual pool; earn, spend and refresh follow the rules", async () => {
    await startedCharacter();
    session.view = "play";
    await tick();
    expect(screen.queryByTestId("resolve-panel")).toBeNull();
    characters.edit(characters.list[0].id, { campaignRules: { resolve: "individual" } });
    await tick();
    expect(screen.getByTestId("resolve-value").textContent).toContain("2 / 3");
    await fireEvent.click(screen.getByTestId("resolve-earn"));
    expect(characters.list[0].resolve).toBe(3);
    await fireEvent.click(screen.getByTestId("resolve-earn"));
    expect(characters.list[0].resolve).toBe(3);
    for (let i = 0; i < 4; i++) await fireEvent.click(screen.getByTestId("resolve-spend"));
    expect(characters.list[0].resolve).toBe(0);
    await fireEvent.click(screen.getByTestId("resolve-refresh"));
    expect(characters.list[0].resolve).toBe(2);
  });
  it("Team Resolve puts no box on the sheet", async () => {
    await startedCharacter();
    session.view = "play";
    characters.edit(characters.list[0].id, { campaignRules: { resolve: "team" } });
    await tick();
    expect(screen.queryByTestId("resolve-panel")).toBeNull();
    expect(screen.getByTestId("resolve-team")).toBeTruthy();
  });
  it("an aging review moves points, keeps the total, is logged, and is refused too soon", async () => {
    await startedCharacter();
    const id = characters.list[0].id;
    characters.edit(id, { campaignRules: { "aging-review": "on" }, attributes: { STR: 60, CON: 50, DEX: 50, INT: 40, PER: 50, WIL: 50, PRE: 50 } });
    session.view = "play";
    await tick();
    await input("aging-date", "2040-01-01");
    await change("aging-from", "STR");
    await change("aging-to", "INT");
    await input("aging-points", "5");
    await input("aging-note", "Years of desk work");
    await fireEvent.click(screen.getByTestId("aging-age"));
    await fireEvent.click(screen.getByTestId("aging-log"));
    await tick();
    expect(characters.list[0].agingReviews).toHaveLength(1);
    expect(characters.list[0].history.at(-1)?.kind).toBe("aging-review");
    const { effectiveAttributesOf } = await import("@blackbox/sheet-ui");
    const a = effectiveAttributesOf(characters.list[0]);
    expect([a.STR, a.INT, Object.values(a).reduce((n, v) => n + v, 0)]).toEqual([55, 45, 350]);
    await input("aging-date", "2045-01-01");
    await input("aging-note", "Again");
    await fireEvent.click(screen.getByTestId("aging-age"));
    await fireEvent.click(screen.getByTestId("aging-log"));
    await tick();
    expect(screen.getByTestId("aging-errors").textContent).toContain("10 full");
    expect(characters.list[0].agingReviews).toHaveLength(1);
  });
});
