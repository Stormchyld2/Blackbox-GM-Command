import type { Store } from "./profiles";
import type { BlobStore } from "./blobs";
import { EVIDENCE_PREFIX } from "./evidence";
import { MAPS_PREFIX } from "./maps";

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
  /** Files added to Evidence (base64), keyed by file id. Optional: older backups have none. */
  files?: Record<string, { type: string; data: string }>;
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
  const files: Record<string, { type: string; data: string }> = {};
  for (const [id, f] of Object.entries(b.files && typeof b.files === "object" ? b.files : {})) {
    if (/^[A-Za-z0-9_-]{1,80}$/.test(id) && f && typeof f.data === "string" && typeof f.type === "string") files[id] = { type: f.type, data: f.data };
  }
  return { format: BACKUP_FORMAT, version: b.version, savedAt: String(b.savedAt ?? ""), entries, files };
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

/** Ids of every file the evidence records and personal maps of every character on this device point to. */
export function evidenceFileIds(store: KeyedStore): string[] {
  const ids = new Set<string>();
  for (let i = 0; i < store.length; i++) {
    const k = store.key(i);
    if (!k || !(k.startsWith(EVIDENCE_PREFIX) || k.startsWith(MAPS_PREFIX))) continue;
    try {
      const book = JSON.parse(store.getItem(k) ?? "{}") as { records?: { id?: unknown }[]; maps?: { id?: unknown }[] };
      const recs = k.startsWith(MAPS_PREFIX) ? book.maps ?? [] : book.records ?? [];
      for (const r of recs) if (typeof r.id === "string") ids.add(r.id);
    } catch { /* a damaged list has no files to add */ }
  }
  return [...ids];
}

const toBase64 = (b: Blob) => new Promise<string>((res, rej) => {
  const r = new FileReader();
  r.onload = () => res(String(r.result).split(",", 2)[1] ?? "");
  r.onerror = () => rej(r.error);
  r.readAsDataURL(b);
});
const fromBase64 = (data: string, type: string) => {
  const bin = atob(data);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
};

/** Reads the evidence files into the backup. Returns how many were included and how many could not be read. */
export async function addFilesToBackup(b: Backup, store: KeyedStore, blobs: BlobStore): Promise<{ included: number; missing: number }> {
  const files: NonNullable<Backup["files"]> = {};
  let missing = 0;
  for (const id of evidenceFileIds(store)) {
    try {
      const blob = await blobs.get(id);
      if (!blob) { missing++; continue; }
      files[id] = { type: blob.type, data: await toBase64(blob) };
    } catch { missing++; }
  }
  b.files = files;
  return { included: Object.keys(files).length, missing };
}

/** Writes the backup's files back. Returns "" or what went wrong. */
export async function restoreFiles(blobs: BlobStore, b: Backup): Promise<string> {
  try {
    for (const [id, f] of Object.entries(b.files ?? {})) await blobs.put(id, fromBase64(f.data, f.type));
  } catch {
    return "This device ran out of space while restoring photos and files. Free some space and restore again.";
  }
  return "";
}
