#!/usr/bin/env node
/**
 * Rules coverage report: which parts of Blackbox-Protocol the GM Screen shows.
 *
 *   BLACKBOX_PROTOCOL_DIR=../Blackbox-Protocol npm run coverage -w @blackbox/rules
 *
 * Writes docs/RULES-COVERAGE.md at the repo root. GM aids (GM-01..GM-10) are
 * checked heading by heading against src/sources.mjs. The full rules documents
 * (F07..F26) are listed with their status so gaps are visible.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { MODALS, PANELS } from "../src/sources.mjs";
import { plain } from "../src/markdown.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const dir = resolve(process.env.BLACKBOX_PROTOCOL_DIR ?? join(here, "../../../../Blackbox-Protocol"));
const commit = execFileSync("git", ["-C", dir, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();

const covered = new Map(); // "path#heading" -> "Panel › Section"
const blankForms = new Set([
  "Printable NPC card", "Clue routing table", "Evidence card", "NPC social card", "Route worksheet",
  "Daily GM resource ledger", "Qualitative NPC attitude (not a numerical modifier scale)",
]);
for (const p of PANELS) for (const s of p.sections) covered.set(`${p.source}#${s.heading}`, `${p.title} panel`);
for (const p of MODALS)
  for (const s of p.sections) {
    const note = blankForms.has(s.heading) ? " (its guidance; the blank form is in the Printable forms view)"
      : s.heading.startsWith("Provisional deprivation") ? " (the not-approved warnings only; the draft table is deliberately not shown)" : "";
    covered.set(`${s.source ?? p.source}#${s.heading}`, `${p.title} modal${note}`);
  }
const planned = {};

/** Sections the app covers somewhere other than a reference modal. */
const builtElsewhere = {
  "Encounter record (one line per participant)": "Encounter tracker (Campaign tab and GM Screen); the blank record is in the Printable forms view",
  "6. Fast GM record": "Party at a glance: WIL and CON, thresholds, band, Apply stress event and a stress log; the blank form is in the Printable forms view",
  "Local market card": "Market tracker (Campaign tab, Ctrl+Shift+X on the GM Screen); the blank form is in the Printable forms view",
};
const gmDir = "Resources/GM-Support";
const gmFiles = readdirSync(join(dir, gmDir)).filter((f) => /^GM-\d\d/.test(f)).sort();
let out = `# Rules coverage\n\nGenerated from Stormchyld2/Blackbox-Protocol @ \`${commit.slice(0, 7)}\` by \`npm run coverage -w @blackbox/rules\`. Do not edit by hand.\n\n`;
let total = 0, shown = 0;
out += `## GM reference aids (GM-01 to GM-10)\n\nEach \`##\` section of each aid, and where the GM Screen shows it.\n\n`;
for (const f of gmFiles) {
  const path = `${gmDir}/${f}`;
  const md = readFileSync(join(dir, path), "utf8").split(/\r?\n/);
  const id = f.slice(0, 5);
  out += `### ${plain(md[0].replace(/^#\s+/, ""))}\n\n| Section | On the GM Screen |\n|---|---|\n`;
  for (const line of md.filter((l) => /^##\s/.test(l))) {
    const h = plain(line.replace(/^##\s+/, ""));
    total++;
    const where = covered.get(`${path}#${h}`) ?? builtElsewhere[h];
    if (where) shown++;
    out += `| ${h} | ${where ?? (planned[id] ? `Not yet. Planned: ${planned[id]}` : "**Not shown**")} |\n`;
  }
  out += "\n";
}
out = out.replace("## GM reference aids", `**${shown} of ${total} GM-aid sections are on the GM Screen today.**\n\n## GM reference aids`);

out += `## Full rules documents\n\nThe GM aids summarise the rules. The full documents are not on the GM Screen yet.\n\n| Document | Status on the GM Screen |\n|---|---|\n`;
const groups = ["Rules/Combat-and-Health", "Rules/Characters", "Rules/World-Systems", "Rules/Optional-and-Configuration", "Mechanics/Characters", "Mechanics/Combat-and-Health", "Mechanics/Equipment-and-Economy", "Mechanics/Travel-and-Survival", "Mechanics/Crafting-and-Construction", "Publications", "Development/Software", "Development"];
for (const g of groups) {
  for (const f of readdirSync(join(dir, g)).filter((x) => /^F\d.*\.md$/.test(x)).sort()) {
    const code = f.split("-")[0];
    const title = plain(readFileSync(join(dir, g, f), "utf8").split(/\r?\n/)[0].replace(/^#\s+/, ""));
    let status = "Not on the screen";
    if (/^F1[1-4]/.test(code)) status = "Summarised in GM-01 to GM-04 (Checks, Combat, Injury, Stress panels)";
    else if (/^F1[5-9]|^F2[0-6]/.test(code)) status = "Summarised in a GM aid, planned as a Block 02 modal; full text not yet";
    else if (/^F0[7-9]|^F10/.test(code)) status = "Character creation and advancement: not on the screen (campaign builder / character builder, later)";
    else if (/^F2[7-9]|^F3\d/.test(code)) status = "Design and software governance: not GM table content";
    out += `| ${title} | ${status} |\n`;
  }
}
out += `\n## Summary\n\n- The GM Screen shows GM-01 to GM-04 in full (the Checks, Combat, Injury & dying and Stress panels).\n- GM-05 to GM-10 are the Block 02 reference modals (Ctrl+2 to Ctrl+7), pinnable as columns. The blank printable forms are in the Printable forms view (nine forms).\n- The full rules documents (F07 to F26) are **not** reachable from the screen yet. A "Full rules" browser, searchable from the Ctrl+K modal, is the way to close that gap.\n`;
writeFileSync(join(here, "../../../docs/RULES-COVERAGE.md"), out);
console.log(`GM-aid sections on screen: ${shown} of ${total}`);
