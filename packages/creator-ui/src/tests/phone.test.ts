import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import App from "../Creator.svelte";
import { characters, session, wizard } from "../lib/creator.svelte";
import { rollContext } from "../lib/rollContext.svelte";
import { saveTextFile } from "../lib/files";

beforeEach(() => {
  characters.list = [];
  characters.selectedId = "";
  session.gm = false;
  session.fix = null;
  session.view = "build";
  wizard.go("setting");
  rollContext.reset();
});
afterEach(() => vi.restoreAllMocks());

describe("phone layout", () => {
  it("labels table cells from their column headers so they can stack as cards", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("start"));
    await fireEvent.click(screen.getByTestId("step-skills"));
    await tick();
    const cell = document.querySelector("table.cards tbody tr td");
    expect(cell?.getAttribute("data-label")).toBe("Skill");
    const totalCell = document.querySelector("table.cards tbody tr td:last-child");
    expect(totalCell?.getAttribute("data-label")).toBe("Total");
  });

  it("has phone rules for touch targets, cards and the tray bottom sheet", () => {
    const theme = readFileSync(resolve(__dirname, "../theme.css"), "utf8");
    expect(theme).toContain("@media (max-width: 700px)");
    expect(theme).toContain("min-height: 44px");
    expect(theme).toContain("table.cards");
    const dock = readFileSync(resolve(__dirname, "../components/DiceDock.svelte"), "utf8");
    expect(dock).toContain("bottom sheet");
  });
});

describe("exporting a file", () => {
  it("uses the share sheet when the webview offers it", async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { canShare: () => true, share });
    expect(await saveTextFile("x.json", "{}")).toBe("shared");
    expect(share).toHaveBeenCalledOnce();
    expect(share.mock.calls[0][0].files[0].name).toBe("x.json");
  });
  it("treats closing the share sheet as done, not as an error", async () => {
    Object.assign(navigator, { canShare: () => true, share: vi.fn().mockRejectedValue(new DOMException("closed", "AbortError")) });
    expect(await saveTextFile("x.json", "{}")).toBe("shared");
  });
  it("downloads the file when sharing is not available", async () => {
    Object.assign(navigator, { canShare: undefined, share: undefined });
    const urls: string[] = [];
    URL.createObjectURL = vi.fn(() => { urls.push("blob:x"); return "blob:x"; });
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    expect(await saveTextFile("x.json", "{}")).toBe("downloaded");
    expect(click).toHaveBeenCalledOnce();
    expect(urls).toHaveLength(1);
  });
});

describe("Android build", () => {
  const flow = readFileSync(resolve(__dirname, "../../../../.github/workflows/character-creator-android.yml"), "utf8");
  it("builds this app's APK and signs it so it installs", () => {
    expect(flow).toContain("npx tauri android init");
    expect(flow).toContain("npx tauri android build --apk");
    expect(flow).toContain("apksigner");
    expect(flow).toContain("ANDROID_KEYSTORE_BASE64");
    expect(flow).toContain("--draft");
    expect(flow).not.toContain("apps/gm-command");
  });
});
