/**
 * Blank printable GM forms (v1 requirement). Field labels are copied from the
 * blank forms in the GM aids of Blackbox-Protocol (docs/gm-support); the rules
 * own the fields, so a form here only lays them out for paper. The encounter
 * record's columns are read from the verified reference data, so they cannot
 * drift. No rule values live here, only labels.
 */
import { reference } from "@blackbox/rules";

export type FormKind =
  | { type: "fields"; fields: string[] } // label / blank-line rows
  | { type: "table"; columns: string[]; rows: number; checkColumns?: string[] }
  | { type: "inline"; groups: string[][] }; // labels run together, written as lines

export interface BlankForm {
  id: string;
  title: string;
  aid: string;
  source: string;
  landscape: boolean;
  kind: FormKind;
  note?: string;
}

function encounterColumns(): string[] {
  const section = JSON.stringify(reference).includes("Encounter record")
    ? findColumns()
    : [];
  return section;
}
function findColumns(): string[] {
  let found: string[] = [];
  const walk = (o: unknown) => {
    if (found.length || !o || typeof o !== "object") return;
    const rec = o as Record<string, unknown>;
    if (rec.heading === "Encounter record (one line per participant)" && Array.isArray(rec.tables)) {
      found = ((rec.tables[0] as { columns: string[] }).columns ?? []).slice();
      return;
    }
    for (const v of Object.values(rec)) walk(v);
  };
  walk(reference);
  return found;
}

export const FORMS: BlankForm[] = [
  {
    id: "encounter-record",
    title: "Encounter record",
    aid: "GM-02",
    source: "GM-02-COMBAT-AND-ENCOUNTER-REFERENCE.md",
    landscape: true,
    kind: { type: "table", columns: encounterColumns(), rows: 12, checkColumns: ["Main used?", "Move used?", "Reaction used?"] },
    note: "One line per participant.",
  },
  {
    id: "stress-record",
    title: "Fast GM stress record",
    aid: "GM-04 section 6",
    source: "GM-04-STRESS-AND-PSYCHOLOGICAL-PRESSURE-REFERENCE.md",
    landscape: false,
    kind: {
      type: "inline",
      groups: [
        ["Character", "P", "Stress ___/100", "Strained at", "Pressured at", "Overwhelmed at"],
        ["Event / intensity", "WIL result", "Stress gained", "Current band", "Does pressure affect this task? □ Yes □ No"],
        ["Major event only: Trigger", "One effect", "Player response", "Support", "Review date"],
      ],
    },
    note: "Pacing check: meaningful distinct event? If no, skip the WIL roll.",
  },
  {
    id: "npc-card",
    title: "NPC card",
    aid: "GM-05",
    source: "GM-05-NPC-QUICK-BUILD-AND-ARCHETYPE-REFERENCE.md",
    landscape: false,
    kind: {
      type: "fields",
      fields: [
        "Name / ID / archetype / tier",
        "Era / role / location",
        "Motive / boundary / leverage",
        "Disposition / likely reaction",
        "Lead and support skill targets",
        "HP / Stamina / Resilience / Initiative",
        "Equipment / armor / harm profile",
        "Awareness / range / condition",
        "Negotiation, exit or surrender option",
        "Consequence / follow-up",
      ],
    },
  },
  {
    id: "clue-routing",
    title: "Clue routing table",
    aid: "GM-06",
    source: "GM-06-INVESTIGATION-AND-EVIDENCE-REFERENCE.md",
    landscape: true,
    kind: { type: "table", columns: ["Essential conclusion", "Route A", "Route B", "Route C (optional)", "Shared bottleneck?"], rows: 10, checkColumns: ["Shared bottleneck?"] },
  },
  {
    id: "evidence-card",
    title: "Evidence card",
    aid: "GM-06",
    source: "GM-06-INVESTIGATION-AND-EVIDENCE-REFERENCE.md",
    landscape: false,
    kind: {
      type: "fields",
      fields: [
        "Evidence ID / short description",
        "Source / provenance",
        "Observed time / discovered time",
        "Observation / inference / rumor / verified",
        "Reliability and reason",
        "Links to other evidence",
        "Access and visibility (player/GM)",
        "Custody or handling history (if used)",
        "Outstanding verification",
      ],
    },
  },
  {
    id: "social-card",
    title: "NPC social card",
    aid: "GM-07",
    source: "GM-07-SOCIAL-INTERACTION-REFERENCE.md",
    landscape: false,
    kind: {
      type: "fields",
      fields: ["Name / ID", "Goal", "Boundary", "Leverage", "Attitude", "Standing (−10 to +10) toward", "Trust", "Contextual reputation", "Actual authority", "Offer / request", "Outcome / consequence", "Next follow-up"],
    },
  },
  {
    id: "route-worksheet",
    title: "Route worksheet",
    aid: "GM-08",
    source: "GM-08-TRAVEL-AND-EXERTION-REFERENCE.md",
    landscape: true,
    kind: { type: "table", columns: ["Leg", "Distance / terrain", "Travel mode", "Access / weather", "Time estimate (GM)", "Fuel / supplies", "Hazard or change"], rows: 8 },
  },
  {
    id: "resource-ledger",
    title: "Daily GM resource ledger",
    aid: "GM-09",
    source: "GM-09-SURVIVAL-AND-RESOURCES-REFERENCE.md",
    landscape: true,
    kind: { type: "table", columns: ["Day", "People", "Food demand / supplied", "Water demand / supplied", "Shelter / exposure", "Resource change / note"], rows: 14 },
    note: "Count inventory once: ownership in F17, consumption in F20, production and repair in F21 to F22.",
  },
  {
    id: "market-card",
    title: "Local market card",
    aid: "GM-10",
    source: "GM-10-ECONOMY-SCARCITY-AND-MONTHLY-FINANCES.md",
    landscape: false,
    kind: { type: "fields", fields: ["Market", "Era / date", "Accepted tender", "Item", "Stock", "Scarcity", "Quote", "Access", "Counterparty", "Trade result"] },
  },
];
