import { beforeEach, vi, describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import App from "../App.svelte";
import CastView from "../components/CastView.svelte";
import { cast, CAST_CHANNEL } from "../lib/cast.svelte";
import { shortcutFor } from "../lib/shortcuts";
import { nav } from "../lib/nav.svelte";
import { ui } from "../lib/ui.svelte";

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const png = (name = "map.png") => new File([Uint8Array.from(atob(PNG), (c) => c.charCodeAt(0))], name, { type: "image/png" });

// jsdom's Blob cannot cross Node's BroadcastChannel, so use a same-process stand-in.
class FakeChannel {
  static all = new Set<FakeChannel>();
  onmessage: ((e: MessageEvent) => void) | null = null;
  constructor(public name: string) { FakeChannel.all.add(this); }
  postMessage(data: unknown) {
    for (const c of FakeChannel.all) if (c !== this && c.name === this.name) c.onmessage?.({ data } as MessageEvent);
  }
  close() { FakeChannel.all.delete(this); }
}
vi.stubGlobal("BroadcastChannel", FakeChannel);

beforeEach(() => {
  ui.closeAll();
  nav.go("campaign");
  cast.windowOpen = true; // the pop-up itself is not available in tests
  cast.showing = null;
  cast.error = "";
});

describe("casting", () => {
  it("Ctrl+Shift+W is the cast shortcut", () => {
    expect(shortcutFor(new KeyboardEvent("keydown", { key: "W", ctrlKey: true, shiftKey: true }))).toBe("cast");
  });

  it("opens from the top bar and rejects non-images", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("open-cast"));
    expect(screen.getByTestId("cast-modal")).toBeTruthy();
    expect(screen.getByTestId("cast-empty")).toBeTruthy();
    await fireEvent.change(screen.getByTestId("cast-file"), { target: { files: [new File(["x"], "a.svg", { type: "image/svg+xml" })] } });
    expect(screen.getByTestId("cast-error").textContent).toMatch(/not a PNG/);
  });

  it("sends a chosen image to the cast view, and blanks it", async () => {
    render(CastView);
    const tx = new BroadcastChannel(CAST_CHANNEL);
    tx.postMessage({ type: "show", name: "map.png", blob: png() });
    await waitFor(() => expect(screen.getByTestId("cast-image").getAttribute("alt")).toBe("map.png"));
    tx.postMessage({ type: "blank" });
    await waitFor(() => expect(screen.queryByTestId("cast-image")).toBeNull());
    tx.close();
  });
});
