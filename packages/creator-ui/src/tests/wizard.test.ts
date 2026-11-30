import { describe, expect, it } from "vitest";
import { blankCharacter } from "@blackbox/sheet-ui";
import { CREATION, OCCUPATIONS, applyOccupation } from "@blackbox/engines";
import { STEPS, reviewFindings, stepIssues, stepState } from "../lib/wizard";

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

  it("every planned step is built", () => {
    expect(STEPS.every((s) => s.built)).toBe(true);
    expect(stepState(blankCharacter(), "review")).not.toBe("soon");
  });

  it("the equipment step blocks on a constrained kit that leaves out the wrong number of items", () => {
    const c = { ...blankCharacter(), occupationId: bp.id, setting: bp.setting, tier: "constrained" as const };
    expect(stepIssues(c, "equipment").length).toBeGreaterThan(0);
    expect(stepIssues({ ...c, tier: "ordinary" as const }, "equipment")).toEqual([]);
  });

  it("the review lists problems from every step, and the name as a warning", () => {
    const found = reviewFindings(blankCharacter());
    expect(found.map((f) => f.step)).toEqual(expect.arrayContaining(["Occupation", "Attributes", "Background"]));
    expect(found.find((f) => f.step === "Background")?.severity).toBe("warning");
  });

  it("an occupation's skill allocation is applied when it is picked", () => {
    const c = blankCharacter();
    expect(Object.keys(applyOccupation(c.skills, bp)).length).toBeGreaterThan(0);
  });
});
