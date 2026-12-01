/**
 * The income line printed on page 4. The rules (F18A) give a ladder of net monthly pay bands and say which kind
 * of work usually fits each, but no per-occupation table, so this places an occupation in a band from its family
 * and a few well-known jobs. It is an estimate for the player and GM to edit, never a rule. Only the contemporary
 * (Blackbox Protocol) era has dollar income; Signal Lost and Dead Zone have none.
 */
export const INCOME_BANDS = {
  Entry: "$2,200 – $3,000",
  Skilled: "$3,000 – $4,500",
  Experienced: "$4,500 – $7,000",
  Senior: "$7,000 – $11,000",
  Top: "$11,000 and up",
} as const;
export type IncomeBand = keyof typeof INCOME_BANDS;

const FAMILY_BAND: Record<string, IncomeBand | null> = {
  "Academic & Researcher": "Skilled",
  Agriculturalist: "Entry",
  Civilian: "Entry",
  Criminal: null,
  "Emergency Responder": "Skilled",
  Engineer: "Experienced",
  Investigator: "Skilled",
  "Law Enforcement": "Skilled",
  Medical: "Experienced",
  Military: "Skilled",
  Outdoorsman: "Entry",
  Scientist: "Experienced",
  "Technology Specialist": "Skilled",
  Tradesperson: "Skilled",
};
const NAME_BAND: Record<string, IncomeBand> = {
  Professor: "Experienced", Attorney: "Senior", Accountant: "Experienced", "Business Owner": "Experienced", "Restaurant Manager": "Experienced",
  "Criminal Detective": "Experienced", "Intelligence Analyst": "Experienced", "Federal Agent": "Experienced", "Military Officer": "Experienced",
  Physician: "Senior", Surgeon: "Senior", Nurse: "Skilled", Paramedic: "Skilled", "Emergency Management Specialist": "Experienced",
  "Software Developer": "Experienced", "Cybersecurity Analyst": "Experienced", Teacher: "Skilled", Pharmacist: "Experienced", Psychologist: "Experienced",
};

export function incomeBand(occupation: string, family: string): IncomeBand | null {
  return NAME_BAND[occupation] ?? FAMILY_BAND[family] ?? null;
}

/** The pre-filled Income row for an occupation, or null when there is none to suggest. */
export function defaultIncomeRow(occupation: string, family: string, setting: string): string[] | null {
  if (setting !== "BP" || !occupation) return null;
  const band = incomeBand(occupation, family);
  return band ? [`${occupation}: take-home pay`, `${INCOME_BANDS[band]} (${band} band, F18A)`, "Monthly"] : null;
}
