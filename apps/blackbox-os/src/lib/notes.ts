import type { Store } from "./profiles";

/**
 * Notes (docs/BLACKBOX-OS-NOTES.md): a private notebook kept on this device. Notes are isolated per profile (or "device"
 * when no profile is added), saved on every change, and work fully offline. The Session Journal is an ordinary folder.
 * Attachments, record links and sharing through Mailbox need other sections and are not part of this block.
 */
export const JOURNAL = "Session Journal";
export const NOTES_PREFIX = "bb-os-notes:";
export const MAX_NOTES = 2000;

export interface Note {
  id: string;
  title: string;
  body: string;
  folder: string;
  pinned: boolean;
  created: number;
  updated: number;
}
export interface Notebook {
  version: 1;
  folders: string[];
  notes: Note[];
}

export const notesKey = (scope: string) => NOTES_PREFIX + scope;
export const emptyNotebook = (): Notebook => ({ version: 1, folders: [JOURNAL], notes: [] });

export function loadNotebook(store: Store, scope: string): Notebook {
  try {
    const raw = JSON.parse(store.getItem(notesKey(scope)) ?? "null") as Partial<Notebook> | null;
    if (!raw || !Array.isArray(raw.notes)) return emptyNotebook();
    const notes = raw.notes.filter((n): n is Note => !!n && typeof n.id === "string" && typeof n.body === "string").map((n) => ({
      id: n.id,
      title: String(n.title ?? ""),
      body: n.body,
      folder: String(n.folder ?? ""),
      pinned: n.pinned === true,
      created: Number(n.created) || 0,
      updated: Number(n.updated) || 0,
    }));
    const folders = Array.isArray(raw.folders) ? raw.folders.filter((f) => typeof f === "string" && f.trim()) : [];
    if (!folders.includes(JOURNAL)) folders.unshift(JOURNAL);
    return { version: 1, folders, notes };
  } catch {
    return emptyNotebook();
  }
}

/** Returns false when this device could not save (a full disk), so the screen can say so instead of pretending. */
export function saveNotebook(store: Store, scope: string, nb: Notebook): boolean {
  try { store.setItem(notesKey(scope), JSON.stringify(nb)); return true; } catch { return false; }
}

let counter = 0;
const newId = () => `n${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function addNote(nb: Notebook, folder = "", now = Date.now()): Note {
  const note: Note = { id: newId(), title: "", body: "", folder, pinned: false, created: now, updated: now };
  nb.notes.unshift(note);
  return note;
}
export function duplicateNote(nb: Notebook, id: string, now = Date.now()): Note | undefined {
  const src = nb.notes.find((n) => n.id === id);
  if (!src) return undefined;
  const copy: Note = { ...src, id: newId(), title: (src.title || "Untitled") + " (copy)", pinned: false, created: now, updated: now };
  nb.notes.unshift(copy);
  return copy;
}
export const deleteNote = (nb: Notebook, id: string) => { nb.notes = nb.notes.filter((n) => n.id !== id); };

export function addFolder(nb: Notebook, name: string): string {
  const n = name.trim();
  if (!n) return "Give the folder a name.";
  if (nb.folders.some((f) => f.toLowerCase() === n.toLowerCase())) return "That folder already exists.";
  nb.folders.push(n);
  return "";
}
/** Deleting a folder keeps its notes: they move out to "All notes" (no folder). The Session Journal cannot be removed. */
export function deleteFolder(nb: Notebook, name: string): string {
  if (name === JOURNAL) return "The Session Journal stays.";
  nb.folders = nb.folders.filter((f) => f !== name);
  for (const n of nb.notes) if (n.folder === name) n.folder = "";
  return "";
}

export interface Filter { folder: string | null; query: string }
/** Pinned first, then newest edit. A folder of null means every note. */
export function visibleNotes(nb: Notebook, f: Filter): Note[] {
  const q = f.query.trim().toLowerCase();
  return nb.notes
    .filter((n) => (f.folder === null || n.folder === f.folder) && (!q || n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q)))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updated - a.updated);
}

export const noteTitle = (n: Note) => n.title.trim() || n.body.split("\n").find((l) => l.trim())?.replace(/^[#>\-*\s\[\]xX]+/, "").slice(0, 60) || "Untitled";

/* ---- Basic Markdown: headings, lists, checklists, tables, paragraphs. Never HTML. ---- */
export type Inline = { text: string; bold?: boolean; italic?: boolean };
export type Block =
  | { kind: "heading"; level: number; inline: Inline[] }
  | { kind: "para"; inline: Inline[] }
  | { kind: "list"; ordered: boolean; items: Inline[][] }
  | { kind: "check"; items: { line: number; done: boolean; inline: Inline[] }[] }
  | { kind: "table"; head: Inline[][]; rows: Inline[][][] };

export function inline(text: string): Inline[] {
  const out: Inline[] = [];
  const re = /\*\*(.+?)\*\*|\*(.+?)\*/g;
  let last = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    out.push(m[1] !== undefined ? { text: m[1], bold: true } : { text: m[2]!, italic: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}
const cells = (l: string) => l.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());

export function parseMarkdown(src: string): Block[] {
  const lines = src.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    if (!line.trim()) { i++; continue; }
    const h = /^(#{1,3})\s+(.*)$/.exec(line);
    if (h) { blocks.push({ kind: "heading", level: h[1]!.length, inline: inline(h[2]!) }); i++; continue; }
    if (/^\s*[-*]\s+\[[ xX]\]\s/.test(line)) {
      const items: { line: number; done: boolean; inline: Inline[] }[] = [];
      while (i < lines.length && /^\s*[-*]\s+\[[ xX]\]\s/.test(lines[i]!)) {
        const m = /^\s*[-*]\s+\[([ xX])\]\s(.*)$/.exec(lines[i]!)!;
        items.push({ line: i, done: m[1] !== " ", inline: inline(m[2]!) });
        i++;
      }
      blocks.push({ kind: "check", items });
      continue;
    }
    if (/^\s*[-*]\s+/.test(line) || /^\s*\d+[.)]\s+/.test(line)) {
      const ordered = /^\s*\d+[.)]\s+/.test(line);
      const items: Inline[][] = [];
      while (i < lines.length && (ordered ? /^\s*\d+[.)]\s+/ : /^\s*[-*]\s+(?!\[[ xX]\]\s)/).test(lines[i]!)) {
        items.push(inline(lines[i]!.replace(/^\s*(?:[-*]|\d+[.)])\s+/, "")));
        i++;
      }
      blocks.push({ kind: "list", ordered, items });
      continue;
    }
    if (line.includes("|") && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(lines[i + 1]!)) {
      const head = cells(line).map(inline);
      i += 2;
      const rows: Inline[][][] = [];
      while (i < lines.length && lines[i]!.includes("|") && lines[i]!.trim()) { rows.push(cells(lines[i]!).map(inline)); i++; }
      blocks.push({ kind: "table", head, rows });
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i]!.trim() && !/^(#{1,3}\s|\s*[-*]\s|\s*\d+[.)]\s)/.test(lines[i]!)) { para.push(lines[i]!); i++; }
    if (!para.length) { para.push(line); i++; }
    blocks.push({ kind: "para", inline: inline(para.join(" ")) });
  }
  return blocks;
}

/** Flips one checklist line in the source text and returns the new text. */
export function toggleCheck(body: string, line: number): string {
  const lines = body.split("\n");
  const l = lines[line];
  if (l === undefined) return body;
  lines[line] = l.replace(/\[([ xX])\]/, (_m, c: string) => (c === " " ? "[x]" : "[ ]"));
  return lines.join("\n");
}
