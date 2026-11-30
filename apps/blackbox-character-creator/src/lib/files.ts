/** File saving in one place, so a phone build can swap this for the share sheet later. The file format lives in the shared sheet package. */
export { FILE_FORMAT, FILE_VERSION, characterFile, fileName } from "@blackbox/sheet-ui";

/** Hand a text file to the user (desktop and browser: a download). */
export function saveTextFile(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
