/** Search over the verified reference data (every table cell, list item and note). */
import { reference } from "@blackbox/rules";
import { campaign } from "./campaign.svelte";
import { COLLECTIONS, type CollectionKey } from "./collections";
import { SECTIONS } from "./sections";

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
      ...(section.quotes ?? []).flat(),
      ...(section.code ?? []).flatMap((c) => [c.label, ...c.lines]),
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

/** Campaign records, indexed fresh each search. panelId is "c:<section>", sectionId the record id. */
export function campaignEntries(): SearchEntry[] {
  const sectionFor = (key: CollectionKey) => SECTIONS.find((s) => s.collection === key);
  const entries: SearchEntry[] = [];
  for (const spec of COLLECTIONS) {
    const section = sectionFor(spec.key);
    if (!section || spec.key === "prep") continue;
    for (const item of campaign.value[spec.key]) {
      const text = [spec.summary(item), ...spec.fields.filter((f) => !f.hidden).map((f) => String(item[f.key] ?? ""))].join("\n");
      entries.push({ panelId: `c:${section.id}`, panelTitle: `Campaign: ${section.title}`, sectionId: item.id, sectionTitle: spec.summary(item) || "Untitled", rule: "", text, haystack: text.toLowerCase() });
    }
  }
  for (const f of campaign.value.factions) {
    const text = [f.name, f.goal, f.clock, f.notes, ...f.standings.map((s) => `${s.audience} ${s.scope} ${s.value} ${s.events.map((e) => e.source).join(" ")}`)].join("\n");
    entries.push({ panelId: "c:factions", panelTitle: "Campaign: Factions and standing", sectionId: f.id, sectionTitle: f.name || "Faction", rule: "", text, haystack: text.toLowerCase() });
  }
  for (const e of campaign.value.encounters) {
    const text = [e.name, e.notes, ...e.combatants.map((c) => `${c.name} ${c.note}`)].join("\n");
    entries.push({ panelId: "c:encounters", panelTitle: "Campaign: Encounters", sectionId: e.id, sectionTitle: e.name || "Encounter", rule: "", text, haystack: text.toLowerCase() });
  }
  return entries;
}

function snippetFor(entry: SearchEntry, terms: string[]): string {
  const line = entry.text.split("\n").find((l) => terms.some((t) => l.toLowerCase().includes(t)));
  if (!line) return "";
  const at = Math.max(0, line.toLowerCase().indexOf(terms.find((t) => line.toLowerCase().includes(t))!) - 30);
  return (at > 0 ? "…" : "") + line.slice(at, at + 110) + (line.length > at + 110 ? "…" : "");
}

/** Every word must appear. Title matches rank first, then rule codes, then body text. */
export function search(query: string, index: SearchEntry[] = [...searchIndex, ...campaignEntries()]): SearchResult[] {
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
