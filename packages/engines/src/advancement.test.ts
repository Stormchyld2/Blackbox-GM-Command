import { describe, expect, it } from "vitest";
import { ATTRIBUTE_CAP, ATTRIBUTE_MIN_DAYS, ATTRIBUTE_MIN_HOURS, HOURS_PER_MARK, INCREASE_BANDS, SKILL_CAP, attributeCheckIssues, attributeChance, increaseFor, marksFromHours, resolveAttributeCheck, resolveSkillCheck } from "./advancement";

describe("rules read from F10B", () => {
  it("has the caps, floors and D20 bands the document states", () => {
    expect([SKILL_CAP, ATTRIBUTE_CAP, HOURS_PER_MARK, ATTRIBUTE_MIN_HOURS, ATTRIBUTE_MIN_DAYS]).toEqual([99, 100, 40, 20, 30]);
    expect(INCREASE_BANDS).toEqual([{ from: 1, to: 5, gain: 1 }, { from: 6, to: 10, gain: 2 }, { from: 11, to: 15, gain: 3 }, { from: 16, to: 20, gain: 4 }]);
    expect([1, 5, 6, 10, 11, 15, 16, 20].map(increaseFor)).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
  });
});

describe("skill checkpoint roll (F10B section 2, examples in section 6)", () => {
  it("example 1: Stealth 62, D100 71 and D20 13 gives 65; Persuasion 48, D100 40 fails", () => {
    expect(resolveSkillCheck({ before: 62, d100: 71, d20: 13 })).toEqual({ status: "advanced", before: 62, d100: 71, d20: 13, increase: 3, after: 65 });
    expect(resolveSkillCheck({ before: 48, d100: 40, d20: null })).toEqual({ status: "failed", before: 48, d100: 40, after: 48 });
  });
  it("example 2: two marks, the second against the new value", () => {
    const first = resolveSkillCheck({ before: 75, d100: 76, d20: 18 });
    expect(first).toMatchObject({ status: "advanced", increase: 4, after: 79 });
    expect(resolveSkillCheck({ before: 79, d100: 78, d20: null })).toMatchObject({ status: "failed", after: 79 });
  });
  it("a tie is a failure (strictly above), a roll of 100 succeeds below 99, 99 needs no roll, the cap holds", () => {
    expect(resolveSkillCheck({ before: 50, d100: 50, d20: null }).status).toBe("failed");
    expect(resolveSkillCheck({ before: 50, d100: 51, d20: 1 })).toMatchObject({ status: "advanced", after: 51 });
    expect(resolveSkillCheck({ before: 98, d100: 100, d20: 20 })).toMatchObject({ status: "advanced", increase: 4, after: 99 });
    expect(resolveSkillCheck({ before: 99, d100: null, d20: null })).toEqual({ status: "no-roll", before: 99, after: 99 });
  });
  it("never invents a roll: a missing die leaves it pending, and impossible dice are refused", () => {
    expect(resolveSkillCheck({ before: 40, d100: null, d20: null })).toEqual({ status: "pending", need: "d100", before: 40 });
    expect(resolveSkillCheck({ before: 40, d100: 70, d20: null })).toEqual({ status: "pending", need: "d20", before: 40 });
    expect(resolveSkillCheck({ before: 40, d100: 0, d20: null }).status).toBe("invalid");
    expect(resolveSkillCheck({ before: 40, d100: 101, d20: null }).status).toBe("invalid");
    expect(resolveSkillCheck({ before: 40, d100: 70.5, d20: null }).status).toBe("invalid");
    expect(resolveSkillCheck({ before: 40, d100: 70, d20: 21 }).status).toBe("invalid");
    expect(resolveSkillCheck({ before: 40, d100: 30, d20: 5 }).status).toBe("invalid");
  });
  it("reproduces the F10 section 8 expected gain per mark from all 400 roll pairs", () => {
    const expected = (v: number) => {
      let gain = 0;
      for (let a = 1; a <= 100; a++) for (let b = 1; b <= 20; b++) {
        const r = resolveSkillCheck({ before: v, d100: a, d20: a > v ? b : null });
        if (r.status === "advanced") gain += r.after - r.before;
      }
      return gain / 2000;
    };
    for (const [v, e] of [[15, 2.125], [30, 1.75], [50, 1.25], [75, 0.625], [85, 0.375], [95, 0.125], [98, 0.02], [99, 0]] as const) {
      expect(v >= 99 ? 0 : expected(v)).toBeCloseTo(e, 3);
    }
  });
});

describe("attribute advancement (F10B section 3)", () => {
  it("example 3: Priya PER 52, roll 52 fails, next month 53 succeeds", () => {
    expect(resolveAttributeCheck(52, 52)).toEqual({ status: "failed", before: 52, d100: 52, after: 52 });
    expect(resolveAttributeCheck(52, 53)).toEqual({ status: "advanced", before: 52, d100: 53, after: 53 });
  });
  it("gives +1 only, to a ceiling of 100, and refuses a missing or impossible roll", () => {
    expect(resolveAttributeCheck(99, 100)).toMatchObject({ status: "advanced", after: 100 });
    expect(resolveAttributeCheck(100, 100)).toMatchObject({ status: "failed", after: 100 });
    expect(resolveAttributeCheck(50, null)).toEqual({ status: "pending", before: 50 });
    expect(resolveAttributeCheck(50, 0).status).toBe("invalid");
  });
  it("matches the pace table: chance 100 minus the value, expected months from 15 to 30 is 19.3", () => {
    expect(attributeChance(80)).toBe(20);
    const months = (from: number, to: number) => { let m = 0; for (let v = from; v < to; v++) m += 100 / attributeChance(v); return m; };
    expect(months(15, 30)).toBeCloseTo(19.3, 1);
    expect(months(30, 50)).toBeCloseTo(33.4, 1);
    expect(months(70, 80)).toBeCloseTo(39.7, 1);
  });
  const ok = { attribute: "PER", month: "2026-11", date: "2026-11-30", hours: 24, evidence: "Survey and observation work", approval: "GM Dana" };
  it("needs GM approval, evidence, 20 hours, one check a month and 30 days between checkpoints", () => {
    expect(attributeCheckIssues(ok, [])).toEqual([]);
    expect(attributeCheckIssues({ ...ok, approval: " " }, []).join()).toContain("GM must approve");
    expect(attributeCheckIssues({ ...ok, evidence: "" }, []).join()).toContain("evidence");
    expect(attributeCheckIssues({ ...ok, hours: 19 }, []).join()).toContain("At least 20 active hours");
    expect(attributeCheckIssues({ ...ok, attribute: "LUCK" }, []).join()).toContain("Nominate one attribute");
    expect(attributeCheckIssues({ ...ok, month: "11/2026" }, []).join()).toContain("month");
    expect(attributeCheckIssues(ok, [{ attribute: "STR", month: "2026-11", date: "2026-11-02" }]).join()).toContain("at most one a month");
    expect(attributeCheckIssues({ ...ok, month: "2026-12", date: "2026-12-10" }, [{ attribute: "PER", month: "2026-11", date: "2026-11-30" }]).join()).toContain("at least 30 days");
    expect(attributeCheckIssues({ ...ok, month: "2026-12", date: "2026-12-30" }, [{ attribute: "PER", month: "2026-11", date: "2026-11-30" }])).toEqual([]);
  });
});

describe("downtime marks", () => {
  it("one mark per completed 40 hours, with partial hours carried", () => {
    expect(marksFromHours(160)).toEqual({ marks: 4, carry: 0 });
    expect(marksFromHours(95)).toEqual({ marks: 2, carry: 15 });
    expect(marksFromHours(39)).toEqual({ marks: 0, carry: 39 });
    expect(marksFromHours(-5)).toEqual({ marks: 0, carry: 0 });
  });
});
