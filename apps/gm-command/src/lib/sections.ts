/**
 * The Campaign tab's sections, and the GM Screen modals that open the same
 * data. The Overview page exists only in the main program.
 */
import type { CollectionKey } from "./collections";

export interface Section {
  id: string;
  title: string;
  /** Collection edited by this section, if it is a plain list. */
  collection?: CollectionKey;
  /** Ctrl+Shift+<key> opens it as a modal; empty for none. */
  key: string;
  /** Not a modal: main program only. */
  pageOnly?: boolean;
}

export const SECTIONS: Section[] = [
  { id: "overview", title: "Overview", key: "", pageOnly: true },
  { id: "prep", title: "Next session prep", collection: "prep", key: "g" },
  { id: "sessions", title: "Session log", collection: "sessions", key: "l" },
  { id: "party", title: "Party at a glance", collection: "pcs", key: "p" },
  { id: "npcs", title: "NPC roster", collection: "npcs", key: "n" },
  { id: "locations", title: "Locations", collection: "locations", key: "o" },
  { id: "clues", title: "Clues and evidence", collection: "clues", key: "c" },
  { id: "threads", title: "Threads and secrets", collection: "threads", key: "t" },
  { id: "factions", title: "Factions and standing", key: "a" },
  { id: "calendar", title: "Calendar and timeline", key: "e" },
  { id: "handouts", title: "Handouts", collection: "handouts", key: "h" },
  { id: "markets", title: "Market tracker", collection: "markets", key: "x" },
  { id: "missions", title: "Missions and jobs", key: "j" },
  { id: "mailbox", title: "Mailbox", key: "i" },
  { id: "encounters", title: "Encounters", key: "b" },
];

export const MODAL_SECTIONS = SECTIONS.filter((s) => !s.pageOnly);
export const SECTION_IDS = SECTIONS.map((s) => s.id);
export const sectionById = (id: string) => SECTIONS.find((s) => s.id === id);
/** Pinned-column id for a campaign section: "c:npcs". */
export const pinId = (sectionId: string) => `c:${sectionId}`;
export const isCampaignPin = (id: string) => id.startsWith("c:") && MODAL_SECTIONS.some((s) => s.id === id.slice(2));
