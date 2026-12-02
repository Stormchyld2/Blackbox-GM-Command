import { MODAL_SECTIONS } from "./sections";

/**
 * Keyboard shortcuts. Every one needs Ctrl (Cmd on a Mac) first, so typing in
 * a field or the notes editor never triggers one by accident.
 */
export type ShortcutAction = "dice" | "search" | "notes" | "cast" | "maps" | "fullscreen" | "index" | "side" | `modal:${string}` | `campaign:${string}`;

/** Ctrl+number opens a reference modal (Ctrl+1 is kept for combat extras). */
export const MODAL_KEYS: Record<string, string> = {
  "2": "npcs",
  "3": "investigation",
  "4": "social",
  "5": "travel",
  "6": "survival",
  "7": "economy",
  "8": "factions",
  "9": "random",
};

export interface ShortcutInfo {
  action: ShortcutAction;
  keys: string;
  label: string;
}

export const SHORTCUTS: ShortcutInfo[] = [
  { action: "search", keys: "Ctrl+K", label: "Search all rules" },
  { action: "dice", keys: "Ctrl+D", label: "Dice tray" },
  { action: "notes", keys: "Ctrl+M", label: "Session notes" },
  { action: "cast", keys: "Ctrl+Shift+W", label: "Cast to a second display" },
  { action: "maps", keys: "Ctrl+Shift+M", label: "Maps" },
  { action: "fullscreen", keys: "Ctrl+Shift+F", label: "Fullscreen on or off" },
  { action: "index", keys: "Ctrl+[", label: "Show or hide the Reference index" },
  { action: "side", keys: "Ctrl+]", label: "Show or hide the Check panel" },
  { action: "modal:npcs", keys: "Ctrl+2", label: "NPCs" },
  { action: "modal:investigation", keys: "Ctrl+3", label: "Investigation" },
  { action: "modal:social", keys: "Ctrl+4", label: "Social" },
  { action: "modal:travel", keys: "Ctrl+5", label: "Travel & exertion" },
  { action: "modal:survival", keys: "Ctrl+6", label: "Survival & resources" },
  { action: "modal:economy", keys: "Ctrl+7", label: "Economy" },
  { action: "modal:factions", keys: "Ctrl+8", label: "Factions & standing" },
  { action: "modal:random", keys: "Ctrl+9", label: "Random tables" },
  ...MODAL_SECTIONS.map((s) => ({ action: `campaign:${s.id}` as ShortcutAction, keys: `Ctrl+Shift+${s.key.toUpperCase()}`, label: `Campaign: ${s.title}` })),
];

/** Map a key press to an action, or null. Requires Ctrl or Cmd. */
export function shortcutFor(event: KeyboardEvent): ShortcutAction | null {
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return null;
  const key = event.key.toLowerCase();
  if (event.shiftKey) {
    if (key === "f") return "fullscreen";
    if (key === "w") return "cast";
    if (key === "m") return "maps";
    const section = MODAL_SECTIONS.find((m) => m.key === key);
    return section ? `campaign:${section.id}` : null;
  }
  if (MODAL_KEYS[key]) return `modal:${MODAL_KEYS[key]}`;
  switch (key) {
    case "k":
      return "search";
    case "d":
      return "dice";
    case "m":
      return "notes";
    case "[":
      return "index";
    case "]":
      return "side";
    default:
      return null;
  }
}

/** Show "Ctrl+K" as "⌘K" on a Mac. */
export function shortcutLabel(keys: string): string {
  const mac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform ?? "");
  return mac ? keys.replace("Ctrl+", "⌘").replace("Shift+", "⇧") : keys;
}
