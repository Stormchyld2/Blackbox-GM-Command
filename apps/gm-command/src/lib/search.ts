/** Search over the verified reference data (every table cell, list item and note). */
import { reference } from "@blackbox/rules";

export interface SearchEntry {
  panelId: string;
  panelTitle: string;
  sectionId: string;
  sectionTitle: string;
  rule: string;
  /** All searchable text of the section. */
  text: string;
  /** Lowercased text for matching. */
  haystack: string;
}

export interface SearchResult extends SearchEntry {
  snippet: string;
  score: number;
}

export const searchIndex: SearchEntry[] = [...reference.panels, ...reference.modals].flatMap((panel) =>
  panel.sections.map((section) => {
    const text = [
      section.title,
      section.rule,
      ...section.tables.flatMap((t) => [t.columns.join(" "), ...t.rows.map((r) => r.join(" · "))]),
      ...section.lists.flatMap((l) => l.items),
      ...section.notes,
    ].join("\n");
    return {
      panelId: panel.id,
      panelTitle: panel.title,
      sectionId: section.id,
      sectionTitle: section.title,
      rule: section.rule,
      text,
      haystack: text.toLowerCase(),
    };
  }),
);

function snippetFor(entry: SearchEntry, terms: string[]): string {
  const line = entry.text.split("\n").find((l) => terms.some((t) => l.toLowerCase().includes(t)));
  if (!line) return "";
  const at = Math.max(0, line.toLowerCase().indexOf(terms.find((t) => line.toLowerCase().includes(t))!) - 30);
  return (at > 0 ? "…" : "") + line.slice(at, at + 110) + (line.length > at + 110 ? "…" : "");
}

/** Every word must appear. Title matches rank first, then rule codes, then body text. */
export function search(query: string, index: SearchEntry[] = searchIndex): SearchResult[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  const results: SearchResult[] = [];
  for (const entry of index) {
    if (!terms.every((t) => entry.haystack.includes(t))) continue;
    const title = entry.sectionTitle.toLowerCase();
    const score =
      terms.reduce((n, t) => n + (title.includes(t) ? 10 : 0) + (entry.rule.toLowerCase() === t ? 6 : 0), 0) +
      terms.reduce((n, t) => n + Math.min(3, entry.haystack.split(t).length - 1), 0);
    results.push({ ...entry, snippet: snippetFor(entry, terms), score });
  }
  return results.sort((a, b) => b.score - a.score);
}
