import { describe, expect, it } from "vitest";
import { AGE_BANDS, ageSkillCap, bandFor, blankAttributes, skillLines, validateAge, validateSkills, withTrade, withoutTrade, type Attributes } from "./index";

const attrs = (o: Partial<Attributes> = {}): Attributes => ({ ...blankAttributes(), STR: 50, CON: 50, DEX: 50, INT: 50, PER: 50, WIL: 50, PRE: 50, ...o });
const errors = (age: number, t: Parameters<typeof validateAge>[1]) => validateAge(age, t).filter((f) => f.severity === "error").map((f) => f.message);

describe("starting age bands (F07A 2.4)", () => {
  it("reads four bands from the rules", () => {
    expect(AGE_BANDS.map((b) => [b.min, b.max, b.points, b.skillCap])).toEqual([[18, 29, 5, 0], [30, 49, 0, 0], [50, 69, 5, 25], [70, Infinity, 5, 25]]);
    expect(bandFor(17)).toBeUndefined();
    expect(bandFor(29)?.min).toBe(18);
    expect(bandFor(30)?.points).toBe(0);
    expect(bandFor(95)?.min).toBe(70);
  });

  it("trades toward physical when young and toward mental when older, and nothing in between", () => {
    expect(errors(25, { from: "INT", to: "STR", points: 5 })).toEqual([]);
    expect(errors(25, { from: "STR", to: "INT", points: 5 })[0]).toContain("wrong direction");
    expect(errors(55, { from: "DEX", to: "PER", points: 3 })).toEqual([]);
    expect(errors(55, { from: "PER", to: "DEX", points: 3 })[0]).toContain("wrong direction");
    expect(errors(72, { from: "CON", to: "WIL", points: 5 })).toEqual([]);
    expect(errors(40, { from: "STR", to: "INT", points: 1 })[0]).toContain("no age trade");
  });

  it("refuses an oversized or empty trade, a missing age, and an age outside the bands", () => {
    expect(errors(25, { from: "INT", to: "STR", points: 6 })[0]).toContain("at most 5");
    expect(errors(25, { from: "INT", to: "STR", points: 0 }).length).toBeGreaterThan(0);
    expect(errors(0, { from: "INT", to: "STR", points: 2 })[0]).toContain("needs a starting age");
    expect(errors(16, null)[0]).toContain("not in any band");
    expect(errors(30, null)).toEqual([]);
  });

  it("keeps the 350 total and the 15 to 80 range", () => {
    const t = { from: "INT", to: "STR", points: 5 } as const;
    const a = withTrade(attrs(), t)!;
    expect(a.STR).toBe(55);
    expect(a.INT).toBe(45);
    expect(Object.values(a).reduce((n, v) => n + v, 0)).toBe(350);
    expect(withTrade(attrs({ STR: 78, INT: 22 }), t)).toBeNull();
    expect(withTrade(attrs({ INT: 18, STR: 50 }), t)).toBeNull();
    expect(withoutTrade(a, t)).toEqual(attrs());
  });

  it("lets ages 50 and over take one personal skill to 25, and no more than one", () => {
    expect(ageSkillCap(55)).toBe(25);
    expect(ageSkillCap(25)).toBe(0);
    const personal = (o: Record<string, number>) => skillLines(attrs(), Object.fromEntries(Object.entries(o).map(([k, v]) => [k, { occupational: 0, personal: v }])));
    const msgs = (lines: ReturnType<typeof personal>, cap: number) => validateSkills(lines, cap).filter((f) => f.severity === "error").map((f) => f.message);
    expect(msgs(personal({ Search: 25 }), 25)).toEqual([]);
    expect(msgs(personal({ Search: 25 }), 0).length).toBe(1);
    expect(msgs(personal({ Search: 25, Persuasion: 21 }), 25)[0]).toContain("one skill only");
    expect(msgs(personal({ Search: 26 }), 25)[0]).toContain("exceeds the 25");
  });
});
