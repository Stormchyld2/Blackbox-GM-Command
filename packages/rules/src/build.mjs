import { DATA, MODALS, COMPETENCIES_SOURCE, EQUIPMENT_SOURCE, KITS_SOURCE, OCCUPATIONS_SOURCE, PREGENS_SOURCE, PANELS, SOURCE_REPO } from "./sources.mjs";
import { fences, lists, plain, quotes, section, tables } from "./markdown.mjs";
import { buildOccupations } from "./occupations.mjs";
import { buildCompetencies } from "./competencies.mjs";
import { buildPregens } from "./pregens.mjs";
import { buildEquipment, buildKits } from "./equipment.mjs";
import { buildMissionBoards, MISSION_BOARDS_SOURCE } from "./missionBoards.mjs";

/**
 * Build the reference data from source documents.
 * @param {(path: string) => string} read reads a file from the rules repo
 * @param {string} commit the rules repo commit being read
 */
export function buildReference(read, commit) {
  const buildPanel = (panel) => {
    const markdown = read(panel.source);
    const title = plain(markdown.split(/\r?\n/)[0].replace(/^#\s+/, ""));
    // A section may come from another document than its panel's first source.
    const sectionMarkdown = (spec) => (spec.source ? read(spec.source) : markdown);
    return {
      id: panel.id,
      title: panel.title,
      source: { path: panel.source, title },
      sections: panel.sections.map((spec) => {
        const lines = section(sectionMarkdown(spec), spec.heading);
        const found = tables(lines);
        const foundLists = lists(lines);
        const foundQuotes = quotes(lines);
        const foundFences = fences(lines);
        const text = plain(lines.join(" "));
        for (const note of spec.notes) {
          if (!text.includes(plain(note))) {
            throw new Error(`${panel.source} › ${spec.heading}: note not found in source: "${note}"`);
          }
        }
        return {
          id: spec.id,
          title: spec.title,
          rule: spec.rule,
          heading: spec.heading,
          ...(spec.source ? { source: spec.source } : {}),
          tables: spec.tables.map((index) => {
            const table = found[index];
            if (!table) throw new Error(`${panel.source} › ${spec.heading}: no table #${index}`);
            // Some tables have blank GM-record columns; keep only the named columns.
            const keep = spec.columnsOnly?.[index];
            if (!keep) return table;
            return {
              columns: keep.map((c) => table.columns[c]),
              align: keep.map((c) => table.align[c]),
              rows: table.rows.map((row) => keep.map((c) => row[c])),
            };
          }),
          lists: (spec.lists ?? []).map((index) => {
            if (!foundLists[index]) throw new Error(`${panel.source} › ${spec.heading}: no list #${index}`);
            return foundLists[index];
          }),
          ...(spec.quotes ? { quotes: spec.quotes.map((index) => {
            if (!foundQuotes[index]) throw new Error(`${panel.source} › ${spec.heading}: no quote #${index}`);
            return foundQuotes[index];
          }) } : {}),
          ...(spec.code ? { code: spec.code.map((index) => {
            if (!foundFences[index]) throw new Error(`${panel.source} › ${spec.heading}: no code block #${index}`);
            return foundFences[index];
          }) } : {}),
          notes: spec.notes.map(plain),
        };
      }),
    };
  };
  const data = DATA.map(buildPanel);
  const skills = data.find((d) => d.id === "character").sections.find((x) => x.id === "skills").tables[0].rows.map((r) => r[0]);
  const competencies = buildCompetencies(read(COMPETENCIES_SOURCE), skills);
  const occupations = buildOccupations(read(OCCUPATIONS_SOURCE), skills, competencies);
  const equipment = buildEquipment(read(EQUIPMENT_SOURCE));
  const { status: kitsStatus, kits } = buildKits(read(KITS_SOURCE), equipment, occupations);
  const pregens = buildPregens(read(PREGENS_SOURCE), skills, occupations, competencies, kits);
  const missionBoards = buildMissionBoards(read(MISSION_BOARDS_SOURCE));
  return {
    source: { repo: SOURCE_REPO, commit },
    panels: PANELS.map(buildPanel),
    modals: MODALS.map(buildPanel),
    data,
    competencies,
    occupations,
    equipment,
    kitsStatus,
    kits,
    pregens,
    missionBoards,
  };
}
