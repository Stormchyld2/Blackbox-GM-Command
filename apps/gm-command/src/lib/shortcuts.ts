/**
 * Keyboard shortcuts. Every one needs Ctrl (Cmd on a Mac) first, so typing in
 * a field or the notes editor never triggers one by accident.
 */
export type ShortcutAction = "dice" | "search" | "notes" | "fullscreen" | "index" | "side";

export interface ShortcutInfo {
  action: ShortcutAction;
  keys: string;
  label: string;
}

export const SHORTCUTS: ShortcutInfo[] = [
  { action: "search", keys: "Ctrl+K", label: "Search all rules" },
  { action: "dice", keys: "Ctrl+D", label: "Dice tray" },
  { action: "notes", keys: "Ctrl+M", label: "Session notes" },
  { action: "fullscreen", keys: "Ctrl+Shift+F", label: "Fullscreen on or off" },
  { action: "index", keys: "Ctrl+[", label: "Show or hide the Reference index" },
  { action: "side", keys: "Ctrl+]", label: "Show or hide the Check panel" },
];

/** Map a key press to an action, or null. Requires Ctrl or Cmd. */
export function shortcutFor(event: KeyboardEvent): ShortcutAction | null {
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return null;
  const key = event.key.toLowerCase();
  if (event.shiftKey) return key === "f" ? "fullscreen" : null;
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
