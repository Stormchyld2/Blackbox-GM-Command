/**
 * Competency catalogue from notes/SKILL-NOTES.md: one entry per
 * "### ID — Name" heading (G-nnn, P-nnn, SL-G-nnn, SL-P-nnn, DZ-G-nnn,
 * DZ-P-nnn), with its governing skill, complexity, access and supporting
 * prerequisites exactly as written. Throws on anything unexpected.
 */
const ROMAN = { I: 1, II: 2, III: 3, IV: 4, V: 5 };
export const roman = (s) => ROMAN[s];

export function buildCompetencies(markdown, skillNames) {
  const blocks = markdown.split(/\r?\n(?=### (?:SL-|DZ-)?[GP]-\d+ — )/).slice(1);
  const seen = new Set();
  return blocks.map((block) => {
    const head = /^### ((?:SL-|DZ-)?([GP])-\d+) — (.+?)\s*$/.exec(block.split(/\r?\n/)[0]);
    if (!head) throw new Error(`Competency heading not understood: ${block.slice(0, 60)}`);
    const [, id, kind, name] = head;
    if (seen.has(id)) throw new Error(`${id}: duplicate`);
    seen.add(id);
    const gov = /Governing: ([A-Za-z ]+) \((STR|CON|DEX|INT|PER|WIL|PRE)\)\. Complexity ([1-7])\./.exec(block);
    if (!gov) throw new Error(`${id}: governing skill and complexity not found`);
    if (!skillNames.includes(gov[1])) throw new Error(`${id}: "${gov[1]}" is not one of the 30 skills`);
    const access = /Access: ([^.]*)\./.exec(block)?.[1];
    const prereq = /Supporting prerequisites: (.*?)\. Resources:/.exec(block)?.[1];
    if (access === undefined || prereq === undefined) throw new Error(`${id}: access or prerequisites not found`);
    const pub = id.startsWith("SL-") ? "SL" : id.startsWith("DZ-") ? "DZ" : "BP";
    return { id, name, tier: kind === "G" ? "general" : "occupational", pub, skill: gov[1], attribute: gov[2], complexity: Number(gov[3]), access, prerequisites: prereq };
  });
}

/** "G-122 General interviewing III; …" → [[id, level]]; checked against the catalogue. */
export function parseBaseline(owner, line, catalogue) {
  if (/^No automatic competency grants/.test(line)) return [];
  const byId = new Map(catalogue.map((c) => [c.id, c]));
  return line.split(";").map((raw) => {
    const m = /^((?:SL-|DZ-)?[GP]-\d+) (.+) (I|II|III|IV|V)$/.exec(raw.trim());
    if (!m) throw new Error(`${owner}: baseline item not understood: "${raw.trim()}"`);
    const c = byId.get(m[1]);
    if (!c) throw new Error(`${owner}: ${m[1]} is not in the competency catalogue`);
    if (c.name !== m[2]) throw new Error(`${owner}: ${m[1]} is "${c.name}" in the catalogue, not "${m[2]}"`);
    return [m[1], ROMAN[m[3]]];
  });
}
