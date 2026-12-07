import { resolveEra, type OsEra, type ResolvedEra } from "@blackbox/synchronization";
import { activeToken, addProfile, cachedView, listProfiles, pendingRequests, removeProfile, setActive, type CachedView, type Profile, type Store } from "./profiles";
import { dropSubmission, loadSubmissions, queueApplication, queueMessage, queueSubmission, syncSubmissions, type Submission } from "./submit";
import { activeCharacter, adoptLegacy, dataScope, linkCharacter, linkedToken, pruneLinks, setActiveCharacter, tokenOwner, unlinkCharacter, type RosterItem } from "./identity";
import { idbBlobs, type BlobStore } from "./blobs";
import { downloadAssets } from "./assets";
import { diffView } from "./viewNotices";
import { toasts } from "./toast.svelte";
import { nav } from "./nav.svelte";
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
type FetchFn = (url: string, init?: { method?: string; body?: string; headers?: Record<string, string>; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown>; blob?(): Promise<Blob> }>;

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
  /** Shared files this phone still has to download (they need GM Command to be reachable). */
  filesMissing = $state(0);
  /** Counts finished downloads, so a screen showing shared files looks again for ones that just arrived. */
  filesTick = $state(0);
  /** The era of the character sheet made on this device, if any (Era Selection: standalone uses the sheet's era). */
  sheetEra = $state<OsEra>("core");
  /** The characters on this device. Each one is a profile; the active one decides what the whole app shows. */
  roster = $state<RosterItem[]>([]);
  characterId = $state("");

  constructor(readonly store: Store = safeStore(), private fetchFn: FetchFn | null = typeof fetch === "function" ? (fetch.bind(globalThis) as FetchFn) : null, readonly blobs: BlobStore = idbBlobs()) {
    this.prefs = loadPrefs(store);
    this.refresh();
    if (typeof document !== "undefined") applyPrefs(document.documentElement, this.prefs);
  }

  refresh() {
    this.profiles = listProfiles(this.store);
    this.characterId = activeCharacter(this.store, this.roster);
    // With characters on the phone, the active character's own link (if any) is the active profile. With none, an
    // older link-only profile still works exactly as before.
    this.active = this.roster.length ? this.linkFor(this.characterId) : activeToken(this.store);
    if (this.roster.length && this.active) setActive(this.store, this.active);
    this.view = this.active ? cachedView(this.store, this.active) : null;
    this.pending = this.active ? pendingRequests(this.store, this.active) : 0;
    this.submissions = this.active ? loadSubmissions(this.store, this.active) : [];
    if (!this.active) { this.link = "none"; this.lastSync = ""; }
    adoptLegacy(this.store, this.scope, ["device", this.active]);
  }
  private linkFor(charId: string): string {
    const t = linkedToken(this.store, charId);
    return this.profiles.some((p) => p.token === t) ? t : "";
  }
  get character(): RosterItem | undefined { return this.roster.find((r) => r.id === this.characterId); }
  /** Where this character's notes and contacts are kept. */
  get scope(): string { return dataScope(this.characterId, this.active); }
  /** Called by the shell whenever the characters on the device change. */
  setRoster(list: RosterItem[]) {
    this.roster = list;
    pruneLinks(this.store, list.map((r) => r.id), listProfiles(this.store).map((p) => p.token));
    // A link GM Command issued for a sheet this phone already holds belongs to that sheet (same character id).
    for (const p of listProfiles(this.store)) {
      if (tokenOwner(this.store, p.token)) continue;
      const id = cachedView(this.store, p.token)?.characterId;
      if (id && list.some((r) => r.id === id) && !linkedToken(this.store, id)) this.attach(id, p.token);
    }
    this.refresh();
  }
  /** Make this character the active profile. */
  selectCharacter(id: string) {
    if (!this.roster.some((r) => r.id === id) || id === this.characterId) return;
    setActiveCharacter(this.store, id);
    const before = this.active;
    this.refresh();
    if (this.active !== before) { this.link = this.active ? "offline" : "none"; void this.poll(); }
  }
  /** Links of the profiles that are not attached to any character (made before the character was the profile). */
  get looseProfiles(): Profile[] { return this.profiles.filter((p) => !tokenOwner(this.store, p.token)); }
  linkOf(charId: string): Profile | undefined { const t = linkedToken(this.store, charId); return this.profiles.find((p) => p.token === t); }
  /** Attach an existing link to a character. */
  attach(charId: string, token: string): string {
    const err = linkCharacter(this.store, charId, token);
    if (!err) adoptLegacy(this.store, charId, [token]);
    this.refresh();
    return err;
  }
  /** Disconnect from GM Command: removes the link and what the finance page kept for it. The character and its notes stay. */
  disconnect(charId: string) {
    const t = linkedToken(this.store, charId);
    unlinkCharacter(this.store, charId);
    if (t) removeProfile(this.store, t);
    this.refresh();
  }

  get profile(): Profile | undefined { return this.profiles.find((p) => p.token === this.active); }

  /** Era shown by the OS for the active profile (ERA-SELECTION.md). Never converts a sheet. */
  get era(): ResolvedEra {
    const last = this.view?.sync?.era as OsEra | undefined;
    return resolveEra({ sheetEra: this.sheetEra, lastConfirmedEra: last }, { connected: this.link === "connected", gmEra: last });
  }

  /** Add a GM link. With a character active it attaches to that character; otherwise it stays a link-only profile. */
  add(link: string, address = ""): string {
    const before = new Set(listProfiles(this.store).map((p) => p.token));
    const err = addProfile(this.store, link, address);
    if (err) return err;
    const added = activeToken(this.store);
    const target = this.characterId;
    if (target && added) {
      const had = linkedToken(this.store, target);
      const e = linkCharacter(this.store, target, added);
      if (e) {
        // Do not leave a stray profile behind when the link belongs to another character.
        if (!before.has(added)) removeProfile(this.store, added);
        this.refresh();
        return e;
      }
      void had; // a replaced link stays in the list as a loose profile: nothing is deleted
      adoptLegacy(this.store, target, [added]);
    }
    this.refresh();
    void this.poll();
    return "";
  }
  /** Older link-only profiles (no character on the phone): switch between them as before. */
  switchTo(token: string) { setActive(this.store, token); this.link = "offline"; this.refresh(); void this.poll(); }
  remove(token: string) {
    const owner = tokenOwner(this.store, token);
    if (owner) unlinkCharacter(this.store, owner);
    removeProfile(this.store, token);
    this.refresh();
  }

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
  /** Apply for a job on the board. The request waits on this device with a stable id and goes out when GM Command is reachable. */
  apply(job: { id: string; title: string }, note: string): string {
    if (!this.profile) return "Link this character to GM Command first.";
    const err = queueApplication(this.store, this.profile.token, this.view, job, note);
    this.refresh();
    if (!err) void this.sync();
    return err;
  }
  /** Send a message. It waits on this device with a stable id and goes out when GM Command is reachable. */
  sendMail(m: { to: string; subject: string; body: string; replyTo?: string; attachments?: { name: string; mime: string; size: number; data: string }[] }): string {
    if (!this.profile) return "Link this character to GM Command first.";
    const err = queueMessage(this.store, this.profile.token, this.view, { ...m, fromName: this.character?.name ?? "" });
    this.refresh();
    if (!err) void this.sync();
    return err;
  }
  dropRequest(id: string) { if (this.profile) { dropSubmission(this.store, this.profile.token, id); this.refresh(); } }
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
      for (const n of diffView(this.view, v)) toasts.push(n.title, n.text, n.section ? () => nav.open(n.section!) : undefined);
      this.view = v;
      this.link = "connected";
      this.lastSync = new Date().toISOString();
      try { this.store.setItem("bb-os-state:" + p.token, JSON.stringify(v)); } catch { /* cache is optional */ }
      await this.sync();
      this.filesMissing = await downloadAssets(this.fetchFn, p.base, p.token, [...(v.evidence ?? []), ...(v.maps ?? []), ...(v.mail ?? []).map((m) => ({ assets: m.attachments ?? [] }))], this.blobs);
      this.filesTick++;
    } catch {
      if (p.token === this.active) this.link = "offline";
    }
  }
}
