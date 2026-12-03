/** The twelve sections of Blackbox OS. `standalone` sections work with no GM Command connection. */
export type SectionId =
  | "characters" | "inventory" | "shop" | "financial" | "dice" | "evidence" | "notes" | "missions" | "maps"
  | "mailbox" | "contacts" | "settings";

export interface Section {
  id: SectionId;
  label: string;
  /** Works with no profile and no connection. */
  standalone: boolean;
  /** Built in this version. Others show an honest "not built yet" screen. */
  built: boolean;
  dock?: boolean;
}

export const SECTIONS: Section[] = [
  { id: "characters", label: "Characters", standalone: true, built: true },
  { id: "inventory", label: "Inventory", standalone: false, built: false },
  { id: "shop", label: "Shop Online", standalone: false, built: true },
  { id: "financial", label: "Financial", standalone: false, built: true },
  { id: "dice", label: "Dice Tray", standalone: true, built: true },
  { id: "evidence", label: "Evidence", standalone: false, built: false },
  { id: "notes", label: "Notes", standalone: true, built: false },
  { id: "missions", label: "Missions & Jobs", standalone: false, built: false },
  { id: "maps", label: "Maps", standalone: false, built: false },
  { id: "mailbox", label: "Mailbox", standalone: false, built: false, dock: true },
  { id: "contacts", label: "Contacts", standalone: false, built: false, dock: true },
  { id: "settings", label: "Settings", standalone: true, built: true, dock: true },
];

export const HOME_SECTIONS = SECTIONS.filter((s) => !s.dock);
export const DOCK_SECTIONS = SECTIONS.filter((s) => s.dock);
export const sectionById = (id: string) => SECTIONS.find((s) => s.id === id);
