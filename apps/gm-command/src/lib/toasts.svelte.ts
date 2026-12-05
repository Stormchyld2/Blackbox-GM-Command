/**
 * In-app notifications. The preferred way to tell the GM that something
 * happened (saved, backed up, failed, sent). Toasts stack top-right, dismiss
 * themselves and never block the table. Persistent problems that need a
 * decision (for example "Not saved") should also keep an inline control.
 */
export type ToastKind = "info" | "success" | "error";

export interface Toast {
  id: number;
  title: string;
  text: string;
  kind: ToastKind;
  timeout: number;
}

export const DEFAULT_TIMEOUT_MS = 5000;
export const ERROR_TIMEOUT_MS = 9000;
export const MAX_TOASTS = 5;

class Toasts {
  list = $state<Toast[]>([]);
  private next = 1;

  /** Show a toast and return its id. timeout 0 keeps it until dismissed. */
  push(title: string, text = "", kind: ToastKind = "info", timeout?: number): number {
    const id = this.next++;
    const t: Toast = { id, title, text, kind, timeout: timeout ?? (kind === "error" ? ERROR_TIMEOUT_MS : DEFAULT_TIMEOUT_MS) };
    this.list = [...this.list, t].slice(-MAX_TOASTS);
    return id;
  }
  success(title: string, text = "") { return this.push(title, text, "success"); }
  info(title: string, text = "") { return this.push(title, text, "info"); }
  error(title: string, text = "") { return this.push(title, text, "error"); }
  dismiss(id: number) { this.list = this.list.filter(t => t.id !== id); }
  clear() { this.list = []; }
}

export const toasts = new Toasts();
