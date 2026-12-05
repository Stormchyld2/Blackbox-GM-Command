/** Small toast stack for Blackbox OS (same look as GM Command). Local only, no network. */
export interface Toast { id: number; title: string; text: string; onClick?: () => void }
export const TOAST_MS = 6000;
export const MAX_TOASTS = 4;

class Toasts {
  list = $state<Toast[]>([]);
  private next = 1;
  push(title: string, text = "", onClick?: () => void) {
    const id = this.next++;
    this.list = [...this.list, { id, title, text, onClick }].slice(-MAX_TOASTS);
    return id;
  }
  dismiss(id: number) { this.list = this.list.filter((t) => t.id !== id); }
  clear() { this.list = []; }
}
export const toasts = new Toasts();
