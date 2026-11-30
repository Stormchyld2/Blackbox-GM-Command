/**
 * Casting: show one image on a second display (a TV or projector on HDMI, or a
 * wireless display Windows treats as an extra monitor). The cast window is a
 * second window of this same app (`?cast=1`), so it works fully offline and
 * shares the app's origin. The GM window sends it only what the GM chose to
 * show; nothing GM-only is ever in the cast window (GUARDRAILS 6, 7).
 * Design: docs/design/CASTING-PLAN.md.
 */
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

type Invoke = <T>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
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
  private channel: BroadcastChannel | null = null;
  private last: { name: string; blob: Blob } | null = null;

  /** Start listening for the cast window announcing itself. */
  listen() {
    this.channel ??= open();
    if (!this.channel) return;
    this.channel.onmessage = (e: MessageEvent<CastMessage>) => {
      if (e.data.type === "hello") {
        this.windowOpen = true;
        // A fresh cast window gets whatever is currently shown.
        if (this.last && this.showing) this.send({ type: "show", name: this.last.name, blob: this.last.blob });
      } else if (e.data.type === "closed") {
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
    this.windowOpen = false;
    this.showing = null;
    this.last = null;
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
    if (!this.windowOpen) await this.openWindow();
    this.send({ type: "show", name, blob });
  }
  /** Black screen on the cast display, window stays open. */
  blank() {
    this.showing = null;
    this.send({ type: "blank" });
  }
}
export const cast = new Cast();
