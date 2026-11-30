/** File saving in one place, so a phone build can swap this for the share sheet later. */
import type { Character } from "@blackbox/sheet-ui";

export const FILE_FORMAT = "blackbox-character";
export const FILE_VERSION = 1;

export function characterFile(c: Character): string {
  return JSON.stringify({ format: FILE_FORMAT, fileVersion: FILE_VERSION, exportedAt: new Date().toISOString(), character: c }, null, 2);
}

export const fileName = (c: Character) => `${(c.name || "character").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "character"}.blackbox-character.json`;

/** Hand a text file to the user (desktop and browser: a download). */
export function saveTextFile(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
