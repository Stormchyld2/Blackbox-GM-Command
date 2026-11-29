/**
 * Engine tests. The canonical worked examples come from GM-01 to GM-04, and
 * each engine is cross-checked against the verified tables in @blackbox/rules,
 * so a rules change that is re-extracted but not reflected here fails.
 */
import { describe, expect, it } from "vitest";
import { panel, reference } from "@blackbox/rules";
import {
  DIFFICULTY,
  baseHarm,
  compareInitiative,
  initiative,
  isSimultaneous,
  STANDING_BANDS,
  STANDING_MAX,
  STANDING_MIN,
  STANDING_START,
  STANDING_STEPS,
  circumstanceD20,
  clockTier,
  moveStanding,
  standingBand,
  isValidStanding,
  extendedProgress,
  finalTarget,
  hpLoss,
  injuryPenalty,
  injurySeverity,
  outcomeBands,
  recoveryIndex,
  resilience,
  resolveD100,
  restRecovery,
  stressBand,
  stressGained,
  thresholds,
  type Outcome,
} from "./index";

const table = (panelId: string, sectionId: string, index = 0) =>
  panel(panelId)!.sections.find((s) => s.id === sectionId)!.tables[index];
const num = (cell: string) => Number(cell.replace("−", "-").replace("+", ""));

describe("checks (GM-01)", () => {
  it("difficulty ladder matches the verified R03 table", () => {
    const rows = table("checks", "difficulty").rows;
    expect(DIFFICULTY.map((d) => [d.label, d.modifier])).toEqual(rows.map(([label, mod]) => [label, num(mod)]));
  });

  it("outcome probabilities match the verified R06 table", () => {
    const order: Outcome[] = ["critical-success", "exceptional", "strong", "standard", "failure", "critical-failure"];
    for (const row of table("checks", "outcome-bands").rows) {
      const target = Number(row[0]);
      const counts = order.map((o) => Array.from({ length: 100 }, (_, i) => resolveD100(i + 1, target)).filter((x) => x === o).length);
      expect(counts.map((c) => `${c}%`), `target ${target}`).toEqual(row.slice(1));
    }
  });

  it("outcome bands agree with resolveD100 for every target and roll", () => {
    for (let t = 1; t <= 99; t++)
      for (const band of outcomeBands(t))
        if (band.range) for (let r = band.range[0]; r <= band.range[1]; r++) expect(resolveD100(r, t)).toBe(band.outcome);
  });

  it("worked examples", () => {
    // 1. STR 65, challenging → 55; roll 22 strong.
    expect(finalTarget({ base: 65, difficulty: "challenging" })).toBe(55);
    expect(resolveD100(22, 55)).toBe("strong");
    // 2. Skill 55, two helpers, difficult → 45; a third helper adds nothing.
    expect(finalTarget({ base: 55, difficulty: "difficult", helpers: 2 })).toBe(45);
    expect(finalTarget({ base: 55, difficulty: "difficult", helpers: 3 })).toBe(45);
    // 3. Skill 60, severe → 30; roll 26 standard.
    expect(finalTarget({ base: 60, difficulty: "severe" })).toBe(30);
    expect(resolveD100(26, 30)).toBe("standard");
    // 4. Extended: strong, failure, exceptional, standard → 6.
    expect((["strong", "failure", "exceptional", "standard"] as Outcome[]).map(extendedProgress).reduce((a, b) => a + b)).toBe(6);
    // 5. Clamp: 95 very easy → 99; natural 100 still critical failure.
    expect(finalTarget({ base: 95, difficulty: "very-easy" })).toBe(99);
    expect(resolveD100(100, 99)).toBe("critical-failure");
    // 6. Circumstance D20 5 → minor complication.
    expect(circumstanceD20(5)).toBe("minor-complication");
  });

  it("circumstance D20 matches the verified R04 table", () => {
    const labels: Record<string, string> = {
      "major-complication": "Major complication",
      "minor-complication": "Minor complication",
      neutral: "Neutral",
      opportunity: "Opportunity",
    };
    for (const [range, label] of table("checks", "circumstance-d20").rows) {
      const [lo, hi] = range.split("–").map(Number);
      for (let r = lo; r <= hi; r++) expect(labels[circumstanceD20(r)]).toBe(label);
    }
  });
});

describe("combat and injury (GM-02, GM-03)", () => {
  it("base harm matches the verified F12 D20 table", () => {
    for (const [range, harm] of table("combat", "damage").rows) {
      const [lo, hi] = range.split("–").map(Number);
      for (let r = lo; r <= hi; r++) expect(baseHarm(r)).toBe(Number(harm));
    }
  });

  it("worked damage example: D20 12, moderate, strong, armor 2 → 3 HP", () => {
    expect(hpLoss({ d20: 12, profile: "moderate", outcome: "strong", armor: 2 })).toBe(3);
    expect(hpLoss({ d20: 1, profile: "low", outcome: "standard", armor: 3 })).toBe(0);
  });

  it("injury severity matches the verified F13 table", () => {
    const cases: [number, string, string][] = [
      [0, "No automatic wound", "None"],
      [1, "Minor", "No automatic penalty"],
      [2, "Moderate", "−10"],
      [3, "Moderate", "−10"],
      [4, "Severe", "−20"],
      [6, "Severe", "−20"],
      [7, "Critical", "−30 or infeasible where justified"],
    ];
    const rows = table("injury", "injury-severity").rows;
    for (const [loss, label, penalty] of cases) {
      expect(rows.some((r) => r[1] === label && r[2] === penalty)).toBe(true);
      const sev = injurySeverity(loss);
      expect(sev === "none" ? "No automatic wound" : sev[0].toUpperCase() + sev.slice(1)).toBe(label);
      if (penalty.startsWith("−")) expect(injuryPenalty(sev)).toBe(num(penalty.split(" ")[0]));
    }
  });

  it("worked recovery case: index 65 → 2 HP per day", () => {
    expect(restRecovery(65)).toBe(2);
    expect(restRecovery(59)).toBe(1);
    expect(recoveryIndex(60, 75)).toBe(65);
  });
});

describe("initiative (F11 §4, GM-05)", () => {
  it("matches the derived-stat formula in the verified GM-05 table", () => {
    const row = reference.modals.find((m) => m.id === "npcs")!.sections.find((x) => x.id === "derived")!.tables[0].rows.find((r) => r[0] === "Initiative")!;
    expect(row[1]).toBe("floor((DEX+PER)/2)");
    expect(initiative(50, 70)).toBe(60);
    expect(initiative(55, 50)).toBe(52);
  });
  it("orders highest first, breaks ties by higher PER, then reports a simultaneous tie", () => {
    const list = [
      { initiative: 50, per: 40 },
      { initiative: 60, per: 30 },
      { initiative: 50, per: 55 },
    ].sort(compareInitiative);
    expect(list.map((x) => x.per)).toEqual([30, 55, 40]);
    expect(isSimultaneous({ initiative: 50, per: 40 }, { initiative: 50, per: 40 })).toBe(true);
    expect(isSimultaneous({ initiative: 50, per: 40 }, { initiative: 50, per: 41 })).toBe(false);
  });
});

describe("standing (F16, F23, GM-07)", () => {
  it("reads the scale, steps and bands from the verified data", () => {
    expect([STANDING_MIN, STANDING_START, STANDING_MAX]).toEqual([-10, 0, 10]);
    expect(STANDING_STEPS).toEqual({ minor: 1, significant: 2, major: 3 });
    expect(STANDING_BANDS.map((b) => b.label)).toEqual(["Hostile", "Wary", "Neutral", "Receptive", "Supportive"]);
  });
  it("band edges and one band per value, as in the rules repo's reference test (S-01, S-02)", () => {
    const edges: Record<number, string> = { [-10]: "Hostile", [-6]: "Hostile", [-5]: "Wary", [-2]: "Wary", [-1]: "Neutral", 0: "Neutral", 1: "Neutral", 2: "Receptive", 5: "Receptive", 6: "Supportive", 10: "Supportive" };
    for (const [v, label] of Object.entries(edges)) expect(standingBand(Number(v)).label).toBe(label);
    const counts: Record<string, number> = {};
    for (let v = STANDING_MIN; v <= STANDING_MAX; v++) counts[standingBand(v).label] = (counts[standingBand(v).label] ?? 0) + 1;
    expect(counts).toEqual({ Hostile: 5, Wary: 4, Neutral: 3, Receptive: 4, Supportive: 5 });
  });
  it("moves by tier and clamps at the ends (S-03, S-04)", () => {
    expect(moveStanding(moveStanding(moveStanding(0, "minor", 1), "significant", 1), "major", -1)).toBe(0);
    let v = 0;
    for (let i = 0; i < 6; i++) v = moveStanding(v, "major", 1);
    expect(v).toBe(10);
    for (let i = 0; i < 9; i++) v = moveStanding(v, "major", -1);
    expect(v).toBe(-10);
  });
  it("needs an audience (S-05) and maps clock targets to tiers", () => {
    expect(isValidStanding("")).toBe(false);
    expect(isValidStanding(" the party ")).toBe(true);
    expect([4, 6, 8, 12].map(clockTier)).toEqual(["minor", "significant", "major", "major"]);
    expect(clockTier(5)).toBeNull();
  });
});

describe("stress (GM-04)", () => {
  it("P=50 example bands: 0–24, 25–49, 50–74, 75–100", () => {
    const t = thresholds(50);
    expect(t).toEqual({ strained: 25, pressured: 50, overwhelmed: 75 });
    expect([24, 25, 49, 50, 74, 75, 100].map((s) => stressBand(s, t))).toEqual([
      "composed", "strained", "strained", "pressured", "pressured", "overwhelmed", "overwhelmed",
    ]);
    expect(resilience(55, 45)).toBe(50);
    expect(thresholds(90).overwhelmed).toBe(100);
  });

  it("stress gained matches the verified table", () => {
    expect(table("stress", "pressure-event", 0).rows[0]).toEqual(["Stress value", "5", "10", "20"]);
    expect(stressGained("moderate", "strong")).toBe(0);
    expect(stressGained("moderate", "standard")).toBe(5);
    expect(stressGained("low", "standard")).toBe(2);
    expect(stressGained("high", "failure")).toBe(20);
    expect(stressGained("high", "critical-failure")).toBe(25);
  });
});
