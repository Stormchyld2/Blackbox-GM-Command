import { MODALS, PANELS, SOURCE_REPO } from "./sources.mjs";
import { lists, plain, section, tables } from "./markdown.mjs";

/**
 * Build the reference data from source documents.
 * @param {(path: string) => string} read reads a file from the rules repo
 * @param {string} commit the rules repo commit being read
 */
export function buildReference(read, commit) {
  const buildPanel = (panel) => {
    const markdown = read(panel.source);
    const title = plain(markdown.split(/\r?\n/)[0].replace(/^#\s+/, ""));
    return {
      id: panel.id,
      title: panel.title,
      source: { path: panel.source, title },
      sections: panel.sections.map((spec) => {
        const lines = section(markdown, spec.heading);
        const found = tables(lines);
        const foundLists = lists(lines);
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
          tables: spec.tables.map((index) => {
            if (!found[index]) throw new Error(`${panel.source} › ${spec.heading}: no table #${index}`);
            return found[index];
          }),
          lists: (spec.lists ?? []).map((index) => {
            if (!foundLists[index]) throw new Error(`${panel.source} › ${spec.heading}: no list #${index}`);
            return foundLists[index];
          }),
          notes: spec.notes.map(plain),
        };
      }),
    };
  };
  return {
    source: { repo: SOURCE_REPO, commit },
    panels: PANELS.map(buildPanel),
    modals: MODALS.map(buildPanel),
  };
}
