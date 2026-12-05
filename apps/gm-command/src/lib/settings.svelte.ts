/**
 * GM Command settings: accent, text size, keyboard shortcuts and the GM
 * Screen layout. Saved per device under blackbox-gm-command: keys.
 *
 * The layout is a list of panel ids with a visible flag, so showing, hiding
 * and reordering columns are plain list edits. Saved layouts and drag and
 * drop can build on the same list later.
 */
import { ACCENTS, type AccentId } from "@blackbox/shared-ui";
import { MODAL_IDS, PANEL_IDS } from "@blackbox/rules";
import { isEra, type EraId } from "./era";
import { isCampaignPin } from "./sections";
import { readJson, writeJson } from "./storage";

export const SETTINGS_KEY = "blackbox-gm-command:settings";

export type TextSize = "normal" | "large";

/** How long the landing highlight stays before it fades (seconds). */
export const HIGHLIGHT_CHOICES = [3, 5, 8, 10] as const;
export type HighlightSeconds = (typeof HIGHLIGHT_CHOICES)[number];

export const TOAST_CORNERS = ["top-right", "top-left", "bottom-right", "bottom-left"] as const;
export type ToastCorner = (typeof TOAST_CORNERS)[number];
/** Session timer alert marks offered in Settings, in minutes. */
export const TIMER_MARK_CHOICES = [30, 60, 90, 120, 180, 240, 300] as const;

export interface NotifySettings {
  /** Master switch. Errors always show. */
  enabled: boolean;
  corner: ToastCorner;
  /** Hold back routine toasts for 10 minutes after the last round or turn change. Errors, combat and undo still show. */
  muteInCombat: boolean;
  /** Minutes on the session timer that raise an alert. */
  timerMarks: number[];
  /** Quiet "Saved" toast, at most once every 5 minutes. */
  autosave: boolean;
  /** Remind when the last full backup is this many days old; 0 is off. */
  backupDays: number;
}

export const defaultNotify = (): NotifySettings => ({ enabled: true, corner: "top-right", muteInCombat: true, timerMarks: [60, 120, 180, 240], autosave: false, backupDays: 7 });

export function normalizeNotify(saved: unknown): NotifySettings {
  const base = defaultNotify();
  if (!saved || typeof saved !== "object") return base;
  const s = saved as Partial<NotifySettings>;
  return {
    enabled: typeof s.enabled === "boolean" ? s.enabled : base.enabled,
    corner: TOAST_CORNERS.includes(s.corner as ToastCorner) ? (s.corner as ToastCorner) : base.corner,
    muteInCombat: typeof s.muteInCombat === "boolean" ? s.muteInCombat : base.muteInCombat,
    timerMarks: Array.isArray(s.timerMarks) ? [...new Set(s.timerMarks.filter((m) => (TIMER_MARK_CHOICES as readonly number[]).includes(m)))].sort((a, b) => a - b) : base.timerMarks,
    autosave: typeof s.autosave === "boolean" ? s.autosave : base.autosave,
    backupDays: [0, 3, 7, 14, 30].includes(s.backupDays as number) ? (s.backupDays as number) : base.backupDays,
  };
}

export interface PanelSlot {
  id: string;
  visible: boolean;
}

export interface Settings {
  accent: AccentId;
  textSize: TextSize;
  highlightSeconds: HighlightSeconds;
  /** Single-key shortcuts: D dice tray, F fullscreen, [ index, ] side panel. */
  shortcuts: boolean;
  showIndex: boolean;
  showSide: boolean;
  panels: PanelSlot[];
  /** Global era (top bar). Drives era-sensitive content everywhere. */
  era: EraId;
  /** Reference modals ("npcs") and campaign sections ("c:npcs") pinned as GM Screen columns, in order. */
  pinned: string[];
  notify: NotifySettings;
}

export function defaultSettings(): Settings {
  return {
    accent: "crimson",
    textSize: "normal",
    highlightSeconds: 3,
    shortcuts: true,
    showIndex: true,
    showSide: true,
    panels: PANEL_IDS.map((id) => ({ id, visible: true })),
    era: "core",
    pinned: [],
    notify: defaultNotify(),
  };
}

/** Accept whatever was saved, keeping only known values; add new panels at the end. */
export function normalize(saved: Partial<Settings> | null): Settings {
  const base = defaultSettings();
  if (!saved || typeof saved !== "object") return base;
  const accent = ACCENTS.some((a) => a.id === saved.accent) ? (saved.accent as AccentId) : base.accent;
  const textSize = saved.textSize === "large" ? "large" : "normal";
  const highlightSeconds = (HIGHLIGHT_CHOICES as readonly number[]).includes(saved.highlightSeconds as number)
    ? (saved.highlightSeconds as HighlightSeconds)
    : base.highlightSeconds;
  const known = new Set(PANEL_IDS);
  const seen = new Set<string>();
  const panels: PanelSlot[] = [];
  for (const slot of Array.isArray(saved.panels) ? saved.panels : []) {
    if (slot && known.has(slot.id) && !seen.has(slot.id)) {
      seen.add(slot.id);
      panels.push({ id: slot.id, visible: slot.visible !== false });
    }
  }
  for (const id of PANEL_IDS) if (!seen.has(id)) panels.push({ id, visible: true });
  return {
    accent,
    textSize,
    highlightSeconds,
    shortcuts: typeof saved.shortcuts === "boolean" ? saved.shortcuts : base.shortcuts,
    showIndex: typeof saved.showIndex === "boolean" ? saved.showIndex : base.showIndex,
    showSide: typeof saved.showSide === "boolean" ? saved.showSide : base.showSide,
    panels,
    era: isEra(saved.era) ? saved.era : base.era,
    pinned: Array.isArray(saved.pinned) ? [...new Set(saved.pinned.filter((id) => MODAL_IDS.includes(id) || isCampaignPin(id)))] : [],
    notify: normalizeNotify(saved.notify),
  };
}

class SettingsStore {
  value = $state<Settings>(normalize(readJson<Partial<Settings>>(SETTINGS_KEY)));

  update(patch: Partial<Settings>) {
    this.value = { ...this.value, ...patch };
    this.save();
  }

  setPanelVisible(id: string, visible: boolean) {
    this.update({ panels: this.value.panels.map((p) => (p.id === id ? { ...p, visible } : p)) });
  }

  /** Move a panel one place left (-1) or right (+1). */
  movePanel(id: string, delta: -1 | 1) {
    const panels = [...this.value.panels];
    const from = panels.findIndex((p) => p.id === id);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= panels.length) return;
    [panels[from], panels[to]] = [panels[to], panels[from]];
    this.update({ panels });
  }

  isPinned(id: string) {
    return this.value.pinned.includes(id);
  }

  togglePinned(id: string) {
    this.update({ pinned: this.isPinned(id) ? this.value.pinned.filter((p) => p !== id) : [...this.value.pinned, id] });
  }

  resetLayout() {
    this.update({ panels: defaultSettings().panels });
  }

  reload() {
    this.value = normalize(readJson<Partial<Settings>>(SETTINGS_KEY));
  }

  private save() {
    writeJson(SETTINGS_KEY, this.value);
  }

  /** Reflect accent and text size on <html> so the CSS tokens follow. */
  apply(root: HTMLElement = document.documentElement) {
    root.dataset.accent = this.value.accent;
    root.dataset.textSize = this.value.textSize;
  }
}

export const settings = new SettingsStore();
