import { describe, expect, it } from "vitest";
import { blankCharacter } from "@blackbox/sheet-ui";
import { CREATION, OCCUPATIONS, applyOccupation } from "@blackbox/engines";
import { STEPS, stepIssues, stepState } from "../lib/wizard";

const bp = OCCUPATIONS.find((o) => o.setting === "BP" && o.primary.length)!;

describe("wizard rules", () => {
  it("has the eight planned steps in order", () => {
    expect(STEPS.map((s) => s.id)).toEqual(["setting", "occupation", "attributes", "skills", "competencies", "equipment", "background", "review"]);
  });

  it("the occupation step needs an occupation from the chosen setting", () => {
    const c = blankCharacter();
    expect(stepIssues(c, "occupation")).toEqual(["Choose an occupation."]);
    expect(stepIssues({ ...c, occupationId: bp.id, setting: bp.setting }, "occupation")).toEqual([]);
    expect(stepIssues({ ...c, occupationId: bp.id, setting: "DZ" }, "occupation")[0]).toContain("another setting");
  });

  it("the attributes step stays locked until they total exactly the creation total", () => {
    const c = blankCharacter();
    const start = CREATION.start * 7;
    expect(start).not.toBe(CREATION.total);
    expect(stepIssues(c, "attributes").join(" ")).toContain(String(CREATION.total));
    const attrs = { ...c.attributes };
    let left = CREATION.total - start;
    for (const k of Object.keys(attrs) as (keyof typeof attrs)[]) {
      const add = Math.min(left, CREATION.max - attrs[k]);
      attrs[k] += add;
      left -= add;
    }
    const done = { ...c, attributes: attrs };
    expect(stepIssues(done, "attributes")).toEqual([]);
  });

  it("unbuilt steps report soon and never block", () => {
    const c = blankCharacter();
    for (const id of ["equipment", "background", "review"] as const) {
      expect(stepState(c, id)).toBe("soon");
      expect(stepIssues(c, id)).toEqual([]);
    }
  });

  it("an occupation's skill allocation is applied when it is picked", () => {
    const c = blankCharacter();
    expect(Object.keys(applyOccupation(c.skills, bp)).length).toBeGreaterThan(0);
  });
});
