import { IDENTITY_PROMPTS } from "@blackbox/engines";
import type { Character } from "@blackbox/sheet-ui";

/**
 * Random info fill-in: invents the descriptive details of a character (names, birth, look, a few identity
 * prompts). It never touches points, skills, gear, money or anything the person has already typed.
 * Re-rolling replaces only what an earlier fill wrote and the person has not changed since.
 */
export type Rng = () => number;

const pick = <T,>(r: Rng, list: readonly T[]): T => list[Math.min(list.length - 1, Math.floor(r() * list.length))];
const between = (r: Rng, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));

interface Region { nationality: string; cities: string[]; female: string[]; male: string[]; neutral: string[]; last: string[] }
const REGIONS: Region[] = [
  { nationality: "American", cities: ["Columbus, Ohio", "Tucson, Arizona", "Baltimore, Maryland", "Spokane, Washington", "Austin, Texas"], female: ["Dana", "Elena", "Marissa", "Joanna", "Priya"], male: ["Marcus", "Daniel", "Owen", "Samuel", "Rafael"], neutral: ["Jordan", "Casey", "Riley", "Morgan", "Avery"], last: ["Reyes", "Hartley", "Okafor", "Brennan", "Castillo", "Whitaker"] },
  { nationality: "British", cities: ["Leeds", "Bristol", "Glasgow", "Cardiff", "Norwich"], female: ["Hannah", "Imogen", "Rhian", "Eleanor", "Fiona"], male: ["Callum", "Edmund", "Gareth", "Oliver", "Tobias"], neutral: ["Robin", "Alex", "Sam", "Jamie", "Kit"], last: ["Ashworth", "Pryce", "Donnelly", "Hargreaves", "Mallory", "Thorne"] },
  { nationality: "Canadian", cities: ["Winnipeg", "Halifax", "Calgary", "Thunder Bay", "Regina"], female: ["Mireille", "Tessa", "Annika", "Jocelyn", "Naomi"], male: ["Luc", "Declan", "Andre", "Graham", "Isaac"], neutral: ["Quinn", "Remy", "Sasha", "Blair", "Cameron"], last: ["Tremblay", "MacLeod", "Singh", "Lavoie", "Fraser", "Kowalski"] },
  { nationality: "Mexican", cities: ["Monterrey", "Guadalajara", "Puebla", "Oaxaca", "Tijuana"], female: ["Lucia", "Ximena", "Paloma", "Itzel", "Marisol"], male: ["Mateo", "Emiliano", "Javier", "Rodrigo", "Alonso"], neutral: ["Ariel", "Guadalupe", "Noe", "Cruz", "Reyes"], last: ["Navarro", "Salazar", "Ibarra", "Valdez", "Montoya", "Aguirre"] },
  { nationality: "Nigerian", cities: ["Lagos", "Abuja", "Enugu", "Ibadan", "Port Harcourt"], female: ["Adaeze", "Folake", "Ngozi", "Temi", "Zainab"], male: ["Chidi", "Tunde", "Emeka", "Kunle", "Segun"], neutral: ["Ade", "Kemi", "Tobi", "Dayo", "Ife"], last: ["Okafor", "Adeyemi", "Balogun", "Eze", "Nwosu", "Bello"] },
  { nationality: "Indian", cities: ["Pune", "Chennai", "Hyderabad", "Kolkata", "Jaipur"], female: ["Anika", "Meera", "Divya", "Sana", "Kavya"], male: ["Arjun", "Rohan", "Vikram", "Imran", "Karan"], neutral: ["Kiran", "Jyoti", "Sam", "Devi", "Ashu"], last: ["Rao", "Mehta", "Banerjee", "Qureshi", "Nair", "Chopra"] },
];
const CALLSIGNS = ["Ghost", "Magpie", "Ledger", "Static", "Compass", "Wren", "Anvil", "Sparrow", "Quill", "Harbor", "Tin", "Marlowe"];
const GENDERS = ["Female", "Male", "Non-binary"] as const;
const BUILDS = ["Lean", "Athletic", "Average", "Stocky", "Heavy-set", "Wiry"] as const;
const HAIR = ["Black, short", "Dark brown, cropped", "Brown, shoulder length", "Auburn, tied back", "Grey, close cut", "Blond, windswept", "Black, braided", "Shaved"];
const EYES = ["Brown", "Dark brown", "Hazel", "Green", "Grey", "Blue", "Amber"];
const FEATURES = ["Walks with a slight limp when tired", "Always wears the same watch", "A quiet, level stare", "Calloused hands", "A crooked smile", "Reading glasses on a cord", "Speaks softly and slowly", "Never sits with their back to a door"];
const MARKS = ["None", "Small scar over the left eyebrow", "Faint burn scar on one forearm", "Tattoo of a compass on the wrist", "Old break in the nose", "Scar along the jaw", "Birthmark behind the ear"];

const PROMPTS: Record<string, string[]> = {
  Manner: ["Calm and watchful; notices exits first. Goes very still when nervous.", "Easy, talkative, and quick to laugh. Taps a pen when bored.", "Formal and precise. Gets quieter, not louder, when certain.", "Restless; always has something in their hands. Cracks jokes when nervous."],
  Principles: ["Keeps promises even when it costs them. Will not lie to someone who trusts them.", "Never leaves anyone behind. Refuses to hurt people who cannot fight back.", "Believes rules exist for a reason. Others find that odd.", "Pays debts in full. Will not take credit for other people's work."],
  Bonds: ["Answerable to an old mentor who vouched for them.", "Sends money home every month; would walk into trouble for a younger sibling.", "Owes a favour to someone they would rather not meet again.", "Loyal to the crew first; would walk away from anyone who sells it out."],
  History: ["Proud of finishing training at the top of the class. Would change a quarrel left unsettled. Shaped by a stubborn teacher. Will not go back to the old neighbourhood.", "Proud of a rescue nobody remembers. Would take back one bad decision. Shaped by a grandparent. Will not go back to a certain hospital.", "Proud of paying their own way. Would change a missed goodbye. Shaped by a former boss. Will not go back to the city they grew up in."],
  Complication: ["An old rivalry from a previous job that could resurface.", "A debt to a lender who keeps asking for favours.", "A secret about a past mistake that someone else knows.", "A habit of taking on too much that keeps catching up with them."],
  Wants: ["Next year: steady work and a quiet home. Ten years: a place of their own. Afraid to want someone to rely on.", "Next year: clear a debt. Ten years: train others. Afraid to want a normal life.", "Next year: a promotion that sticks. Ten years: leave the field. Afraid to want to be remembered."],
  "Relationship to the group": ["Works with them for the pay and the people; would leave if told to cut corners.", "Believes in what the group does; would leave if the group lost sight of it.", "Owes them for a past rescue; would stay until the debt feels paid."],
};
const FALLBACK = ["Keeps it to themselves for now.", "Will say more once they trust you.", "Not sure yet; it depends on how things go."];

/** A birth date that makes the character the given age on 1 January 2026 (the core era), or empty without an age. */
function birthDate(r: Rng, age: number): string {
  if (!age) return "";
  const year = 2026 - age;
  const month = between(r, 1, 12);
  const day = between(r, 1, 28);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

interface Field { key: string; current: string; make: () => string }

/** Keys written by earlier fills, per character, so a re-roll can tell its own text from the person's. */
const lastFill = new Map<string, Record<string, string>>();
export const forgetFill = (id: string) => lastFill.delete(id);

export interface FillResult { patch: Partial<Character>; filled: string[] }

/**
 * Work out what to fill. A field is filled when it is blank, or when it still holds exactly what the last
 * fill wrote (so re-rolling changes only the invented parts). Returns the patch to apply and the field labels filled.
 */
export function randomFill(c: Character, r: Rng = Math.random): FillResult {
  const region = pick(r, REGIONS);
  const gender = c.dossier.gender || pick(r, GENDERS);
  const firstList = /^f/i.test(gender) ? region.female : /^m/i.test(gender) ? region.male : region.neutral;
  const first = pick(r, firstList);
  const last = pick(r, region.last);
  const heightIn = between(r, 62, 76);
  const build = pick(r, BUILDS);
  const weightLb = Math.round(heightIn * 2.3 + (build === "Lean" || build === "Wiry" ? 0 : build === "Athletic" || build === "Average" ? 15 : 35) + between(r, -8, 8));
  const placeholderName = !c.name.trim() || /^Character \d+$/.test(c.name.trim());

  const prev = lastFill.get(c.id) ?? {};
  const fields: Field[] = [
    { key: "name", current: placeholderName ? "" : c.name, make: () => `${first} ${last}` },
    { key: "dossier.fullName", current: c.dossier.fullName ?? "", make: () => `${first} ${pick(r, ["A.", "J.", "M.", "R.", "L."])} ${last}` },
    { key: "dossier.aliases", current: c.dossier.aliases ?? "", make: () => pick(r, CALLSIGNS) },
    { key: "dossier.nationality", current: c.dossier.nationality ?? "", make: () => region.nationality },
    { key: "dossier.pob", current: c.dossier.pob ?? "", make: () => pick(r, region.cities) },
    { key: "dossier.residence", current: c.dossier.residence ?? "", make: () => pick(r, pick(r, REGIONS).cities) },
    { key: "dossier.dob", current: c.dossier.dob ?? "", make: () => birthDate(r, c.startingAge) },
    { key: "dossier.gender", current: c.dossier.gender ?? "", make: () => gender },
    { key: "dossier.height", current: c.dossier.height ?? "", make: () => `${Math.floor(heightIn / 12)} ft ${heightIn % 12} in` },
    { key: "dossier.weight", current: c.dossier.weight ?? "", make: () => `${weightLb} lb` },
    { key: "dossier.build", current: c.dossier.build ?? "", make: () => build },
    { key: "dossier.hair", current: c.dossier.hair ?? "", make: () => pick(r, HAIR) },
    { key: "dossier.eyes", current: c.dossier.eyes ?? "", make: () => pick(r, EYES) },
    { key: "dossier.features", current: c.dossier.features ?? "", make: () => pick(r, FEATURES) },
    { key: "dossier.marks", current: c.dossier.marks ?? "", make: () => pick(r, MARKS) },
    ...IDENTITY_PROMPTS.map((p): Field => ({ key: `prompt.${p.name}`, current: c.identityPrompts[p.name] ?? "", make: () => pick(r, PROMPTS[p.name] ?? FALLBACK) })),
  ];

  const written: Record<string, string> = {};
  const dossier = { ...c.dossier };
  const identityPrompts = { ...c.identityPrompts };
  let name = c.name;
  const filled: string[] = [];
  for (const f of fields) {
    const mine = prev[f.key] !== undefined && prev[f.key] === f.current;
    if (f.current.trim() && !mine) continue; // typed by the person: leave alone
    const value = f.make();
    if (!value) continue;
    written[f.key] = value;
    filled.push(f.key);
    if (f.key === "name") name = value;
    else if (f.key.startsWith("dossier.")) dossier[f.key.slice(8)] = value;
    else identityPrompts[f.key.slice(7)] = value;
  }
  lastFill.set(c.id, { ...prev, ...written });
  return { patch: { name, dossier, identityPrompts }, filled };
}
