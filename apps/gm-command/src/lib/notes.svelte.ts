/**
 * Session notes: rich text (HTML) saved on this device as you type, so they
 * are still there next time. "Save notes" also writes them to a file.
 */
import { readJson, writeJson } from "./storage";

export const NOTES_KEY = "blackbox-gm-command:session-notes";
export const NOTES_SIZE_KEY = "blackbox-gm-command:notes-font-size";
export const FONT_SIZES = [13, 15, 17, 20, 24] as const;

const escapeHtml = (text: string) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br>");

/** Notes saved by Block 01 were plain text; show them as text, never as HTML. */
export function loadNotes(): string {
  const saved = readJson<string | { html: string }>(NOTES_KEY);
  if (saved === null) return "";
  return typeof saved === "string" ? escapeHtml(saved) : (saved.html ?? "");
}

class NotesStore {
  html = $state(loadNotes());
  fontSize = $state<number>(
    (FONT_SIZES as readonly number[]).includes(readJson<number>(NOTES_SIZE_KEY) ?? 0) ? readJson<number>(NOTES_SIZE_KEY)! : 15,
  );
  savedAt = $state<Date | null>(null);

  set(html: string) {
    this.html = html;
    writeJson(NOTES_KEY, { html });
  }

  setFontSize(size: number) {
    this.fontSize = size;
    writeJson(NOTES_SIZE_KEY, size);
  }

  get plainText(): string {
    const el = document.createElement("div");
    el.innerHTML = this.html.replace(/<\/(p|div|h\d|li)>|<br\s*\/?>/gi, "$&\n");
    return (el.textContent ?? "").replace(/\n{3,}/g, "\n\n").trim();
  }

  /** Download the notes as a file (keeps bold, lists and headings). */
  saveToFile(now = new Date()): string {
    const stamp = now.toISOString().slice(0, 10);
    const name = `gm-session-notes-${stamp}.html`;
    const doc = `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><title>GM session notes ${stamp}</title>\n<style>body{font:${this.fontSize}px/1.5 system-ui,sans-serif;max-width:46rem;margin:2rem auto;padding:0 1rem;color:#222}</style></head>\n<body>\n${this.html}\n</body></html>\n`;
    const url = URL.createObjectURL(new Blob([doc], { type: "text/html;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    this.savedAt = now;
    return name;
  }
}

export const notes = new NotesStore();
