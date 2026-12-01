import { describe, expect, it } from "vitest";
import { CONDITIONS, conditionNames } from "./conditions";

describe("conditions (F20A section 2)", () => {
  it("lists the four illness effects from the rules, not Harm", () => {
    expect(conditionNames).toEqual(["Unwell", "Ill", "Weakened", "Sleepless"]);
    expect(CONDITIONS.find((c) => c.name === "Sleepless")!.text).toContain("10 instead of 20");
  });
});
