import { describe, expect, it } from "vitest";
import { blankCharacter } from "@blackbox/sheet-ui";
import { IDENTITY_PROMPTS } from "@blackbox/engines";
import { randomFill, forgetFill } from "../lib/randomInfo";

const seeded = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };

describe("random info fill-in", () => {
  it("fills blank descriptive fields and nothing else", () => {
    const c = blankCharacter({ name: "", startingAge: 34, cash: 100, extraItems: ["EQ-001"], competencies: { "G-001": 1 }, skills: { Athletics: { occupational: 5, personal: 5 } } });
    const { patch, filled } = randomFill(c, seeded(1));
    expect(patch.name).toBeTruthy();
    expect(patch.dossier?.hair).toBeTruthy();
    expect(patch.dossier?.dob).toMatch(/^1992-\d\d-\d\d$/);
    for (const p of IDENTITY_PROMPTS) expect(patch.identityPrompts?.[p.name]).toBeTruthy();
    expect(filled.length).toBeGreaterThan(15);
    for (const key of ["cash", "extraItems", "competencies", "skills", "attributes", "startingAge", "startingFunds"]) expect(patch).not.toHaveProperty(key);
    forgetFill(c.id);
  });

  it("never overwrites what the person typed", () => {
    const c = blankCharacter({ name: "Ada Lovelace", dossier: { hair: "Red", aliases: "Ghost" }, identityPrompts: { Manner: "Cheerful" } });
    const { patch } = randomFill(c, seeded(2));
    expect(patch.name).toBe("Ada Lovelace");
    expect(patch.dossier?.hair).toBe("Red");
    expect(patch.dossier?.aliases).toBe("Ghost");
    expect(patch.identityPrompts?.Manner).toBe("Cheerful");
    expect(patch.dossier?.eyes).toBeTruthy();
    forgetFill(c.id);
  });

  it("re-rolls only its own text, and leaves edits made after the fill", () => {
    let c = blankCharacter({ name: "" });
    const first = randomFill(c, seeded(3));
    c = { ...c, ...first.patch, dossier: { ...first.patch.dossier, hair: "Purple" } } as typeof c;
    const second = randomFill(c, seeded(99));
    expect(second.patch.dossier?.hair).toBe("Purple");
    expect(second.patch.name).not.toBe("");
    expect(second.filled).not.toContain("dossier.hair");
    expect(second.filled).toContain("name");
    forgetFill(c.id);
  });
});
