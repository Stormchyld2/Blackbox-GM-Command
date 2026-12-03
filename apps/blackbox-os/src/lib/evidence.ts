import type { Store } from "./profiles";

/**
 * Evidence (docs/BLACKBOX-OS-EVIDENCE.md), personal part: the player's own records made from photos taken with the phone
 * or files already on it. They are private to the character, work offline, and never count as discovered or verified
 * (a capture is the player's own record, not canon). GM-distributed evidence, sharing and links need the sharing protocol
 * and Mailbox and are not part of this block. Files live in IndexedDB (lib/blobs.ts); records live here.
 */
export const EVIDENCE_PREFIX = "bb-os-evidence:";
export const MAX_FILE_BYTES = 8 * 1024 * 1024;
export const UNFILED = "";

export interface EvidenceRecord {
  id: string;
  folder: string;
  title: string;
  description: string;
  source: "capture" | "import";
  name: string;
  mime: string;
  size: number;
  /** The player's own annotations, newest last. */
  notes: string[];
  created: number;
}
export interface EvidenceBook { version: 1; folders: string[]; records: EvidenceRecord[] }

export const evidenceKey = (scope: string) => EVIDENCE_PREFIX + scope;
export const emptyEvidence = (): EvidenceBook => ({ version: 1, folders: [], records: [] });
const str = (v: unknown) => (typeof v === "string" ? v : "");

export function loadEvidence(store: Store, scope: string): EvidenceBook {
  try {
    const raw = JSON.parse(store.getItem(evidenceKey(scope)) ?? "null") as Partial<EvidenceBook> | null;
    if (!raw || !Array.isArray(raw.records)) return emptyEvidence();
    return {
      version: 1,
      folders: Array.isArray(raw.folders) ? raw.folders.filter((f) => typeof f === "string" && f.trim()) : [],
      records: raw.records.filter((r) => r && typeof r.id === "string").map((r) => ({
        id: r.id, folder: str(r.folder), title: str(r.title), description: str(r.description),
        source: r.source === "capture" ? "capture" : "import", name: str(r.name), mime: str(r.mime), size: Number(r.size) || 0,
        notes: Array.isArray(r.notes) ? r.notes.filter((n): n is string => typeof n === "string") : [], created: Number(r.created) || 0,
      })),
    };
  } catch {
    return emptyEvidence();
  }
}
export function saveEvidence(store: Store, scope: string, b: EvidenceBook): boolean {
  try { store.setItem(evidenceKey(scope), JSON.stringify(b)); return true; } catch { return false; }
}

let counter = 0;
export const newEvidenceId = (now = Date.now()) => `e${now.toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Checks a picked file before anything is stored. Returns what is wrong, or "". */
export function checkFile(f: { size: number; name: string }): string {
  if (!f.size) return "That file is empty.";
  if (f.size > MAX_FILE_BYTES) return `That file is larger than ${MAX_FILE_BYTES / 1024 / 1024} MB. Pick a smaller one or reduce the photo size.`;
  return "";
}

export function addRecord(b: EvidenceBook, r: Omit<EvidenceRecord, "notes" | "created"> & { created?: number }): EvidenceRecord {
  const rec: EvidenceRecord = { ...r, notes: [], created: r.created ?? Date.now() };
  b.records.unshift(rec);
  return rec;
}
export const deleteRecord = (b: EvidenceBook, id: string) => { b.records = b.records.filter((r) => r.id !== id); };

export function addEvidenceFolder(b: EvidenceBook, name: string): string {
  const n = name.trim();
  if (!n) return "Give the folder a name.";
  if (b.folders.some((f) => f.toLowerCase() === n.toLowerCase())) return "That folder already exists.";
  b.folders.push(n);
  return "";
}
/** Deleting a case keeps its records: they become unfiled. */
export function deleteEvidenceFolder(b: EvidenceBook, name: string) {
  b.folders = b.folders.filter((f) => f !== name);
  for (const r of b.records) if (r.folder === name) r.folder = UNFILED;
}

export const evidenceTitle = (r: EvidenceRecord) => r.title.trim() || r.name || "Untitled";
export const isImage = (r: Pick<EvidenceRecord, "mime" | "name">) => r.mime.startsWith("image/") || /\.(png|jpe?g|gif|webp|bmp)$/i.test(r.name);

export function visibleEvidence(b: EvidenceBook, folder: string | null, query: string): EvidenceRecord[] {
  const q = query.trim().toLowerCase();
  return b.records
    .filter((r) => (folder === null || r.folder === folder) && (!q || [r.title, r.description, r.name, ...r.notes].some((v) => v.toLowerCase().includes(q))))
    .sort((a, z) => z.created - a.created);
}
