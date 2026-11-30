/** The character file shared by the Character Creator and GM Command, and how two copies of one character compare. */
import { normalizeCharacter, type Character } from "./characters.svelte";

export const FILE_FORMAT = "blackbox-character";
export const FILE_VERSION = 1;

export function characterFile(c: Character): string {
  return JSON.stringify({ format: FILE_FORMAT, fileVersion: FILE_VERSION, exportedAt: new Date().toISOString(), character: c }, null, 2);
}

export const fileName = (c: Character) => `${(c.name || "character").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "character"}.blackbox-character.json`;

export type ParsedFile = { ok: true; character: Character } | { ok: false; error: string };

export function parseCharacterFile(text: string): ParsedFile {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: "This is not a Blackbox character file (it is not valid JSON)." };
  }
  const f = raw as { format?: unknown; fileVersion?: unknown; character?: unknown };
  if (!f || f.format !== FILE_FORMAT) return { ok: false, error: "This is not a Blackbox character file." };
  if (typeof f.fileVersion !== "number" || f.fileVersion > FILE_VERSION) return { ok: false, error: "This file was made by a newer version of the app; update the app to open it." };
  if (!f.character || typeof f.character !== "object" || typeof (f.character as { id?: unknown }).id !== "string") return { ok: false, error: "The file has no character in it." };
  return { ok: true, character: normalizeCharacter(f.character) };
}

export type Comparison = "new" | "identical" | "incoming-newer" | "local-newer" | "diverged";

/** How an imported copy relates to the one already on this device. The caller must ask before replacing anything. */
export function compareCopies(local: Character | undefined, incoming: Character): Comparison {
  if (!local) return "new";
  if (incoming.version === local.version && incoming.updatedAt === local.updatedAt) return "identical";
  if (incoming.version > local.version) return "incoming-newer";
  if (incoming.version < local.version) return "local-newer";
  return "diverged";
}
