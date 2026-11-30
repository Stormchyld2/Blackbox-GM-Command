import { describe, expect, it } from "vitest";
import { COMPETENCIES, competencyLines, competencyCdr } from "./character";
import {
  CREDIT_MODES, MAX_HOURS_PER_DAY, TARGET_HOURS, advanceIssues, creditMode, effectiveHours, effectiveLevels, prerequisitesOf, progressFor, targetHours, totalCdr, validateEntry, type LedgerEntry,
} from "./training";

const entry = (over: Partial<LedgerEntry> = {}): LedgerEntry => ({ id: "e1", date: "2026-12-01", source: "downtime", competencyId: "G-001", level: 1, actualHours: 4, mode: "study", evidence: "Practised basic dishes", approver: "", gmApproved: false, ...over });

describe("training rules are read from the verified source", () => {
  it("hours by complexity and level match the approved revision", () => {
    expect(TARGET_HOURS[0]).toEqual([4, 8, 16, 32, 64]);
    expect(TARGET_HOURS[3]).toEqual([40, 80, 160, 320, 640]);
    expect(TARGET_HOURS[5]).toEqual([50, 100, 200, 400, 1600]);
    expect(TARGET_HOURS[6]).toEqual([90, 180, 360, 720, 2880]);
    expect(TARGET_HOURS.map((r) => r.reduce((a, b) => a + b, 0))).toEqual([124, 248, 496, 1240, 2480, 2350, 4230]);
  });
  it("credit modes are 1.00, 1.25, 1.50, 1.75, 2.00 and only the last needs the GM", () => {
    expect(CREDIT_MODES.map((m) => m.multiplier)).toEqual([1, 1.25, 1.5, 1.75, 2]);
    expect(CREDIT_MODES.filter((m) => m.needsGm).map((m) => m.id)).toEqual(["intensive"]);
  });
  it("effective hours are actual hours times the mode, never stacked", () => {
    expect(effectiveHours(entry({ actualHours: 8, mode: "study" }))).toBe(8);
    expect(effectiveHours(entry({ actualHours: 8, mode: "field" }))).toBe(12);
    expect(effectiveHours(entry({ actualHours: 8, mode: "intensive" }))).toBe(16);
    expect(creditMode("nope")).toBeUndefined();
  });
  it("every catalogue prerequisite parses, and the fixed levels are I/I/II/III/IV", () => {
    expect(COMPETENCIES.every((c) => Array.isArray(prerequisitesOf(c.id)))).toBe(true);
    expect(prerequisitesOf("G-001")).toEqual([]);
    const multi = COMPETENCIES.find((c) => prerequisitesOf(c.id).length === 2)!;
    expect(prerequisitesOf(multi.id).every((p) => /^(SL-|DZ-)?[GP]-\d+$/.test(p.id))).toBe(true);
  });
});

describe("ledger entries", () => {
  it("accept a complete entry", () => expect(validateEntry(entry())).toEqual([]));
  it("require evidence, a source, hours and a mode", () => {
    expect(validateEntry(entry({ evidence: " " })).map((i) => i.message).join()).toContain("evidence");
    expect(validateEntry(entry({ source: "" })).map((i) => i.message).join()).toContain("source");
    expect(validateEntry(entry({ actualHours: 0 })).length).toBeGreaterThan(0);
    expect(validateEntry(entry({ mode: "x" as never })).length).toBeGreaterThan(0);
  });
  it("2.00× needs advance GM approval", () => {
    expect(validateEntry(entry({ mode: "intensive" })).map((i) => i.message).join()).toContain("GM approval");
    expect(validateEntry(entry({ mode: "intensive", gmApproved: true }))).toEqual([]);
  });
  it("one day never holds more than 24 actual hours across projects", () => {
    const other = entry({ id: "e2", competencyId: "G-002", actualHours: 20 });
    expect(validateEntry(entry({ actualHours: 5 }), [other]).map((i) => i.message).join()).toContain("never counted twice");
    expect(validateEntry(entry({ actualHours: MAX_HOURS_PER_DAY - 20 }), [other])).toEqual([]);
  });
});

describe("progress and advancement", () => {
  const c1 = COMPETENCIES.find((c) => c.complexity === 1 && prerequisitesOf(c.id).length === 0)!;
  it("hours accumulate per target level and make a character eligible, not proficient", () => {
    const target = targetHours(1, 1);
    const e = [entry({ competencyId: c1.id, actualHours: target - 1 })];
    expect(progressFor(e, c1.id, 1)).toMatchObject({ eligible: false, remaining: 1 });
    e.push(entry({ id: "e2", date: "2026-12-02", competencyId: c1.id, actualHours: 1 }));
    expect(progressFor(e, c1.id, 1).eligible).toBe(true);
    // Hours logged for level 1 do not count toward level 2.
    expect(progressFor(e, c1.id, 2).effective).toBe(0);
  });
  it("hours are kept after a failed assessment (they simply stay in the ledger)", () => {
    const e = [entry({ competencyId: c1.id, actualHours: 100 })];
    expect(progressFor(e, c1.id, 1).effective).toBe(100);
  });
  it("blocks out-of-order levels, missing hours and unmet prerequisites", () => {
    const e = [entry({ competencyId: c1.id, level: 2, actualHours: 1 })];
    expect(advanceIssues({ competencyId: c1.id, currentLevel: 0, targetLevel: 2, entries: e, levelOf: () => 0 }).join()).toContain("in order");
    expect(advanceIssues({ competencyId: c1.id, currentLevel: 1, targetLevel: 2, entries: e, levelOf: () => 0 }).join()).toContain("more effective hours");
    const withPre = COMPETENCIES.find((c) => prerequisitesOf(c.id).length > 0)!;
    const pre = prerequisitesOf(withPre.id)[0];
    const full = [entry({ competencyId: withPre.id, level: 1, actualHours: 1000 })];
    expect(advanceIssues({ competencyId: withPre.id, currentLevel: 0, targetLevel: 1, entries: full, levelOf: () => 0 }).join()).toContain(pre.id);
    expect(advanceIssues({ competencyId: withPre.id, currentLevel: 0, targetLevel: 1, entries: full, levelOf: () => 1 })).toEqual([]);
  });
  it("a higher target needs prerequisites at II, III, IV by target level", () => {
    const withPre = COMPETENCIES.find((c) => prerequisitesOf(c.id).length > 0)!;
    const hours = [3, 4, 5].map((lv) => entry({ id: `h${lv}`, date: `2026-12-0${lv}`, competencyId: withPre.id, level: lv, actualHours: 10000 }));
    expect(advanceIssues({ competencyId: withPre.id, currentLevel: 2, targetLevel: 3, entries: hours, levelOf: () => 1 }).join()).toContain("must be level 2");
    expect(advanceIssues({ competencyId: withPre.id, currentLevel: 4, targetLevel: 5, entries: hours, levelOf: () => 3 }).join()).toContain("must be level 4");
  });
  it("effective levels put earned levels on top of creation, with CDR from the level reached", () => {
    const lines = competencyLines({ grants: [], excluded: [], personal: { [c1.id]: 1 } });
    const levels = effectiveLevels(lines, { [c1.id]: 3 });
    expect(levels).toEqual([{ id: c1.id, level: 3, cdr: competencyCdr(1, 3) }]);
    expect(totalCdr(levels)).toBe(700);
    // Advancing never lowers a creation level.
    expect(effectiveLevels(lines, { [c1.id]: 0 })[0].level).toBe(1);
  });
});
