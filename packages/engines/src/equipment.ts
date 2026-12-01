/**
 * Starting equipment and resources (F07.8, DESIGN-NOTES 2.6, F17, the proposed
 * starting kits). Pure functions.
 *
 * Kits, the catalogue, the tier rules, the funds rule and the load rule are
 * read from the verified data in @blackbox/rules. This module throws on load if
 * the wording changes shape. Catalogue prices and masses are approved
 * representative estimates, provisional until playtest; the kits file is still
 * marked Proposed.
 */
import { dataSet, panel, reference, type EquipmentEntry, type KitEntry, type SettingId } from "@blackbox/rules";
import type { Finding } from "./character";
import { hpLoss, type HarmProfile } from "./combat";

const need = <T>(v: T | null | undefined, what: string): T => {
  if (v === null || v === undefined) throw new Error(`Equipment rules changed shape: ${what}`);
  return v;
};

export const EQUIPMENT: EquipmentEntry[] = reference.equipment;
export const KITS: Record<string, KitEntry> = reference.kits;
export const KITS_STATUS: string = reference.kitsStatus;
export const equipmentById = (id: string) => EQUIPMENT.find((e) => e.id === id);
export const kitFor = (occupationId: string): KitEntry | undefined => KITS[occupationId];

const data = dataSet("equipment");
const section = (id: string) => need(data.sections.find((s) => s.id === id), `${id} section`);
const rules = section("kit-rules").lists[0].items;
const tierRule = need(rules.find((i) => i.startsWith("The GM sets a campaign resource tier")), "tier rule");

export type Tier = "constrained" | "ordinary" | "well-supported";
export const TIERS: Tier[] = ["constrained", "ordinary", "well-supported"];
const WORDS: Record<string, number> = { one: 1, two: 2, three: 3 };
const omit = need(/Constrained = an incomplete kit: the player leaves out (\w+) items/.exec(tierRule), "constrained rule");
/** Constrained tier: the number of kit items left out. */
export const CONSTRAINED_OMIT = need(WORDS[omit[1]], `number word "${omit[1]}"`);
for (const phrase of ["Ordinary = the kit below", "Well-supported = the kit plus the occupation's well-supported extras"]) {
  if (!tierRule.includes(phrase)) throw new Error(`Equipment rules changed shape: tier rule "${phrase}" not found`);
}
export const NO_STARTING_CASH = need(rules.find((i) => i.startsWith("No starting cash comes from the occupation")), "no starting cash rule");
export const NO_WEAPONS = need(rules.find((i) => i.startsWith("No weapons are issued by occupation")), "no weapons rule");
export const NO_VEHICLE = need(rules.find((i) => i.startsWith("A vehicle is not a kit item")), "vehicle rule");

const funds = section("funds").notes.join(" ");
/** The starting funds total: the campaign's override when set (above 0), else the rules' default. */
export const fundsTotal = (override = 0) => (override > 0 ? override : STARTING_FUNDS_BP);

/** Contemporary (Blackbox Protocol) starting funds in dollars, split by the player between cash and bank. */
export const STARTING_FUNDS_BP = Number(need(/\$([\d,]+) total accessible funds/.exec(funds), "starting funds")[1].replace(/,/g, ""));

const load = section("load").notes.join(" ");
export const LB_PER_KG = Number(need(/STR×0\.5×(\d+\.\d+) lb/.exec(load), "kg to lb factor")[1]);
const bands = need(/ratio <=(\d+(?:\.\d+)?) normal, >(\d+(?:\.\d+)?) burdened, >(\d+(?:\.\d+)?) heavily burdened/.exec(load), "load bands");
export const LOAD_BANDS = { normal: Number(bands[1]), heavy: Number(bands[3]) } as const;

/** Cents spent on added items (the occupation kit is free); each costs the lowest price in its catalogue range. */
export const gearSpend = (extraItems: string[]) => extraItems.reduce((n, id) => n + (equipmentById(id)?.priceMinCents ?? 0), 0);
/** Cents of the starting funds still unspent after the added items. */
export const fundsLeftCents = (override = 0, extraItems: string[] = []) => Math.max(0, fundsTotal(override) * 100 - gearSpend(extraItems));
/** Whole dollars of the starting funds left (the most cash a character can hold). */
export const fundsLeft = (override = 0, extraItems: string[] = []) => Math.floor(fundsLeftCents(override, extraItems) / 100);

const OZ_PER_LB = 16;

/** Reference carrying load in pounds: STR × 0.5 kg converted once (F17). */
export const carryReferenceLb = (str: number) => str * 0.5 * LB_PER_KG;

export type LoadBand = "normal" | "burdened" | "heavily burdened" | "adjudicate";

/** F17 load check: ratio ≤ 1 normal, > 1 burdened, > 1.5 heavily burdened; zero reference with load needs adjudication. */
export function loadBand(totalOz: number, str: number): { ratio: number | null; band: LoadBand } {
  const ref = carryReferenceLb(str);
  const lb = totalOz / OZ_PER_LB;
  if (ref <= 0) return { ratio: null, band: lb > 0 ? "adjudicate" : "normal" };
  const ratio = lb / ref;
  return { ratio, band: ratio <= LOAD_BANDS.normal ? "normal" : ratio <= LOAD_BANDS.heavy ? "burdened" : "heavily burdened" };
}

export function formatMass(oz: number): string {
  const whole = Math.round(oz * 10) / 10;
  const lb = Math.floor(whole / OZ_PER_LB);
  const rest = Math.round((whole - lb * OZ_PER_LB) * 10) / 10;
  return lb ? (rest ? `${lb} lb ${rest} oz` : `${lb} lb`) : `${rest} oz`;
}

export const formatMoney = (cents: number) => `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: cents % 100 ? 2 : 0, maximumFractionDigits: 2 })}`;

export type Access = "common" | "restricted" | "rare" | "unavailable";
const ACCESS: Record<string, Access> = { C: "common", R: "restricted", Ra: "rare", U: "unavailable" };
/** Availability of an item in a setting: restricted needs a licence, credential, contact or seller (GM); rare may be shared or borrowed. */
export const accessIn = (item: EquipmentEntry, setting: SettingId): Access => ACCESS[item.availability[setting]];

/** A catalogue weapon (generic categories and knives), as opposed to a tool that can be improvised as one. */
export const isWeapon = (item: EquipmentEntry) => !!item.harm && (item.category.startsWith("Weapons") || item.category === "Knives");
export const isArmor = (item: EquipmentEntry) => !!item.armor && item.category === "Protection";

export const ARMOR_MIN = 0;
export const ARMOR_MAX = 3;

/** The rules' stacked-armor sentence must still say: pieces add, capped at the maximum, subtracted once. */
{
  const text = (panel("combat")?.sections.find((x) => x.id === "damage")?.notes ?? []).join(" ");
  if (!/worn armor pieces add together, capped at 3; subtract the total once per hit/.test(text) || ARMOR_MAX !== 3) {
    throw new Error("Equipment rules changed shape: stacked armor (sum, cap 3, once per hit) is no longer stated as expected");
  }
}

/** Armor of the worn pieces: ratings add together, capped at ARMOR_MAX. Pieces give a range, so this is a range. */
export function stackedArmor(ids: string[]): { min: number; max: number } {
  let min = 0;
  let max = 0;
  for (const id of ids) {
    const a = equipmentById(id)?.armor;
    if (a) { min += a[0]; max += a[1]; }
  }
  return { min: Math.min(ARMOR_MAX, min), max: Math.min(ARMOR_MAX, max) };
}

/**
 * HP loss range of one standard-success hit (F12: one D20, profile, armor once):
 * the lowest roll with the weakest profile to the highest roll with the strongest.
 */
export function hitRange(profiles: string[], armor: number): { min: number; max: number } {
  const loss = (d20: number, p: string) => hpLoss({ d20, profile: p as HarmProfile, outcome: "standard", armor });
  return { min: Math.min(...profiles.map((p) => loss(1, p))), max: Math.max(...profiles.map((p) => loss(20, p))) };
}

/** Armor range of a piece as text: "1" or "1–2". */
export const armorText = (a: [number, number]) => (a[0] === a[1] ? String(a[0]) : `${a[0]}–${a[1]}`);

export interface KitChoice {
  tier: Tier;
  /** Items left out at the constrained tier. */
  omitted: string[];
}

/** Items the character starts with: the ordinary kit, minus omitted (constrained), plus extras (well-supported). */
export function kitItems(occupationId: string, choice: KitChoice): string[] {
  const kit = kitFor(occupationId);
  if (!kit) return [];
  const base = choice.tier === "constrained" ? kit.items.filter((id) => !choice.omitted.includes(id)) : kit.items;
  return choice.tier === "well-supported" ? [...base, ...kit.extras.filter((id) => !base.includes(id))] : base;
}

export interface Totals {
  weightOz: number;
  minCents: number;
  maxCents: number;
}
export function totals(ids: string[]): Totals {
  const items = ids.map((id) => equipmentById(id)).filter((x): x is EquipmentEntry => !!x);
  return {
    weightOz: items.reduce((n, e) => n + e.weightOz, 0),
    minCents: items.reduce((n, e) => n + e.priceMinCents, 0),
    maxCents: items.reduce((n, e) => n + e.priceMaxCents, 0),
  };
}

export interface EquipmentState {
  occupationId: string;
  setting: SettingId;
  tier: Tier;
  omitted: string[];
  /** Other catalogue items the player added. */
  extraItems: string[];
  /** Items the GM has approved (restricted or rare gear, anything beyond the kit). */
  approved: string[];
  /** GM build: the GM allows this character restricted or rare gear and weapons, and lifts the tier's omissions. No rules numbers change. */
  gmBuild?: boolean;
  /** Cash in dollars; bank deposits are the rest of the starting funds. */
  cash: number;
  /** The GM's override of the starting funds total (0 or missing: the rules' default). */
  funds?: number;
  /** Armor pieces worn, and the single armor value (0–3) the GM applies once per hit (F12). */
  armorWorn?: string[];
  armor?: number;
}

/** F07.8: legal tier, omissions, GM approvals, funds and load. */
export function validateEquipment(s: EquipmentState, str: number): Finding[] {
  const out: Finding[] = [];
  const kit = kitFor(s.occupationId);
  if (kit && s.tier === "constrained" && !s.gmBuild) {
    const valid = s.omitted.filter((id) => kit.items.includes(id));
    if (valid.length !== CONSTRAINED_OMIT) out.push({ severity: "error", message: `Constrained tier: leave out exactly ${CONSTRAINED_OMIT} kit items (${valid.length} chosen).` });
  }
  const owned = [...kitItems(s.occupationId, { tier: s.tier, omitted: s.omitted }), ...s.extraItems];
  for (const id of new Set(owned)) {
    const item = equipmentById(id);
    if (!item) {
      out.push({ severity: "error", message: `${id} is not in the equipment catalogue.` });
      continue;
    }
    const a = accessIn(item, s.setting);
    if (isWeapon(item) && !s.approved.includes(id) && !s.gmBuild) {
      out.push({ severity: "warning", message: `${item.name} is a weapon and needs GM approval: no weapons are issued by occupation, only where the occupation's authority gives access.` });
    } else if (a === "unavailable") {
      out.push({ severity: "warning", message: `${item.name} is unavailable in ${s.setting}: no equivalent; the GM may allow a substitution.` });
    }
    else if ((a === "restricted" || a === "rare") && !s.approved.includes(id) && !s.gmBuild) {
      out.push({ severity: "warning", message: `${item.name} is ${a} in ${s.setting}: needs GM approval${a === "rare" ? " (may be shared or borrowed)" : ""}.` });
    }
  }
  for (const id of s.extraItems) if (kit && kit.items.includes(id)) out.push({ severity: "warning", message: `${equipmentById(id)?.name ?? id} is already in the kit; no duplicate.` });
  if (s.setting === "BP") {
    const left = fundsLeft(s.funds, s.extraItems);
    if (!s.gmBuild && gearSpend(s.extraItems) > fundsTotal(s.funds) * 100) out.push({ severity: "error", message: `Added gear costs ${formatMoney(gearSpend(s.extraItems))}, more than the $${fundsTotal(s.funds).toLocaleString("en-US")} starting funds.` });
    if (s.cash < 0 || s.cash > left) out.push({ severity: "error", message: `Cash must be between $0 and $${left.toLocaleString("en-US")} (the starting funds left after added gear); the rest is bank deposits.` });
  }
  if (s.armor !== undefined) {
    if (!Number.isInteger(s.armor) || s.armor < ARMOR_MIN || s.armor > ARMOR_MAX) out.push({ severity: "error", message: `Armor must be a whole number from ${ARMOR_MIN} to ${ARMOR_MAX}; it applies once per hit.` });
    const worn = (s.armorWorn ?? []).filter((id) => owned.includes(id));
    const stack = stackedArmor(worn);
    if (s.armor > stack.max) out.push({ severity: "warning", message: `Armor ${s.armor} is higher than the worn pieces give together (${stack.max}, added and capped at ${ARMOR_MAX}); the GM decides.` });
    if (s.armor < stack.min) out.push({ severity: "warning", message: `Armor ${s.armor} is lower than the worn pieces give together (${stack.min}, added and capped at ${ARMOR_MAX}).` });
  }
  const { weightOz } = totals(owned);
  const { band, ratio } = loadBand(weightOz, str);
  if (band !== "normal") out.push({ severity: "warning", message: `Carried mass ${formatMass(weightOz)} is ${band}${ratio ? ` (${ratio.toFixed(2)} of the reference ${carryReferenceLb(str).toFixed(1)} lb)` : ""}; the GM checks feasibility (F17).` });
  return out;
}
