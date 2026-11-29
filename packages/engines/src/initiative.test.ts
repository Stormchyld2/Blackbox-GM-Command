import { describe, expect, it } from "vitest";
import { reference } from "@blackbox/rules";
import { IM_DIVISOR, IM_OFFSET, IM_TABLE, actionBudget, compareInitiative, firstRoundForJoiner, initiativeModifier, initiativeScore, isSimultaneous, orderEncounter, scoreFor, surpriseActive } from "./initiative";

describe("initiative modifier (F11 4.1)", () => {
  it("reads the formula from the rules", () => expect([IM_OFFSET, IM_DIVISOR]).toEqual([50, 10]));
  it("matches every bucket of the published table", () => {
    expect(IM_TABLE).toHaveLength(8);
    expect(IM_TABLE[0]).toEqual([15, 19, -4]);
    expect(IM_TABLE[7]).toEqual([80, 80, 3]);
    for (const [lo, hi, im] of IM_TABLE) for (let i = lo; i <= hi; i++) expect(initiativeModifier(i)).toBe(im);
  });
  it("covers the whole 15–80 stat range with no gaps", () => {
    for (let i = 15; i <= 80; i++) expect(IM_TABLE.some(([lo, hi]) => i >= lo && i <= hi)).toBe(true);
  });
  it("score = D20 + IM; rejects bad dice", () => {
    expect(initiativeScore(11, 65)).toBe(12);
    expect(initiativeScore(1, 15)).toBe(-3);
    expect(() => initiativeScore(0, 50)).toThrow();
    expect(() => initiativeScore(21, 50)).toThrow();
  });
  it("quick option uses the stat; an unrolled die has no score", () => {
    expect(scoreFor({ d20: 0, initiative: 62, quick: true })).toBe(62);
    expect(scoreFor({ d20: 0, initiative: 62, quick: false })).toBeNull();
    expect(scoreFor({ d20: 9, initiative: 62, quick: false })).toBe(10);
  });
  it("matches the GM-02 flow row", () => {
    const row = reference.panels.find((p) => p.id === "combat")!.sections.find((s) => s.id === "encounter-flow")!.tables[0].rows.find((r) => r[0] === "Initiative")!;
    expect(row[1]).toContain("D20 + IM");
  });
});

describe("order (F11 4.1 ties)", () => {
  it("score, then stat, then PER; then simultaneous", () => {
    const list = [
      { id: "a", score: 10, initiative: 50, per: 40 },
      { id: "b", score: 12, initiative: 40, per: 40 },
      { id: "c", score: 10, initiative: 55, per: 30 },
      { id: "d", score: 10, initiative: 55, per: 35 },
    ];
    expect(orderEncounter(list).map((x) => x.id)).toEqual(["b", "d", "c", "a"]);
    expect(isSimultaneous({ score: 10, initiative: 55, per: 35 }, { score: 10, initiative: 55, per: 35 })).toBe(true);
    expect(isSimultaneous({ score: 10, initiative: 55, per: 35 }, { score: 11, initiative: 55, per: 35 })).toBe(false);
  });
  it("unrolled participants sort last", () => {
    expect(orderEncounter([{ id: "x", score: null, initiative: 80, per: 80 }, { id: "y", score: -3, initiative: 15, per: 15 }]).map((x) => x.id)).toEqual(["y", "x"]);
  });
  it("without a score the stat is the score (old deterministic order)", () => {
    expect(compareInitiative({ initiative: 60, per: 1 }, { initiative: 50, per: 99 })).toBeLessThan(0);
  });
});

describe("delay (F11 4.3)", () => {
  const base = [
    { id: "a", score: 15, initiative: 50, per: 50 },
    { id: "b", score: 12, initiative: 50, per: 50 },
    { id: "c", score: 9, initiative: 50, per: 50 },
    { id: "d", score: 5, initiative: 50, per: 50 },
  ];
  it("sits directly behind the participant they delayed after, score unchanged", () => {
    const list = base.map((p) => (p.id === "a" ? { ...p, after: "c" } : p));
    expect(orderEncounter(list).map((x) => x.id)).toEqual(["b", "c", "a", "d"]);
    expect(list[0].score).toBe(15);
  });
  it("two delayers behind one target keep their listed order; chains resolve", () => {
    expect(orderEncounter(base.map((p) => (p.id === "a" || p.id === "b" ? { ...p, after: "d" } : p))).map((x) => x.id)).toEqual(["c", "d", "a", "b"]);
    expect(orderEncounter(base.map((p) => (p.id === "a" ? { ...p, after: "b" } : p.id === "b" ? { ...p, after: "d" } : p))).map((x) => x.id)).toEqual(["c", "d", "b", "a"]);
  });
  it("a missing target or a cycle falls back to own score", () => {
    expect(orderEncounter(base.map((p) => (p.id === "a" ? { ...p, after: "zzz" } : p))).map((x) => x.id)).toEqual(["a", "b", "c", "d"]);
    expect(orderEncounter(base.map((p) => (p.id === "a" ? { ...p, after: "b" } : p.id === "b" ? { ...p, after: "a" } : p))).map((x) => x.id)).toEqual(["c", "d", "a", "b"]);
  });
});

describe("surprise (F11 4.2)", () => {
  it("applies only when some but not all are surprised", () => {
    expect(surpriseActive([{ surprised: true }, { surprised: false }])).toBe(true);
    expect(surpriseActive([{ surprised: true }, { surprised: true }])).toBe(false);
    expect(surpriseActive([{ surprised: false }, { surprised: false }])).toBe(false);
    expect(surpriseActive([])).toBe(false);
  });
  it("a surprised participant loses main, move and reaction in round 1 only", () => {
    expect(actionBudget({ surprised: true, round: 1, surpriseActive: true })).toEqual({ main: false, move: false, reaction: false });
    expect(actionBudget({ surprised: true, round: 2, surpriseActive: true })).toEqual({ main: true, move: true, reaction: true });
    expect(actionBudget({ surprised: false, round: 1, surpriseActive: true }).main).toBe(true);
    expect(actionBudget({ surprised: true, round: 1, surpriseActive: false }).main).toBe(true);
  });
  it("a participant unable to act has no budget", () => {
    expect(actionBudget({ surprised: false, round: 3, surpriseActive: false, unable: true }).reaction).toBe(false);
  });
});

describe("joining (F11 4.4)", () => {
  const order = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "j" }];
  it("later in the round than the current turn: acts this round", () => expect(firstRoundForJoiner(order, "b", "j", 3)).toBe(3));
  it("earlier or equal: first acts next round", () => {
    expect(firstRoundForJoiner(order, "j", "a", 3)).toBe(4);
    expect(firstRoundForJoiner(order, "a", "a", 3)).toBe(4);
  });
  it("before anyone has acted, joins this round", () => expect(firstRoundForJoiner(order, "", "a", 1)).toBe(1));
});
