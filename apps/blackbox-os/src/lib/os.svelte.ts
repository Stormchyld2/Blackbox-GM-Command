import { resolveEra, type OsEra, type ResolvedEra } from "@blackbox/synchronization";
import { activeToken, addProfile, cachedView, listProfiles, pendingRequests, removeProfile, setActive, type CachedView, type Profile, type Store } from "./profiles";
import { loadSubmissions, queueSubmission, syncSubmissions, type Submission } from "./submit";
import { applyPrefs, loadPrefs, savePrefs, type Prefs } from "./prefs";

/** localStorage where it exists, memory where it does not (private windows, blocked storage). */
export function safeStore(): Store & { length: number; key(i: number): string | null } {
  try {
    const t = "bb-os-test";
    localStorage.setItem(t, "1");
    localStorage.removeItem(t);
    return localStorage;
  } catch {
    const m = new Map<string, string>();
    return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k), get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null };
  }
}

export type Link = "none" | "connected" | "offline";
type FetchFn = (url: string, init?: { method?: string; body?: string; headers?: Record<string, string>; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

/** Shared state of the shell: profiles, connection to GM Command, preferences, effective era. */
export class OsState {
  profiles = $state<Profile[]>([]);
  active = $state("");
  link = $state<Link>("none");
  lastSync = $state("");
  view = $state<CachedView | null>(null);
  pending = $state(0);
  prefs = $state<Prefs>({ theme: "dark", textSize: "medium", reducedMotion: false });
  saveError = $state("");
  submissions = $state<Submission[]>([]);
  /** A short confirmation shown on the home screen (for example after saving a character). */
  notice = $state("");
  /** The era of the character sheet made on this device, if any (Era Selection: standalone uses the sheet's era). */
  sheetEra = $state<OsEra>("core");

  constructor(readonly store: Store = safeStore(), private fetchFn: FetchFn | null = typeof fetch === "function" ? (fetch.bind(globalThis) as FetchFn) : null) {
    this.prefs = loadPrefs(store);
    this.refresh();
    if (typeof document !== "undefined") applyPrefs(document.documentElement, this.prefs);
  }

  refresh() {
    this.profiles = listProfiles(this.store);
    this.active = activeToken(this.store);
    this.view = this.active ? cachedView(this.store, this.active) : null;
    this.pending = this.active ? pendingRequests(this.store, this.active) : 0;
    this.submissions = this.active ? loadSubmissions(this.store, this.active) : [];
    if (!this.active) { this.link = "none"; this.lastSync = ""; }
  }

  get profile(): Profile | undefined { return this.profiles.find((p) => p.token === this.active); }

  /** Era shown by the OS for the active profile (ERA-SELECTION.md). Never converts a sheet. */
  get era(): ResolvedEra {
    const last = this.view?.sync?.era as OsEra | undefined;
    return resolveEra({ sheetEra: this.sheetEra, lastConfirmedEra: last }, { connected: this.link === "connected", gmEra: last });
  }

  add(link: string, address = ""): string {
    const err = addProfile(this.store, link, address);
    this.refresh();
    if (!err) void this.poll();
    return err;
  }
  switchTo(token: string) { setActive(this.store, token); this.link = "offline"; this.refresh(); void this.poll(); }
  remove(token: string) { removeProfile(this.store, token); this.refresh(); }

  setPrefs(patch: Partial<Prefs>) {
    this.prefs = { ...this.prefs, ...patch };
    this.saveError = savePrefs(this.store, this.prefs) ? "" : "This device could not save your preferences.";
    if (typeof document !== "undefined") applyPrefs(document.documentElement, this.prefs);
  }

  /** Queue a character made on this device for the GM and try to send it now. Returns what went wrong, or "". */
  sendCharacter(c: { id: string; name: string; version: number }): string {
    if (!this.profile) return "Add a profile first.";
    const err = queueSubmission(this.store, this.profile.token, this.view, c);
    this.refresh();
    if (!err) void this.sync();
    return err;
  }
  private async sync() {
    const p = this.profile;
    if (!p || !this.fetchFn) return;
    const post = this.fetchFn as unknown as Parameters<typeof syncSubmissions>[4];
    const acks = ((this.view as { acks?: { id: string; status: string; message: string }[] } | null)?.acks) ?? [];
    this.submissions = await syncSubmissions(this.store, p.token, p.base, acks, post);
  }

  /** Ask GM Command for the confirmed view. Offline or a refused key only changes the status; nothing is lost. */
  async poll(): Promise<void> {
    const p = this.profile;
    if (!p || !this.fetchFn) return;
    try {
      const ctl = typeof AbortController === "function" ? new AbortController() : null;
      const timer = ctl ? setTimeout(() => ctl.abort(), 4000) : null;
      const res = await this.fetchFn(p.base.replace(/\/+$/, "") + "/api/state", { headers: { Authorization: "Bearer " + p.token }, signal: ctl?.signal });
      if (timer) clearTimeout(timer);
      if (p.token !== this.active) return;
      if (!res.ok) { this.link = "offline"; return; }
      const v = (await res.json()) as CachedView;
      this.view = v;
      this.link = "connected";
      this.lastSync = new Date().toISOString();
      try { this.store.setItem("bb-os-state:" + p.token, JSON.stringify(v)); } catch { /* cache is optional */ }
      await this.sync();
    } catch {
      if (p.token === this.active) this.link = "offline";
    }
  }
}
