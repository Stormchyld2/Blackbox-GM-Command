/**
 * Verified Blackbox Protocol reference data.
 *
 * Every table and note here is extracted from the canonical GM reference
 * documents in Stormchyld2/Blackbox-Protocol (see sources.mjs), never typed
 * in by hand. `reference.source.commit` is the rules commit it was read from.
 */
import data from "./generated/reference.json";

export interface ReferenceTable {
  columns: string[];
  align: ("left" | "right")[];
  rows: string[][];
}

export interface ReferenceList {
  ordered: boolean;
  items: string[];
}

export interface ReferenceSection {
  id: string;
  title: string;
  /** Canonical rule or foundation document, e.g. "R06" or "F12". */
  rule: string;
  /** The heading this section is taken from in the source document. */
  heading: string;
  tables: ReferenceTable[];
  /** Procedure steps or bullet points, word for word from the source. */
  lists: ReferenceList[];
  notes: string[];
}

export interface ReferencePanel {
  id: string;
  title: string;
  source: { path: string; title: string };
  sections: ReferenceSection[];
}

export interface Reference {
  source: { repo: string; commit: string };
  panels: ReferencePanel[];
}

export const reference = data as Reference;
export const PANEL_IDS = reference.panels.map((panel) => panel.id);

export function panel(id: string): ReferencePanel | undefined {
  return reference.panels.find((p) => p.id === id);
}

export function sourceUrl(path: string, commit = reference.source.commit): string {
  return `https://github.com/${reference.source.repo}/blob/${commit}/${path}`;
}
