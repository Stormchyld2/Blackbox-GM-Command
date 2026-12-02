/** File saving in one place, so a phone build can swap this for the share sheet later. The file format lives in the shared sheet package. */
import { settings } from "./settings.svelte";
import { characterFile, fileName, FILE_FORMAT, FILE_VERSION, type Character } from "@blackbox/sheet-ui";
export { FILE_FORMAT, FILE_VERSION, characterFile, fileName };

/** The saved file is named after the character ("Ethan Bellerose.blackbox-character.json"); characters that cannot be named safely fall back to the old slug. */
export function characterFileName(c: Character): string {
  const clean = (t: string) => t.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "").replace(/\s+/g, " ").trim().replace(/[. ]+$/, "").slice(0, 80);
  let name = clean(c.name);
  if (name && settings.fileNames === "name-occupation" && clean(c.occupation)) name = `${name} - ${clean(c.occupation)}`;
  else if (name && settings.fileNames === "name-date") name = `${name} (${new Date().toISOString().slice(0, 10)})`;
  return name ? `${name}.blackbox-character.json` : fileName(c);
}

/**
 * Hand a text file to the user. On a phone the system share sheet is used where the
 * webview offers it, so the player can send the file to the GM; otherwise (desktop,
 * browsers) it is a download.
 */
export async function saveTextFile(name: string, text: string): Promise<"shared" | "downloaded"> {
  try {
    const file = new File([text], name, { type: "application/json" });
    if (typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: name });
      return "shared";
    }
  } catch (e) {
    // The person closing the share sheet is not an error; any other failure falls back to a download.
    if (e instanceof DOMException && e.name === "AbortError") return "shared";
  }
  downloadTextFile(name, text);
  return "downloaded";
}

export function downloadTextFile(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Save through the system file dialog where the webview has one (Windows WebView2 and Chromium do), so the person
 * chooses the folder; otherwise fall back to the share sheet or a download. Resolves to "cancelled" when the dialog is closed.
 */
export async function saveWithPicker(name: string, text: string): Promise<"saved" | "shared" | "downloaded" | "cancelled"> {
  const w = window as unknown as { showSaveFilePicker?: (o: unknown) => Promise<{ createWritable: () => Promise<{ write: (t: string) => Promise<void>; close: () => Promise<void> }> }> };
  if (typeof w.showSaveFilePicker === "function") {
    try {
      const handle = await w.showSaveFilePicker({ suggestedName: name, types: [{ description: "Blackbox character file", accept: { "application/json": [".json"] } }] });
      const out = await handle.createWritable();
      await out.write(text);
      await out.close();
      return "saved";
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return "cancelled";
      // Any other failure falls through to the download.
    }
  }
  return saveTextFile(name, text);
}
