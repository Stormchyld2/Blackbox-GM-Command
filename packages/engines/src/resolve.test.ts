import { describe, expect, it } from "vitest";
import { AGING_MAX_POINTS, AGING_MENTAL, AGING_PHYSICAL, RESOLVE_MAX, RESOLVE_REFRESH, agingReviewIssues, agingShifts, earnResolve, refreshResolve, spendResolve } from "./resolve";

const attrs = { STR: 50, CON: 50, DEX: 50, INT: 50, PER: 50, WIL: 50, PRE: 50 };
const ok = { date: "2040-01-01", from: "STR" as const, to: "INT" as const, points: 5, note: "Slowing down, sharper judgment", ageConfirmed: true };

describe("Resolve (F28A 5.1)", () => {
  it("reads 0 to 3 and refresh to 2 from the rules", () => {
    expect([RESOLVE_MAX, RESOLVE_REFRESH]).toEqual([3, 2]);
  });
  it("refresh raises below 2 to 2 and keeps 2 or 3; earn caps at 3; spend never goes below 0", () => {
    expect([0, 1, 2, 3].map(refreshResolve)).toEqual([2, 2, 2, 3]);
    expect(earnResolve(2)).toBe(3);
    expect(earnResolve(3)).toBe(3);
    expect(spendResolve(1)).toBe(0);
    expect(spendResolve(0)).toBeNull();
  });
});

describe("aging review (F07A 2.3)", () => {
  it("reads up to 5 points between STR/CON/DEX and INT/PER/WIL/PRE from the rules", () => {
    expect(AGING_MAX_POINTS).toBe(5);
    expect(AGING_PHYSICAL).toEqual(["STR", "CON", "DEX"]);
    expect(AGING_MENTAL).toEqual(["INT", "PER", "WIL", "PRE"]);
  });
  it("accepts a legal review and keeps the attribute total", () => {
    expect(agingReviewIssues(ok, attrs, [], 100)).toEqual([]);
    const s = agingShifts([{ id: "a", date: ok.date, from: "STR", to: "INT", points: 5, note: "x" }]);
    expect(s).toEqual({ STR: -5, INT: 5 });
    expect(Object.values(s).reduce((n, v) => n + (v ?? 0), 0)).toBe(0);
  });
  it("refuses: under 50, same side, over 5, no note, too soon, below 1, above ceiling", () => {
    expect(agingReviewIssues({ ...ok, ageConfirmed: false }, attrs, [], 100).join()).toContain("aged 50");
    expect(agingReviewIssues({ ...ok, to: "CON" }, attrs, [], 100).join()).toContain("between STR");
    expect(agingReviewIssues({ ...ok, points: 6 }, attrs, [], 100).join()).toContain("1 to 5");
    expect(agingReviewIssues({ ...ok, note: " " }, attrs, [], 100).join()).toContain("note");
    const prev = [{ id: "a", date: "2040-01-01", from: "STR" as const, to: "INT" as const, points: 1, note: "x" }];
    expect(agingReviewIssues({ ...ok, date: "2049-12-31" }, attrs, prev, 100).join()).toContain("10 full");
    expect(agingReviewIssues({ ...ok, date: "2050-01-01" }, attrs, prev, 100)).toEqual([]);
    expect(agingReviewIssues(ok, { ...attrs, STR: 3 }, [], 100).join()).toContain("below 1");
    expect(agingReviewIssues(ok, { ...attrs, INT: 98 }, [], 100).join()).toContain("above 100");
  });
});
