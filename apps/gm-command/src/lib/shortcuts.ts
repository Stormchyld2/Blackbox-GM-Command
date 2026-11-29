/** True when a key press should go to a text field, not to app shortcuts. */
export function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || !el.tagName) return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName.toLowerCase();
  if (tag === "textarea" || tag === "select") return true;
  if (tag === "input") {
    const type = (el as HTMLInputElement).type;
    return !["checkbox", "radio", "button", "range", "submit", "reset"].includes(type);
  }
  return false;
}

export type ShortcutAction = "dice" | "fullscreen" | "index" | "side";

/** Map a plain key press (no Ctrl/Alt/Meta) to an action. */
export function shortcutFor(event: KeyboardEvent): ShortcutAction | null {
  if (event.ctrlKey || event.altKey || event.metaKey) return null;
  switch (event.key) {
    case "d":
    case "D":
      return "dice";
    case "f":
    case "F":
      return "fullscreen";
    case "[":
      return "index";
    case "]":
      return "side";
    default:
      return null;
  }
}
