import { describe, expect, it } from "vitest";
import { COMPETENCIES, competencyLines, conditionPenalty, prerequisiteFindings, prerequisitesOf } from "./index";

const withPre = COMPETENCIES.find((c) => prerequisitesOf(c.id).length === 1 && c.complexity <= 2)!;
const pre = prerequisitesOf(withPre.id)[0];

describe("prerequisites at creation", () => {
  it("is an error when a personal level lacks the prerequisite, naming it", () => {
    const lines = competencyLines({ grants: [], excluded: [], personal: { [withPre.id]: 1 } });
    const f = prerequisiteFindings(lines);
    expect(f).toHaveLength(1);
    expect(f[0].severity).toBe("error");
    expect(f[0].message).toContain(pre.name);
  });
  it("passes when the prerequisite is held at level I for a level I or II target, including from a grant", () => {
    const lines = competencyLines({ grants: [[pre.id, 1]], excluded: [], personal: { [withPre.id]: 2 } });
    expect(prerequisiteFindings(lines)).toEqual([]);
  });
  it("needs level II of the prerequisite for a level III target", () => {
    const low = competencyLines({ grants: [[pre.id, 1]], excluded: [], personal: { [withPre.id]: 3 } });
    expect(prerequisiteFindings(low)[0].message).toContain("needs");
    const ok = competencyLines({ grants: [[pre.id, 2]], excluded: [], personal: { [withPre.id]: 3 } });
    expect(prerequisiteFindings(ok)).toEqual([]);
  });
  it("is only a warning for a GM build, and an omitted grant does not count", () => {
    const lines = competencyLines({ grants: [[pre.id, 2]], excluded: [pre.id], personal: { [withPre.id]: 1 } });
    expect(prerequisiteFindings(lines, true)[0].severity).toBe("warning");
    expect(prerequisiteFindings(lines)[0].severity).toBe("error");
  });
  it("does not check an occupation grant that is not raised", () => {
    expect(prerequisiteFindings(competencyLines({ grants: [[withPre.id, 2]], excluded: [], personal: {} }))).toEqual([]);
  });
});

describe("condition penalties", () => {
  it("reads Unwell and Ill from the rule text, others have none", () => {
    expect(conditionPenalty("Unwell")).toBe(-10);
    expect(conditionPenalty("Ill")).toBe(-20);
    expect(conditionPenalty("Weakened")).toBe(0);
    expect(conditionPenalty("Sleepless")).toBe(0);
  });
});
