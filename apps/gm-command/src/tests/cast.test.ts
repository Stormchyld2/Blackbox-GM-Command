import { beforeEach, vi, describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import App from "../App.svelte";
import CastView from "../components/CastView.svelte";
import { campaign } from "../lib/campaign.svelte";
import { addImage } from "../lib/handoutImages";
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

  it("marks a handout revealed when one of its images is cast", async () => {
    campaign.replace(null);
    const added = await addImage(png());
    if ("error" in added) throw new Error(added.error);
    campaign.add("handouts", { title: "Harbour map", images: added.id });
    const id = campaign.value.handouts[0].id;
    expect(campaign.value.handouts[0].revealed).toBeFalsy();
    render(App);
    await fireEvent.click(screen.getByTestId("open-cast"));
    await fireEvent.click(await screen.findByTestId("cast-pick"));
    await waitFor(() => expect(campaign.value.handouts.find((h) => h.id === id)?.revealed).toBe(true));
    expect(campaign.value.handouts[0].revealedAt).toBeTruthy();
  });

  it("finds DLNA TVs and pushes each shown image to the chosen one", async () => {
    const calls: [string, unknown][] = [];
    const invoke = vi.fn(async (cmd: string, args?: unknown) => {
      calls.push([cmd, args]);
      if (cmd === "dlna_discover") return [{ id: "uuid:tv", name: "Living Room TV" }];
      if (cmd === "lan_cast_start") return { urls: ["http://192.168.1.2:8787/?k=a"] };
      return undefined;
    });
    vi.stubGlobal("__TAURI_INTERNALS__", { invoke });
    try {
      cast.lanOn = false;
      await cast.findTvs();
      expect(cast.tvs).toEqual([{ id: "uuid:tv", name: "Living Room TV" }]);
      await cast.useTv("uuid:tv");
      expect(cast.lanOn).toBe(true); // choosing a TV starts Wi-Fi sharing
      await cast.showBlob("map.png", png());
      expect(calls.some(([c, a]) => c === "dlna_push" && (a as { id: string }).id === "uuid:tv")).toBe(true);
      cast.blank();
      await waitFor(() => expect(calls.some(([c]) => c === "dlna_stop")).toBe(true));
      await cast.stopLan();
      expect(cast.tvId).toBeNull();
    } finally {
      vi.unstubAllGlobals();
      vi.stubGlobal("BroadcastChannel", FakeChannel);
      cast.lanOn = false;
      cast.tvs = [];
      cast.tvId = null;
    }
  });
});
