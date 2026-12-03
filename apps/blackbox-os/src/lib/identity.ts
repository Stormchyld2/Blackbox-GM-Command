import type { Store } from "./profiles";
import { NOTES_PREFIX } from "./notes";
import { CONTACTS_PREFIX } from "./contacts";
import { EVIDENCE_PREFIX } from "./evidence";

/**
 * The character is the profile (Jason, 2026-12-03; Master Spec: "character is the sign-in identity"). Creating or importing
 * a sheet creates the profile, and everything the phone keeps for that character (notes, contacts, requests, cached view,
 * GM link) is tied to its id. A GM link attaches to a character. The link records themselves stay in the shared keys
 * `bb-os-profiles`, `bb-os-queue:<token>` and `bb-os-state:<token>` that the finance page reads, so nothing there moves.
 *
 * Links from before this rule have no character. They stay, keep working, and can be attached to a character later.
 */
export const KEY_LINKS = "bb-os-links";
export const KEY_ACTIVE_CHAR = "bb-os-active-char";
const ADOPTED = "bb-os-adopted:";

export interface RosterItem { id: string; name: string; occupation: string }

export function loadLinks(store: Store): Record<string, string> {
  try {
    const raw = JSON.parse(store.getItem(KEY_LINKS) ?? "{}") as Record<string, unknown>;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw && typeof raw === "object" ? raw : {})) if (typeof v === "string" && v) out[k] = v;
    return out;
  } catch {
    return {};
  }
}
const saveLinks = (store: Store, l: Record<string, string>) => store.setItem(KEY_LINKS, JSON.stringify(l));

export const linkedToken = (store: Store, charId: string) => loadLinks(store)[charId] ?? "";
export const tokenOwner = (store: Store, token: string) => Object.entries(loadLinks(store)).find(([, t]) => t === token)?.[0] ?? "";

/** Attaches a GM link to a character. One link per character; a link belongs to one character. Returns "" or what went wrong. */
export function linkCharacter(store: Store, charId: string, token: string): string {
  const owner = tokenOwner(store, token);
  if (owner && owner !== charId) return "That link already belongs to another character on this phone.";
  const links = loadLinks(store);
  links[charId] = token;
  try { saveLinks(store, links); } catch { return "This device could not save the link. Free some space and try again."; }
  return "";
}
export function unlinkCharacter(store: Store, charId: string) {
  const links = loadLinks(store);
  delete links[charId];
  saveLinks(store, links);
}
/** Drops links to characters or tokens that no longer exist; never touches the records themselves. */
export function pruneLinks(store: Store, charIds: string[], tokens: string[]) {
  const links = loadLinks(store);
  let changed = false;
  for (const [c, t] of Object.entries(links)) if (!charIds.includes(c) || !tokens.includes(t)) { delete links[c]; changed = true; }
  if (changed) try { saveLinks(store, links); } catch { /* retried next time */ }
}

export function activeCharacter(store: Store, roster: RosterItem[]): string {
  const a = store.getItem(KEY_ACTIVE_CHAR) ?? "";
  return roster.some((r) => r.id === a) ? a : (roster[0]?.id ?? "");
}
export const setActiveCharacter = (store: Store, id: string) => store.setItem(KEY_ACTIVE_CHAR, id);

/** Where this character's own records (notes, contacts) live: its id, or the link for an old character-less link, or the device. */
export const dataScope = (charId: string, token: string) => charId || token || "device";

/**
 * Notes and contacts written before the character was the profile live under "device" (no profile) or a link's key.
 * The first character to open them adopts a copy. The originals are never deleted, and each source is adopted once, so a
 * second character does not get a duplicate. Returns true if anything was copied.
 */
export function adoptLegacy(store: Store, scope: string, sources: string[]): boolean {
  if (!scope || scope === "device") return false;
  let copied = false;
  for (const prefix of [NOTES_PREFIX, CONTACTS_PREFIX, EVIDENCE_PREFIX]) {
    for (const from of sources) {
      if (!from || from === scope) continue;
      const src = prefix + from;
      const mark = ADOPTED + src;
      if (store.getItem(mark)) continue;
      const data = store.getItem(src);
      if (data === null) continue;
      try {
        if (store.getItem(prefix + scope) === null) { store.setItem(prefix + scope, data); copied = true; }
        store.setItem(mark, scope);
      } catch { /* try again next time */ }
    }
  }
  return copied;
}
