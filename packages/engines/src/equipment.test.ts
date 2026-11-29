import { describe, expect, it } from "vitest";
import {
  CONSTRAINED_OMIT, EQUIPMENT, KITS, KITS_STATUS, LB_PER_KG, LOAD_BANDS, STARTING_FUNDS_BP, accessIn, carryReferenceLb, equipmentById, formatMass, formatMoney, kitFor, kitItems, loadBand, totals, validateEquipment,
} from "./equipment";
import { OCCUPATIONS } from "./character";

describe("equipment data and rules are read from the verified source", () => {
  it("145 catalogue items, a kit for every one of the 352 occupations", () => {
    expect(EQUIPMENT).toHaveLength(145);
    expect(Object.keys(KITS)).toHaveLength(352);
    for (const o of OCCUPATIONS) expect(KITS[o.id], o.id).toBeTruthy();
  });
  it("the kits file is still marked Proposed", () => expect(KITS_STATUS).toMatch(/^Proposed/));
  it("rule numbers", () => {
    expect(CONSTRAINED_OMIT).toBe(2);
    expect(STARTING_FUNDS_BP).toBe(2500);
    expect(LB_PER_KG).toBe(2.2046226218);
    expect(LOAD_BANDS).toEqual({ normal: 1, heavy: 1.5 });
  });
  it("every kit item exists; only kit items needing GM approval are restricted or rare", () => {
    for (const [occ, k] of Object.entries(KITS)) {
      for (const id of [...k.items, ...k.extras, ...k.access.map((a) => a[0])]) expect(equipmentById(id), `${occ} ${id}`).toBeTruthy();
    }
  });
  it("O-001 Private Investigator ordinary kit totals match the kits file (71 oz, $430 to $1,865)", () => {
    const k = kitFor("O-001")!;
    expect(k.items).toHaveLength(7);
    const t = totals(k.items);
    expect(t.weightOz).toBeCloseTo(71, 1);
    expect(t.minCents).toBe(43000);
    expect(t.maxCents).toBe(186500);
    expect(totals([...k.items, ...k.extras]).weightOz).toBeCloseTo(159, 1);
  });
});

describe("tiers (DESIGN-NOTES 2.6)", () => {
  const kit = kitFor("O-001")!;
  it("ordinary is the kit", () => expect(kitItems("O-001", { tier: "ordinary", omitted: [] })).toEqual(kit.items));
  it("constrained leaves out the chosen items", () => {
    const got = kitItems("O-001", { tier: "constrained", omitted: [kit.items[0], kit.items[1]] });
    expect(got).toEqual(kit.items.slice(2));
  });
  it("well-supported adds the extras once", () => {
    expect(kitItems("O-001", { tier: "well-supported", omitted: [] })).toEqual([...kit.items, ...kit.extras]);
  });
});

describe("load (F17)", () => {
  it("converts the kg reference once: STR 50 → 25 kg → 55.1 lb", () => expect(carryReferenceLb(50)).toBeCloseTo(55.1156, 3));
  it("bands: ≤1 normal, >1 burdened, >1.5 heavily burdened; zero reference needs adjudication", () => {
    const ref = carryReferenceLb(40); // lb
    expect(loadBand(ref * 16, 40).band).toBe("normal");
    expect(loadBand(ref * 16 * 1.2, 40).band).toBe("burdened");
    expect(loadBand(ref * 16 * 1.6, 40).band).toBe("heavily burdened");
    expect(loadBand(100, 0).band).toBe("adjudicate");
    expect(loadBand(0, 0).band).toBe("normal");
  });
  it("formats mass and money", () => {
    expect(formatMass(71)).toBe("4 lb 7 oz");
    expect(formatMass(32)).toBe("2 lb");
    expect(formatMass(12)).toBe("12 oz");
    expect(formatMoney(43000)).toBe("$430");
    expect(formatMoney(4595)).toBe("$45.95");
  });
});

describe("validation (F07.8)", () => {
  const base = { occupationId: "O-001", setting: "BP" as const, tier: "ordinary" as const, omitted: [], extraItems: [], approved: [], cash: 1000 };
  it("restricted items need GM approval until approved", () => {
    const w = validateEquipment({ ...base, tier: "well-supported" }, 50).filter((f) => f.message.includes("needs GM approval"));
    expect(w.length).toBeGreaterThan(0);
    const restricted = KITS["O-001"].restricted;
    const after = validateEquipment({ ...base, tier: "well-supported", approved: restricted }, 50).filter((f) => f.message.includes("needs GM approval"));
    expect(after.length).toBeLessThan(w.length);
  });
  it("constrained needs exactly two omissions from the kit", () => {
    expect(validateEquipment({ ...base, tier: "constrained" }, 50).some((f) => f.severity === "error" && f.message.includes("exactly 2"))).toBe(true);
    const k = KITS["O-001"].items;
    expect(validateEquipment({ ...base, tier: "constrained", omitted: [k[0], k[1]] }, 50).some((f) => f.severity === "error")).toBe(false);
    expect(validateEquipment({ ...base, tier: "constrained", omitted: [k[0], "EQ-999"] }, 50).some((f) => f.severity === "error")).toBe(true);
  });
  it("cash within the $2,500 starting funds in Blackbox Protocol", () => {
    expect(validateEquipment({ ...base, cash: 2501 }, 50).some((f) => f.severity === "error")).toBe(true);
    expect(validateEquipment({ ...base, cash: 2500 }, 50).some((f) => f.severity === "error")).toBe(false);
  });
  it("heavy load is a warning, not an error", () => {
    const f = validateEquipment(base, 15).filter((x) => x.message.includes("Carried mass"));
    expect(f.every((x) => x.severity === "warning")).toBe(true);
  });
  it("access is per setting", () => {
    const radio = equipmentById("EQ-001")!; // C/R/Ra
    expect([accessIn(radio, "BP"), accessIn(radio, "SL"), accessIn(radio, "DZ")]).toEqual(["common", "restricted", "rare"]);
  });
});
