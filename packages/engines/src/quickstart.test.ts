import { describe, expect, it } from "vitest";
import {
  ATTRIBUTES, COMPETENCY_BUDGET, CREATION, OCCUPATIONS, SKILL_RULES, applyOccupation, blankAttributes, competencyLines, competencyTotals, prerequisiteFindings,
  quickStartPoints, skillLines, validateCompetencies, validateSkills,
} from "./index";

const even = () => Object.fromEntries(ATTRIBUTES.map((a) => [a, CREATION.total / ATTRIBUTES.length])) as ReturnType<typeof blankAttributes>;

describe("quick start points", () => {
  it("is legal and spends both pools for every occupation in every setting", () => {
    for (const o of OCCUPATIONS) {
      const attributes = even();
      const r = quickStartPoints({ occupation: o, setting: o.setting, attributes, skills: applyOccupation({}, o), competencies: {}, excluded: [] });
      const sk = validateSkills(skillLines(attributes, r.skills));
      expect(sk.filter((f) => f.severity === "error"), o.name).toEqual([]);
      expect(sk.some((f) => f.message.includes("personal points unspent")), `${o.name} personal`).toBe(false);
      const lines = competencyLines({ grants: o.grants, excluded: [], personal: r.competencies });
      expect(validateCompetencies(lines, o.setting).filter((f) => f.severity === "error"), o.name).toEqual([]);
      expect(prerequisiteFindings(lines), o.name).toEqual([]);
      expect(competencyTotals(lines).spent, `${o.name} competency points`).toBe(COMPETENCY_BUDGET[o.setting]);
      // General access only: nothing needing a qualification was added.
      expect(Object.keys(r.competencies).every((id) => id.startsWith("G-") || id.startsWith("SL-G") || id.startsWith("DZ-G")), o.name).toBe(true);
    }
  });

  it("only fills what is unspent and never changes what the player set", () => {
    const o = OCCUPATIONS.find((x) => x.setting === "BP" && x.primary.length)!;
    const skills = applyOccupation({ Athletics: { occupational: 0, personal: 20 } }, o);
    const r = quickStartPoints({ occupation: o, setting: "BP", attributes: even(), skills, competencies: {}, excluded: [] });
    expect(r.skills.Athletics.personal).toBe(20);
    const personal = Object.values(r.skills).reduce((n, x) => n + x.personal, 0);
    expect(personal).toBe(SKILL_RULES.personalPool);
  });
});
