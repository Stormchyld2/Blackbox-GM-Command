import { untrack } from "svelte";
import { settings } from "./settings.svelte";
/**
 * In-app notifications. The preferred way to tell the GM that something
 * happened (saved, backed up, failed, sent). Toasts stack top-right, dismiss
 * themselves and never block the table. Persistent problems that need a
 * decision (for example "Not saved") should also keep an inline control.
 */
export type ToastKind = "info" | "success" | "error";

export interface ToastOptions {
  timeout?: number;
  /** A button on the toast (for example Undo). */
  action?: { label: string; run: () => void };
  /** Clicking the toast body does this (jump to the related item), then dismisses it. */
  onClick?: () => void;
  /** Shown even while routine toasts are muted for combat. */
  essential?: boolean;
  /** A toast with the same key is replaced instead of stacking. */
  key?: string;
}

export interface Toast extends Required<Pick<ToastOptions, "essential">> {
  id: number;
  title: string;
  text: string;
  kind: ToastKind;
  timeout: number;
  action?: ToastOptions["action"];
  onClick?: () => void;
  key?: string;
}

export const DEFAULT_TIMEOUT_MS = 5000;
export const ERROR_TIMEOUT_MS = 9000;
export const MAX_TOASTS = 5;

export const COMBAT_QUIET_MS = 10 * 60 * 1000;

class Toasts {
  /** When a round or turn last changed; routine toasts are muted for a while after (Settings). */
  lastCombatAt = $state(0);
  markCombat() { this.lastCombatAt = Date.now(); }
  list = $state<Toast[]>([]);
  private next = 1;

  /** Show a toast and return its id. timeout 0 keeps it until dismissed. */
  push(title: string, text = "", kind: ToastKind = "info", opts: ToastOptions | number = {}): number {
    const o: ToastOptions = typeof opts === "number" ? { timeout: opts } : opts;
    if (kind !== "error") {
      const n = untrack(() => settings.value.notify);
      if (!n.enabled) return 0;
      if (n.muteInCombat && !o.essential && Date.now() - untrack(() => this.lastCombatAt) < COMBAT_QUIET_MS) return 0;
    }
    const id = this.next++;
    const t: Toast = { id, title, text, kind, essential: !!o.essential, action: o.action, onClick: o.onClick, key: o.key, timeout: o.timeout ?? (kind === "error" ? ERROR_TIMEOUT_MS : DEFAULT_TIMEOUT_MS) };
    const current = untrack(() => this.list);
    this.list = [...current.filter((x) => !o.key || x.key !== o.key), t].slice(-MAX_TOASTS);
    return id;
  }
  success(title: string, text = "", opts: ToastOptions = {}) { return this.push(title, text, "success", opts); }
  info(title: string, text = "", opts: ToastOptions = {}) { return this.push(title, text, "info", opts); }
  error(title: string, text = "", opts: ToastOptions = {}) { return this.push(title, text, "error", opts); }
  dismissKey(key: string) { const current = untrack(() => this.list); if (current.some((t) => t.key === key)) this.list = current.filter((t) => t.key !== key); }
  dismiss(id: number) { this.list = this.list.filter(t => t.id !== id); }
  clear() { this.list = []; }
}

export const toasts = new Toasts();

/** Removals that can be undone skip the confirm prompt while the Undo toast is available (notifications on). */
export const undoReplacesConfirm = () => settings.value.notify.enabled;
