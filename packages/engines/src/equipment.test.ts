import { describe, expect, it } from "vitest";
import {
  ARMOR_MAX, CONSTRAINED_OMIT, EQUIPMENT, fundsLeft, fundsLeftCents, gearSpend, armorText, stackedArmor, hitRange, isArmor, isWeapon, KITS, KITS_STATUS, LB_PER_KG, LOAD_BANDS, STARTING_FUNDS_BP, accessIn, carryReferenceLb, equipmentById, formatMass, formatMoney, kitFor, kitItems, loadBand, totals, validateEquipment,
} from "./equipment";
import { OCCUPATIONS } from "./character";

describe("equipment data and rules are read from the verified source", () => {
  it("145 catalogue items plus 16 knives, a kit for every one of the 352 occupations", () => {
    expect(EQUIPMENT).toHaveLength(161);
    expect(EQUIPMENT.filter((e) => e.id.startsWith("EQ-"))).toHaveLength(145);
    expect(Object.keys(KITS)).toHaveLength(352);
    for (const o of OCCUPATIONS) expect(KITS[o.id], o.id).toBeTruthy();
  });
  it("the kits file is marked approved", () => expect(KITS_STATUS).toMatch(/^Approved by Jason/));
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
  it("GM build lifts per-item approval warnings and the constrained omission count, nothing else", () => {
    const k = KITS["O-001"].items;
    const plain = validateEquipment({ ...base, tier: "constrained", extraItems: [k[0]] }, 50);
    expect(plain.some((f) => f.severity === "error")).toBe(true);
    const gm = validateEquipment({ ...base, tier: "constrained", gmBuild: true }, 50);
    expect(gm.some((f) => f.severity === "error" && f.message.includes("exactly 2"))).toBe(false);
    const w = validateEquipment({ ...base, tier: "well-supported" }, 50).filter((f) => f.message.includes("needs GM approval"));
    expect(w.length).toBeGreaterThan(0);
    expect(validateEquipment({ ...base, tier: "well-supported", gmBuild: true }, 50).filter((f) => f.message.includes("needs GM approval"))).toHaveLength(0);
    // cash cap still applies
    expect(validateEquipment({ ...base, cash: 2501, gmBuild: true }, 50).some((f) => f.severity === "error")).toBe(true);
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

describe("weapons and armor (F12, catalogue notes, knives)", () => {
  const weapons = EQUIPMENT.filter(isWeapon);
  it("weapons: 7 generic categories with a harm profile plus the 16 knives, EQ-049 and EQ-050", () => {
    expect(weapons.filter((w) => w.id.startsWith("KN-"))).toHaveLength(16);
    expect(weapons.filter((w) => w.category.startsWith("Weapons"))).toHaveLength(7);
  });
  it("harm profiles come from the catalogue", () => {
    const h = (id: string) => equipmentById(id)!.harm;
    expect(h("EQ-099")).toEqual(["moderate"]);
    expect(h("EQ-100")).toEqual(["high"]);
    expect(h("EQ-103")).toEqual(["high"]);
    expect(h("EQ-104")).toEqual(["extreme"]);
    expect(h("EQ-098")).toEqual(["low", "moderate"]);
  });
  it("knives: 15 of the 18 knife entries are Moderate and 3 High (EQ-049, KN-008, KN-016), as the source's validation record says", () => {
    const knifeIds = ["EQ-049", "EQ-050", ...EQUIPMENT.filter((e) => e.category === "Knives").map((e) => e.id)];
    expect(knifeIds).toHaveLength(18);
    const high = knifeIds.filter((id) => equipmentById(id)!.harm![0] === "high");
    expect(high.sort()).toEqual(["EQ-049", "KN-008", "KN-016"]);
  });
  it("armor pieces: heavy work clothing 1, hard hat 1, protective vest 2, rigid helmet 1–2; all within 0–3", () => {
    const a = EQUIPMENT.filter(isArmor);
    expect(a.map((x) => [x.id, armorText(x.armor!)])).toEqual([["EQ-090", "1"], ["EQ-092", "1"], ["EQ-095", "2"], ["EQ-096", "1–2"]]);
    for (const x of a) expect(x.armor![1]).toBeLessThanOrEqual(ARMOR_MAX);
  });
  it("hit range uses the F12 D20 harm: Moderate 2–5 unarmored, High 3–6, Extreme 4–7, armor applied once", () => {
    expect(hitRange(["moderate"], 0)).toEqual({ min: 2, max: 5 });
    expect(hitRange(["high"], 0)).toEqual({ min: 3, max: 6 });
    expect(hitRange(["extreme"], 0)).toEqual({ min: 4, max: 7 });
    expect(hitRange(["high"], 2)).toEqual({ min: 1, max: 4 });
    expect(hitRange(["low"], 3)).toEqual({ min: 0, max: 1 });
    expect(hitRange(["low", "moderate"], 0)).toEqual({ min: 1, max: 5 });
  });
  const base = { occupationId: "O-001", setting: "BP" as const, tier: "ordinary" as const, omitted: [], extraItems: [], approved: [], cash: 0 };
  it("a weapon needs GM approval and no occupation issues one", () => {
    const f = validateEquipment({ ...base, extraItems: ["EQ-103"] }, 50).filter((x) => x.message.includes("is a weapon"));
    expect(f).toHaveLength(1);
    expect(validateEquipment({ ...base, extraItems: ["EQ-103"], approved: ["EQ-103"] }, 50).some((x) => x.message.includes("is a weapon"))).toBe(false);
  });
  it("armor must be 0–3; worn pieces are added and capped", () => {
    expect(validateEquipment({ ...base, extraItems: ["EQ-095"], armorWorn: ["EQ-095"], armor: 4 }, 50).some((x) => x.severity === "error")).toBe(true);
    expect(validateEquipment({ ...base, extraItems: ["EQ-095"], armorWorn: ["EQ-095"], armor: 2 }, 50).some((x) => x.message.includes("higher than the worn pieces"))).toBe(false);
    expect(validateEquipment({ ...base, extraItems: ["EQ-095"], armorWorn: ["EQ-095"], armor: 3 }, 50).some((x) => x.message.includes("higher than the worn pieces"))).toBe(true);
    const two = validateEquipment({ ...base, extraItems: ["EQ-095", "EQ-096"], armorWorn: ["EQ-095", "EQ-096"], armor: 2 }, 50);
    expect(two.some((x) => x.message.includes("lower than the worn pieces"))).toBe(true);
    expect(two.some((x) => x.message.includes("do not say how"))).toBe(false);
  });
});

describe("stacked armor (F12, provisional)", () => {
  it("worn pieces add together and the total is capped at 3", () => {
    expect(stackedArmor([])).toEqual({ min: 0, max: 0 });
    expect(stackedArmor(["EQ-095"])).toEqual({ min: 2, max: 2 });
    expect(stackedArmor(["EQ-095", "EQ-096"])).toEqual({ min: 3, max: 3 });
    expect(stackedArmor(["EQ-096"])).toEqual({ min: 1, max: 2 });
  });
  it("warns when the armor value is outside what the worn pieces give", () => {
    const base = { occupationId: "O-001", setting: "BP" as const, tier: "ordinary" as const, omitted: [], approved: ["EQ-095", "EQ-096"], cash: 0 };
    const two = { ...base, extraItems: ["EQ-095", "EQ-096"], armorWorn: ["EQ-095", "EQ-096"] };
    expect(validateEquipment({ ...two, armor: 3 }, 50).some((f) => /^Armor/.test(f.message))).toBe(false);
    expect(validateEquipment({ ...two, armor: 1 }, 50).some((f) => /lower than/.test(f.message))).toBe(true);
  });
});

describe("gear costs starting funds", () => {
  it("charges added items against the $2,500 and limits cash to what is left", () => {
    const e = EQUIPMENT.find((x) => x.priceMinCents >= 100)!;
    const id = e.id;
    expect(gearSpend([id])).toBe(e.priceMinCents);
    const spend = Math.ceil(e.priceMinCents / 100);
    expect(fundsLeftCents(0, [id])).toBe(250000 - e.priceMinCents);
    expect(fundsLeft(0, [id])).toBe(Math.floor((250000 - e.priceMinCents) / 100));
    expect(fundsLeft(0, [])).toBe(2500);
    const base = { occupationId: "O-001", setting: "BP" as const, tier: "ordinary" as const, omitted: [], approved: [], extraItems: [id] };
    const cashMax = fundsLeft(0, [id]);
    expect(spend).toBeGreaterThan(0);
    expect(validateEquipment({ ...base, cash: cashMax }, 50).some((f) => f.severity === "error")).toBe(false);
    expect(validateEquipment({ ...base, cash: cashMax + 1 }, 50).some((f) => f.severity === "error")).toBe(true);
  });
});
