import type { Store } from "./profiles";

/**
 * Backup and restore of everything Blackbox OS keeps on this device: profiles, pending requests, cached views, preferences
 * and the characters made in the creator. A restore writes the same keys back. Pending requests carry stable ids that GM
 * Command acknowledges, so restoring an older backup can resend a request but can never apply one twice.
 */
export const BACKUP_FORMAT = "blackbox-os-backup";
export const BACKUP_VERSION = 1;
export const OWNED_PREFIXES = ["bb-os-", "blackbox-character-creator:"];

export interface Backup {
  format: typeof BACKUP_FORMAT;
  version: number;
  savedAt: string;
  entries: Record<string, string>;
}
export interface KeyedStore extends Store { length: number; key(i: number): string | null }

export function makeBackup(store: KeyedStore, now = new Date()): Backup {
  const entries: Record<string, string> = {};
  for (let i = 0; i < store.length; i++) {
    const k = store.key(i);
    if (k && OWNED_PREFIXES.some((p) => k.startsWith(p))) {
      const v = store.getItem(k);
      if (v !== null) entries[k] = v;
    }
  }
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, savedAt: now.toISOString(), entries };
}

export function parseBackup(text: string): Backup | string {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return "That file is not a Blackbox OS backup."; }
  const b = raw as Partial<Backup> | null;
  if (!b || b.format !== BACKUP_FORMAT) return "That file is not a Blackbox OS backup.";
  if (typeof b.version !== "number" || b.version > BACKUP_VERSION) return "That backup is from a newer version of Blackbox OS.";
  if (!b.entries || typeof b.entries !== "object") return "That backup is empty or damaged.";
  const entries: Record<string, string> = {};
  for (const [k, v] of Object.entries(b.entries)) {
    if (typeof v === "string" && OWNED_PREFIXES.some((p) => k.startsWith(p))) entries[k] = v;
  }
  return { format: BACKUP_FORMAT, version: b.version, savedAt: String(b.savedAt ?? ""), entries };
}

/** Writes every entry or reports the first failure (a full disk), so the player knows the restore did not finish. */
export function restoreBackup(store: Store, b: Backup): string {
  try {
    for (const [k, v] of Object.entries(b.entries)) store.setItem(k, v);
  } catch {
    return "This device ran out of space part-way through the restore. Free some space and restore again.";
  }
  return "";
}

/** Clearing the cache drops only what GM Command can send again (cached views and the catalogue). Profiles, pending requests and characters stay. */
export function clearCache(store: KeyedStore): number {
  const drop: string[] = [];
  for (let i = 0; i < store.length; i++) {
    const k = store.key(i);
    if (k && (k.startsWith("bb-os-state:") || k === "bb-os-cat")) drop.push(k);
  }
  drop.forEach((k) => store.removeItem(k));
  return drop.length;
}
