/**
 * Free-text sheet data for the pages that the rules do not compute: the dossier fields and the tables
 * on pages 3 to 5. Nothing here has a rule behind it except where noted (language ratings 0 to 5 are
 * F07B; the seven identity prompts live in the character's own identityPrompts). Stored with the
 * character as two optional maps, so older files still open.
 */
export const DOSSIER_FIELDS: { key: string; label: string; group: string; long?: boolean }[] = [
  { key: "affiliation", label: "Affiliation / Org", group: "Identity" },
  { key: "nationality", label: "Nationality", group: "Identity" },
  { key: "residence", label: "Current residence", group: "Identity" },
  { key: "fullName", label: "Full name", group: "Identity" },
  { key: "aliases", label: "Aliases / Callsign", group: "Identity" },
  { key: "dob", label: "Date of birth", group: "Identity" },
  { key: "pob", label: "Place of birth", group: "Identity" },
  { key: "gender", label: "Gender", group: "Physical description" },
  { key: "height", label: "Height", group: "Physical description" },
  { key: "weight", label: "Weight", group: "Physical description" },
  { key: "build", label: "Build", group: "Physical description" },
  { key: "hair", label: "Hair", group: "Physical description" },
  { key: "eyes", label: "Eyes", group: "Physical description" },
  { key: "features", label: "Distinctive features", group: "Physical description" },
  { key: "marks", label: "Scars / marks / tattoos", group: "Physical description" },
  { key: "employer", label: "Employer / organization", group: "Affiliations and networks" },
  { key: "faction", label: "Faction / group", group: "Affiliations and networks" },
  { key: "government", label: "Government / agency", group: "Affiliations and networks" },
  { key: "military", label: "Military (past / present)", group: "Affiliations and networks" },
  { key: "otherAffiliation", label: "Other", group: "Affiliations and networks" },
  { key: "accessLevel", label: "Access level (none, basic, restricted, confidential, high)", group: "Authorized access" },
  { key: "accessSystems", label: "Systems / facilities", group: "Authorized access", long: true },
  { key: "credentials", label: "Credentials / clearances", group: "Authorized access", long: true },
  { key: "combatNotes", label: "Combat notes", group: "Notes", long: true },
  { key: "equipmentNotes", label: "Equipment notes, maintenance, repairs", group: "Notes", long: true },
  { key: "dossierNotes", label: "Dossier notes", group: "Notes", long: true },
  { key: "wounds", label: "Wounds / injuries (printed on page 1)", group: "Notes", long: true },
  { key: "netWorth", label: "Net worth estimate (printed on page 4)", group: "Notes" },
];

export const LANGUAGE_RATINGS = ["0", "1", "2", "3", "4", "5"];

export interface SheetTableSpec {
  title: string;
  columns: string[];
  /** Rows printed (blank rows fill the sheet to this many). */
  rows: number;
  /** Which page's group it belongs to, for the editor. */
  group: "Dossier" | "Equipment" | "Finances";
  /** A column that takes one of these values (a select), by column index. */
  options?: Record<number, string[]>;
}

export const SHEET_TABLES: Record<string, SheetTableSpec> = {
  languages: { title: "Languages", columns: ["Language", "Speaking", "Reading", "Writing", "History / evidence"], rows: 5, group: "Dossier", options: { 1: LANGUAGE_RATINGS, 2: LANGUAGE_RATINGS, 3: LANGUAGE_RATINGS } },
  relationships: { title: "Relationships", columns: ["Name", "Relationship / role", "Status", "Notes"], rows: 4, group: "Dossier" },
  contacts: { title: "Contacts", columns: ["Name / callsign", "Organization", "Role / specialty", "Contact method", "Notes"], rows: 4, group: "Dossier" },
  goalsShort: { title: "Short-term goals", columns: ["Goal"], rows: 4, group: "Dossier" },
  goalsLong: { title: "Long-term goals", columns: ["Goal"], rows: 4, group: "Dossier" },
  ammo: { title: "Ammunition and loads", columns: ["Caliber / type", "Qty", "Load (mag / clip)", "Total rounds", "Wt (lb / oz)", "Notes"], rows: 6, group: "Equipment" },
  missionGear: { title: "Specialized / mission gear", columns: ["Item / system", "Qty", "Wt (lb / oz)", "Condition", "Notes"], rows: 5, group: "Equipment" },
  transport: { title: "Vehicles and transport (equipment)", columns: ["Name / type", "Seats", "Cargo (lb)", "Condition", "Notes"], rows: 4, group: "Equipment" },
  income: { title: "Income", columns: ["Source", "Amount", "Frequency"], rows: 6, group: "Finances" },
  expenses: { title: "Expenses", columns: ["Category", "Amount", "Frequency"], rows: 7, group: "Finances" },
  debts: { title: "Debts and obligations", columns: ["Creditor / entity", "Amount", "Terms / payment", "Status"], rows: 5, group: "Finances" },
  accounts: { title: "Accounts and services", columns: ["Account / service", "ID / account #"], rows: 5, group: "Finances" },
  property: { title: "Property and assets", columns: ["Asset", "Est. value", "Status / notes"], rows: 5, group: "Finances" },
  vehicles: { title: "Vehicles and transport (finances)", columns: ["Vehicle", "Type", "Value", "Status / notes"], rows: 5, group: "Finances" },
  resources: { title: "Resources and stores", columns: ["Resource", "Quantity", "Unit", "Notes"], rows: 7, group: "Finances" },
  financeContacts: { title: "Contacts and financial relations", columns: ["Name / org", "Role / relationship", "Contact info", "Notes"], rows: 5, group: "Finances" },
};

export type SheetTables = Record<string, string[][]>;

const MAX_ROWS = 40;
const MAX_CELL = 300;

/** Keep only known tables, known columns, and short text. */
export function parseSheetTables(raw: unknown): SheetTables {
  const out: SheetTables = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [key, spec] of Object.entries(SHEET_TABLES)) {
    const rows = (raw as Record<string, unknown>)[key];
    if (!Array.isArray(rows)) continue;
    const clean = rows
      .filter((r): r is unknown[] => Array.isArray(r))
      .slice(0, MAX_ROWS)
      .map((r) => spec.columns.map((_, i) => (typeof r[i] === "string" ? (r[i] as string).slice(0, MAX_CELL) : "")))
      .filter((r) => r.some((cell) => cell.trim()));
    if (clean.length) out[key] = clean;
  }
  return out;
}

export function parseDossier(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const f of DOSSIER_FIELDS) {
    const v = (raw as Record<string, unknown>)[f.key];
    if (typeof v === "string" && v.trim()) out[f.key] = v.slice(0, 2000);
  }
  return out;
}
