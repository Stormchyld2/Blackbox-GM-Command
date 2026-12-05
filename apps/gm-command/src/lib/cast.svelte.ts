/**
 * Casting: show one image on a second display (a TV or projector on HDMI, or a
 * wireless display Windows treats as an extra monitor). The cast window is a
 * second window of this same app (`?cast=1`), so it works fully offline and
 * shares the app's origin. The GM window sends it only what the GM chose to
 * show; nothing GM-only is ever in the cast window (GUARDRAILS 6, 7).
 * Design: docs/design/CASTING-PLAN.md.
 */
import { toasts } from "./toasts.svelte";
import { imageBlob } from "./handoutImages";

export const CAST_CHANNEL = "blackbox-gm-command:cast";
export const CAST_LABEL = "cast";

export type CastMessage =
  | { type: "show"; name: string; blob: Blob }
  | { type: "blank" }
  | { type: "hello" }
  | { type: "closed" };

export interface MonitorInfo {
  index: number;
  name: string;
  width: number;
  height: number;
  primary: boolean;
}

type Invoke = <T>(cmd: string, args?: unknown, options?: { headers?: Record<string, string> }) => Promise<T>;
const tauriInvoke = (): Invoke | null => {
  const internals = (globalThis as { __TAURI_INTERNALS__?: { invoke?: Invoke } }).__TAURI_INTERNALS__;
  return internals?.invoke ?? null;
};
export const isDesktop = () => tauriInvoke() !== null;
export const isCastWindow = () => typeof location !== "undefined" && new URLSearchParams(location.search).get("cast") === "1";

const open = () => (typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(CAST_CHANNEL));

class Cast {
  /** What the cast display is showing now: an image name, or null when blank. */
  showing = $state<string | null>(null);
  windowOpen = $state(false);
  monitors = $state<MonitorInfo[]>([]);
  monitor = $state<number | null>(null);
  error = $state("");
  /** Addresses a TV or tablet on the same Wi-Fi can open, while the LAN page is on. */
  lanUrls = $state<string[]>([]);
  lanOn = $state(false);
  /** TVs found on the Wi-Fi that accept pushed images (DLNA / UPnP). */
  tvs = $state<{ id: string; name: string }[]>([]);
  tvId = $state<string | null>(null);
  tvSearching = $state(false);
  tvSearched = $state(false);
  private channel: BroadcastChannel | null = null;
  private last: { name: string; blob: Blob } | null = null;

  /** Start listening for the cast window announcing itself. */
  listen() {
    this.channel ??= open();
    if (!this.channel) return;
    this.channel.onmessage = (e: MessageEvent<CastMessage>) => {
      if (e.data.type === "hello") {
        if (!this.windowOpen) toasts.success("Cast window connected", "The table display is ready.");
        this.windowOpen = true;
        // A fresh cast window gets whatever is currently shown.
        if (this.last && this.showing) this.send({ type: "show", name: this.last.name, blob: this.last.blob });
      } else if (e.data.type === "closed") {
        if (this.windowOpen) toasts.info("Casting stopped", "The cast window was closed.");
        this.windowOpen = false;
      }
    };
  }
  stop() {
    this.channel?.close();
    this.channel = null;
  }
  private send(m: CastMessage) {
    this.channel ??= open();
    this.channel?.postMessage(m);
  }

  async refreshMonitors() {
    const invoke = tauriInvoke();
    if (!invoke) return;
    try {
      this.monitors = await invoke<MonitorInfo[]>("list_monitors");
      if (this.monitor === null || !this.monitors.some((m) => m.index === this.monitor)) {
        // Default to the first monitor that is not the primary one: the TV.
        this.monitor = (this.monitors.find((m) => !m.primary) ?? this.monitors[0])?.index ?? null;
      }
    } catch {
      this.monitors = [];
    }
  }

  async openWindow() {
    this.error = "";
    const invoke = tauriInvoke();
    try {
      if (invoke) await invoke("open_cast_window", { monitor: this.monitor });
      else {
        const w = window.open(`${location.pathname}?cast=1`, CAST_LABEL, "popup,width=1280,height=720");
        if (!w) throw new Error("The browser blocked the cast window. Allow pop-ups for this page.");
      }
      this.windowOpen = true;
    } catch (e) {
      this.error = e instanceof Error ? e.message : String(e);
    }
  }
  async closeWindow() {
    const invoke = tauriInvoke();
    if (invoke) await invoke("close_cast_window").catch(() => {});
    else this.send({ type: "closed" });
    if (this.windowOpen) toasts.info("Casting stopped", "The cast window was closed.");
    this.windowOpen = false;
    this.showing = null;
    this.last = null;
  }

  /** Turn the local-network cast page on (desktop app only). Off by default. */
  async startLan() {
    const invoke = tauriInvoke();
    if (!invoke) {
      this.error = "The local-network page is part of the desktop app.";
      return;
    }
    try {
      const info = await invoke<{ urls: string[] }>("lan_cast_start");
      this.lanUrls = info.urls;
      this.lanOn = true;
      toasts.success("Wi-Fi casting on", "Devices on this network can open the cast page.");
      if (this.last) await this.pushLan(this.last.blob);
    } catch (e) {
      this.error = String(e);
    }
  }
  async stopLan() {
    await this.stopTv();
    await tauriInvoke()?.("lan_cast_stop").catch(() => {});
    if (this.lanOn) toasts.info("Casting stopped", "Wi-Fi casting is off.");
    this.lanOn = false;
    this.lanUrls = [];
  }
  /** Look for DLNA / UPnP TVs on the local network (a few seconds). */
  async findTvs() {
    const invoke = tauriInvoke();
    if (!invoke) {
      this.error = "Finding TVs is part of the desktop app.";
      return;
    }
    this.error = "";
    this.tvSearching = true;
    try {
      this.tvs = await invoke<{ id: string; name: string }[]>("dlna_discover");
      if (!this.tvs.some((t) => t.id === this.tvId)) this.tvId = null;
    } catch (e) {
      this.error = String(e);
    } finally {
      this.tvSearching = false;
      this.tvSearched = true;
    }
  }
  /** Send everything shown from now on to this TV too. The TV loads each image from this PC, so Wi-Fi sharing starts with it. */
  async useTv(id: string | null) {
    if (id === null) {
      await this.stopTv();
      return;
    }
    if (!this.lanOn) await this.startLan();
    if (!this.lanOn) return;
    this.tvId = id;
    if (this.last) await this.pushTv();
  }
  private async stopTv() {
    const id = this.tvId;
    this.tvId = null;
    if (id) await tauriInvoke()?.("dlna_stop", { id }).catch(() => {});
  }
  private async pushTv() {
    const invoke = tauriInvoke();
    if (!invoke || !this.tvId) return;
    try {
      await invoke("dlna_push", { id: this.tvId });
    } catch (e) {
      this.error = String(e);
    }
  }
  private async pushLan(blob: Blob) {
    const invoke = tauriInvoke();
    if (!invoke || !this.lanOn) return;
    try {
      await invoke("lan_cast_show", new Uint8Array(await blob.arrayBuffer()), { headers: { "x-mime": blob.type } });
    } catch (e) {
      this.error = String(e);
    }
  }

  /** Show a stored handout image. Opens the cast window first if needed. */
  async showImage(id: string, name: string) {
    const blob = await imageBlob(id);
    if (!blob) {
      this.error = `${name} is missing from this device.`;
      return;
    }
    await this.showBlob(name, blob);
  }
  async showBlob(name: string, blob: Blob) {
    this.error = "";
    this.last = { name, blob };
    this.showing = name;
    await this.pushLan(blob);
    await this.pushTv();
    if (!this.windowOpen && !this.lanOn) await this.openWindow();
    if (this.windowOpen) this.send({ type: "show", name, blob });
  }
  /** Black screen on the cast display, window stays open. */
  blank() {
    this.showing = null;
    this.send({ type: "blank" });
    void tauriInvoke()
      ?.("lan_cast_blank")
      .then(() => (this.tvId ? tauriInvoke()?.("dlna_stop", { id: this.tvId }) : undefined))
      .catch(() => {});
  }
}
export const cast = new Cast();
