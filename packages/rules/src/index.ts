/**
 * Verified Blackbox Protocol reference data.
 *
 * Every table and note here is extracted from the canonical GM reference
 * documents in Stormchyld2/Blackbox-Protocol (see sources.mjs), never typed
 * in by hand. `reference.source.commit` is the rules commit it was read from.
 */
import data from "./generated/reference.json";

export interface ReferenceTable {
  columns: string[];
  align: ("left" | "right")[];
  rows: string[][];
}

export interface ReferenceList {
  ordered: boolean;
  items: string[];
}

export interface ReferenceSection {
  id: string;
  title: string;
  /** Canonical rule or foundation document, e.g. "R06" or "F12". */
  rule: string;
  /** The heading this section is taken from in the source document. */
  heading: string;
  /** Set when the section comes from another document than the panel's. */
  source?: string;
  tables: ReferenceTable[];
  /** Procedure steps or bullet points, word for word from the source. */
  lists: ReferenceList[];
  /** Block quotes (for example a handout's player-facing text), one array of lines each. */
  quotes?: string[][];
  /** Fenced template blocks, each with the label above it. */
  code?: { label: string; lines: string[] }[];
  notes: string[];
}

export interface ReferencePanel {
  id: string;
  title: string;
  source: { path: string; title: string };
  sections: ReferenceSection[];
}

export interface Reference {
  source: { repo: string; commit: string };
  panels: ReferencePanel[];
  /** GM-05 to GM-10: reference modals, which can also be pinned as columns. */
  modals: ReferencePanel[];
  /** Engine inputs (character creation, skills). Never shown as a panel. */
  data: ReferencePanel[];
  /** The 352 occupation entries (notes/OCCUPATION-PACKAGES.md). */
  occupations: OccupationEntry[];
  /** The 550 named competencies (notes/SKILL-NOTES.md). */
  competencies: CompetencyEntry[];
  /** The 145 catalogue items plus the 16 knives (notes/EQUIPMENT-CATALOGUE.md). */
  equipment: EquipmentEntry[];
  /** Status line of the proposed kits file. */
  kitsStatus: string;
  /** Proposed starting kit per occupation ID (notes/STARTING-INVENTORIES.json). */
  kits: Record<string, KitEntry>;
  /** Pregenerated characters (notes/PREGENERATED-CHARACTERS.md). */
  pregens: PregenEntry[];
  /** The 30 sample missions (notes/MISSION-BOARDS.md): ten per era. Dead Zone entries are "proposed", not approved. */
  missionBoards: MissionTemplate[];
}

export interface MissionTemplate {
  id: string;
  era: "core" | "signal-lost" | "dead-zone";
  status: "approved" | "proposed";
  where: string;
  client: string;
  job: string;
  stakes: string;
  approaches: string[];
  /** Pay in kind, as the source words it. No amounts are approved. */
  pay: string;
}

export interface PregenEntry {
  id: string;
  name: string;
  occupationId: string;
  occupation: string;
  family: string;
  concept: string;
  attributes: Record<"STR" | "CON" | "DEX" | "INT" | "PER" | "WIL" | "PRE", number>;
  /** Occupational and personal general allocations as [skill, points]. */
  occupational: [string, number][];
  personal: [string, number][];
  /** Final competency levels as [competency ID, level]; the occupation grants are free, the rest use the personal budget. */
  competencies: [string, number][];
  /** Ordinary-tier kit item IDs. */
  kit: string[];
  background: string;
  relationship: string;
  contact: string;
  access: string;
  finances: string;
  goal: string;
}

export interface EquipmentEntry {
  id: string;
  name: string;
  notes: string;
  /** C common, R restricted, Ra rare, U unavailable, per setting. */
  availability: Record<SettingId, string>;
  weightOz: number;
  priceMinCents: number;
  priceMaxCents: number;
  /** Catalogue section ("Protection", "Weapons (generic categories)", "Knives", ...). */
  category: string;
  /** Harm profile(s) when the item can be used as a weapon (low, moderate, high, extreme); two for the improvised weapon. */
  harm?: string[];
  /** Armor value range (0–3), a single value when both ends are equal. */
  armor?: [number, number];
}

export interface KitEntry {
  /** Ordinary kit (setting base, family package, lead-skill items). */
  items: string[];
  /** Added at the well-supported tier. */
  extras: string[];
  /** Shared-access candidates [item ID, reason]; not owned. */
  access: [string, string][];
  /** Items that need GM approval. */
  restricted: string[];
  /** Items unavailable in the occupation's setting (dropped; GM may substitute). */
  unavailable: string[];
  guidance: string;
  /** One of the six flexible status-only profiles. */
  flexible: boolean;
}

export interface CompetencyEntry {
  id: string;
  name: string;
  tier: "general" | "occupational";
  pub: SettingId;
  /** Governing general skill and its attribute. */
  skill: string;
  attribute: string;
  complexity: number;
  access: string;
  prerequisites: string;
}

export type SettingId = "BP" | "SL" | "DZ";

export interface OccupationEntry {
  id: string;
  name: string;
  setting: SettingId;
  family: string;
  /** Suggested primary general allocation as [skill, points]; empty for the custom entries. */
  primary: [string, number][];
  /** Qualified baseline competency grants as [competency ID, level I–V as 1–5]; each needs documented history. */
  grants: [string, number][];
}

export const reference = data as unknown as Reference;
export const PANEL_IDS = reference.panels.map((panel) => panel.id);

export const MODAL_IDS = reference.modals.map((m) => m.id);

export function modal(id: string): ReferencePanel | undefined {
  return reference.modals.find((m) => m.id === id);
}

/** A screen panel or a reference modal. */
export function anyPanel(id: string): ReferencePanel | undefined {
  return panel(id) ?? modal(id);
}

export function panel(id: string): ReferencePanel | undefined {
  return reference.panels.find((p) => p.id === id);
}

export function sourceUrl(path: string, commit = reference.source.commit): string {
  return `https://github.com/${reference.source.repo}/blob/${commit}/${path}`;
}

export function dataSet(id: string): ReferencePanel {
  const found = reference.data.find((d) => d.id === id);
  if (!found) throw new Error(`Rules data set missing: ${id}`);
  return found;
}
export * from "./optionalRules";
export * from "./complexityManifest";

import coreInventoryData from "./generated/core-inventory-catalogue.json";
import deadZoneInventoryData from "./generated/dead-zone-catalogue.json";
import { marketCompatibility } from "./market.mjs";

/** Derived offline data; never read the historical catalogues at runtime. */
export const coreInventory = coreInventoryData;
export const deadZoneInventory = deadZoneInventoryData;
export function inventoryCatalogueForEra(era:"core"|"signal-lost"|"dead-zone") {
  switch(era){
    case "core": case "signal-lost": return coreInventory;
    case "dead-zone": return deadZoneInventory;
    default: throw Error("Unknown inventory era");
  }
}

export interface MarketProduct {
  id: string; name: string; retailer: string; priceCents: number; weightOz: number;
  shippingClass: "parcel" | "heavy_parcel" | "freight" | "local_collection" | "controlled_collection";
  taxClass: "general" | "grocery" | "medical"; stock: number; condition: string; kind: "equipment" | "vehicle" | "animal";
  availability: string; archetype: string | null; department: string; gmApproval: boolean; freightQuote: boolean;
}
/** The Cindrix Marketplace catalogue, extracted from Blackbox-Protocol (see market.mjs). */
export const market = {commit:coreInventory.commit,...marketCompatibility(coreInventory)} as unknown as { commit: string; source: string; schema: number; count: number; retailers: string[]; products: MarketProduct[] };
export const marketProduct = (id: string): MarketProduct | undefined => market.products.find((p) => p.id === id);
