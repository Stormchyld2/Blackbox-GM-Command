import type { Store } from "./profiles";

export interface Prefs {
  theme: "dark" | "light";
  textSize: "small" | "medium" | "large";
  reducedMotion: boolean;
}
export const DEFAULT_PREFS: Prefs = { theme: "dark", textSize: "medium", reducedMotion: false };
export const KEY_PREFS = "bb-os-prefs";

export function loadPrefs(store: Store): Prefs {
  try {
    const raw = JSON.parse(store.getItem(KEY_PREFS) ?? "{}") as Partial<Prefs>;
    return {
      theme: raw.theme === "light" ? "light" : "dark",
      textSize: raw.textSize === "small" || raw.textSize === "large" ? raw.textSize : "medium",
      reducedMotion: raw.reducedMotion === true,
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function savePrefs(store: Store, p: Prefs): boolean {
  try { store.setItem(KEY_PREFS, JSON.stringify(p)); return true; } catch { return false; }
}

const SIZE: Record<Prefs["textSize"], string> = { small: "14px", medium: "16px", large: "19px" };
export function applyPrefs(root: HTMLElement, p: Prefs) {
  root.dataset.theme = p.theme;
  root.dataset.motion = p.reducedMotion ? "reduced" : "full";
  root.style.fontSize = SIZE[p.textSize];
}
