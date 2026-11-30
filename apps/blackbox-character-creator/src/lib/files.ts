/** File saving in one place, so a phone build can swap this for the share sheet later. The file format lives in the shared sheet package. */
export { FILE_FORMAT, FILE_VERSION, characterFile, fileName } from "@blackbox/sheet-ui";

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
