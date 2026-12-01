/**
 * Pregenerated characters from notes/PREGENERATED-CHARACTERS.md: one entry per
 * "## Name — Occupation (Family, O-nnn)" section. Everything on the sheet is read
 * from the rules file (attributes, allocations, competency levels, kit, background
 * fields); nothing is typed in here. Throws on anything unexpected, so a changed
 * source cannot slip through. Funds, contact availability and access stay GM-set.
 */
const ATTRS = ["STR", "CON", "DEX", "INT", "PER", "WIL", "PRE"];

const field = (id, sec, label) => {
  const m = new RegExp(`^\\*\\*${label}:\\*\\* (.*)$`, "m").exec(sec);
  if (!m) throw new Error(`${id}: no "${label}" field`);
  return m[1].trim();
};

export function buildPregens(markdown, skillNames, occupations, competencies, kits) {
  const sections = markdown
    .split(/\r?\n(?=## )/)
    .map((s) => s.replace(/^## /, ""))
    .filter((s) => /^[^\n]*\(.*, O-\d+\)\s*(\r?\n|$)/.test(s));
  const out = [];
  const slugs = new Set();
  for (const sec of sections) {
    const lines = sec.split(/\r?\n/);
    const head = /^(.+?) — (.+?) \((.+), (O-\d+)\)\s*$/.exec(lines[0]);
    if (!head) throw new Error(`Pregen heading not understood: ${lines[0]}`);
    const [, name, occName, family, occupationId] = head;
    const occ = occupations.find((o) => o.id === occupationId);
    if (!occ || occ.name !== occName) throw new Error(`${name}: occupation ${occupationId} "${occName}" does not match the roster`);
    if (occ.family !== family) throw new Error(`${name}: family "${family}" does not match the roster ("${occ.family}")`);
    const id = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    if (slugs.has(id)) throw new Error(`${name}: duplicate`);
    slugs.add(id);
    const attrs = {};
    for (const m of field(name, sec, "Attributes").matchAll(/([A-Z]{3}) (\d+)/g)) attrs[m[1]] = Number(m[2]);
    if (Object.keys(attrs).join() !== ATTRS.join()) throw new Error(`${name}: attributes not understood`);
    const pairs = (text, tag) => {
      const list = [...text.matchAll(/([A-Z][A-Za-z ]*?) \+(\d+)/g)].map((m) => {
        if (!skillNames.includes(m[1])) throw new Error(`${name}: "${m[1]}" is not one of the 30 skills`);
        return [m[1], Number(m[2])];
      });
      if (!list.length) throw new Error(`${name}: no ${tag} allocation`);
      return list;
    };
    const alloc = /\*\*Occupational allocation:\*\* (.*?)\.\s+\*\*Personal general:\*\* (.*?)\.\s*$/m.exec(sec);
    if (!alloc) throw new Error(`${name}: allocation lines not found`);
    const occupational = pairs(alloc[1], "occupational");
    const personal = pairs(alloc[2], "personal");
    // Final competency levels from the table (granted levels are free; the file lists the final level).
    const comps = [...sec.matchAll(/^\| ([GP]-\d+) \| .*? \| .*? \| \d \| (\d) \| (\d) \| \+\d+ \| \d+ \|/gm)].map((m) => {
      if (!competencies.some((c) => c.id === m[1])) throw new Error(`${name}: unknown competency ${m[1]}`);
      return [m[1], Number(m[3])];
    });
    if (!comps.length) throw new Error(`${name}: no competency table`);
    const kit = [...field(name, sec, "Kit \\(ordinary tier\\)").matchAll(/EQ-\d+/g)].map((m) => m[0]);
    const roster = kits[occupationId];
    if (!roster || roster.items.join() !== kit.join()) throw new Error(`${name}: kit does not match the roster kit for ${occupationId}`);
    const concept = lines.slice(1).find((l) => l.trim())?.trim();
    if (!concept) throw new Error(`${name}: no concept line`);
    out.push({
      id,
      name,
      occupationId,
      occupation: occName,
      family,
      concept,
      attributes: attrs,
      occupational,
      personal,
      competencies: comps,
      kit,
      background: field(name, sec, "Background and personal stakes"),
      relationship: field(name, sec, "Relationship"),
      contact: field(name, sec, "Usable contact"),
      access: field(name, sec, "Access record"),
      finances: field(name, sec, "Finances and obligations"),
      goal: field(name, sec, "Immediate goal and complication"),
    });
  }
  if (out.length === 0) throw new Error("No pregenerated characters found");
  return out;
}
