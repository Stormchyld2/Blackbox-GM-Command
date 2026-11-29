/**
 * Occupation roster from notes/OCCUPATION-PACKAGES.md: one entry per
 * "### O-nnn — Name (Setting)" heading, with its family and suggested primary
 * general allocation (five "Skill +N" items). The six custom entries (Unemployed,
 * Retiree, Displaced Civilian, Refugee, Apprentice, Retired Specialist) have no
 * fixed allocation; the rules tell the player to choose five skills.
 * Throws on anything unexpected, so a changed source cannot slip through.
 */
const SETTINGS = { "Blackbox Protocol": "BP", "Signal Lost": "SL", "Dead Zone": "DZ" };

import { parseBaseline } from "./competencies.mjs";

export function buildOccupations(markdown, skillNames, catalogue) {
  const blocks = markdown.split(/\r?\n(?=### O-)/).slice(1);
  const seen = new Set();
  return blocks.map((block) => {
    const lines = block.split(/\r?\n/);
    const head = /^### (O-\d+) — (.+) \(([^)]+)\)\s*$/.exec(lines[0]);
    if (!head) throw new Error(`Occupation heading not understood: ${lines[0]}`);
    const [, id, name, settingName] = head;
    const setting = SETTINGS[settingName];
    if (!setting) throw new Error(`${id}: unknown setting "${settingName}"`);
    if (seen.has(id)) throw new Error(`${id}: duplicate`);
    seen.add(id);
    const family = /^Family: ([^.]+)\./m.exec(block)?.[1];
    if (!family) throw new Error(`${id}: no family`);
    const line = /^Suggested primary general allocation \(occupation-specific\): (.*)$/m.exec(block)?.[1];
    if (line === undefined) {
      if (!/^Allocate the applicable primary budget to five distinct/m.test(block) && !/Suggested primary general allocation/.test(block)) {
        throw new Error(`${id}: no primary allocation line`);
      }
    }
    const primary = [];
    for (const m of (line ?? "").matchAll(/([A-Z][A-Za-z ]*?) \+(\d+)/g)) {
      if (!skillNames.includes(m[1])) throw new Error(`${id}: "${m[1]}" is not one of the 30 skills`);
      primary.push([m[1], Number(m[2])]);
    }
    if (primary.length !== 0 && primary.length !== 5) throw new Error(`${id}: expected five skills, found ${primary.length}`);
    const baseline = /^Qualified baseline: (.*)$/m.exec(block)?.[1];
    if (baseline === undefined) throw new Error(`${id}: no qualified baseline line`);
    // Grants are proposed baselines; each needs documented history (F07.3), so they are optional on the sheet.
    const grants = parseBaseline(id, baseline.replace(/\.\s*$/, ""), catalogue);
    return { id, name, setting, family, primary, grants };
  });
}
