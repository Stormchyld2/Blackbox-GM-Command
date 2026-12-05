/**
 * Blackbox OS companion link, GM side (Cindrix Financial CF-04). The desktop app serves the player page on the Wi-Fi; this
 * module is the only thing that touches the ledger on its behalf. Every 2 seconds it drains the requests players sent,
 * applies each through the same persist-first path as the GM's own actions, then publishes a privacy-filtered view per
 * character. Players only ever see what was confirmed here. Off until the GM turns it on.
 */
import { applyRequest, grantedAssets, playerContacts, playerClues, playerEvidence, playerMail, playerMaps, playerMissions, playerView, type Envelope, type MissionItem } from "@blackbox/engines";
import { era, ledger, pcRows, runFinance } from "./finance.svelte";
import { product } from "./market.svelte";
import { market } from "@blackbox/rules";
import { RevisionCounter, stampView } from "@blackbox/synchronization";
import { campaign } from "./campaign.svelte";
import { playerSheet } from "@blackbox/sheet-ui";
import { characters } from "./characters.svelte";
import { playerCombat } from "./playerCombat";
import { prepareFogged, prepareImages, revealedImageIds } from "./sharing.svelte";
import { maps } from "./maps.svelte";
import { deliverFromPlayer, mailList, prepareIncomingMail } from "./mail.svelte";
import { jobOpen, missionItems, weeklyJobs } from "./missions.svelte";

type Invoke = <T>(cmd: string, args?: unknown) => Promise<T>;
const tauriInvoke = (): Invoke | null => (globalThis as { __TAURI_INTERNALS__?: { invoke?: Invoke } }).__TAURI_INTERNALS__?.invoke ?? null;
const TOKENS_KEY = "blackbox-gm-command:companion-tokens";
const newToken = () => { const a = new Uint8Array(12); crypto.getRandomValues(a); return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join(""); };

class Companion {
  on = $state(false);
  urls = $state<string[]>([]);
  error = $state("");
  applied = $state(0);
  /** character id -> access token */
  tokens = $state<Record<string, string>>({});
  private timer: ReturnType<typeof setInterval> | null = null;
  private last = "";
  /** What each character was last granted, so files are re-sent only when the set changes. */
  private assetSig: Record<string, string> = {};
  private busy = false;
  /** New each time the GM turns sharing on, so a player device can tell a restarted session from a stale cache. */
  private revisions = new RevisionCounter();

  constructor() { try { this.tokens = JSON.parse(localStorage.getItem(TOKENS_KEY) ?? "{}"); } catch { this.tokens = {}; } }

  private persist() { try { localStorage.setItem(TOKENS_KEY, JSON.stringify(this.tokens)); } catch { /* tokens just regenerate next time */ } }
  /** A token for every player character that has none yet. */
  private ensureTokens() {
    const next = { ...this.tokens };
    for (const r of pcRows()) if (!next[r.id]) next[r.id] = newToken();
    if (Object.keys(next).length !== Object.keys(this.tokens).length) { this.tokens = next; this.persist(); }
  }
  /** Revoke a character's link at once and issue a new one. */
  async regenerate(characterId: string) {
    this.tokens = { ...this.tokens, [characterId]: newToken() };
    this.persist();
    this.last = "";
    await this.tick();
  }
  link(characterId: string): string { const base = this.urls[0] ?? ""; return base && this.tokens[characterId] ? `${base}?t=${this.tokens[characterId]}` : ""; }

  async start() {
    const invoke = tauriInvoke();
    if (!invoke) { this.error = "The player companion is part of the desktop app."; return; }
    try {
      const info = await invoke<{ urls: string[] }>("companion_start");
      this.urls = info.urls;
      this.on = true;
      this.error = info.urls.length ? "" : "Could not find this PC's Wi-Fi address.";
      this.last = "";
      await invoke("companion_catalogue", { json: JSON.stringify(market.products.map((p) => ({ id: p.id, name: p.name, retailer: p.retailer, priceCents: p.priceCents, department: p.department }))) });
      await this.tick();
      this.timer ??= setInterval(() => void this.tick(), 2000);
    } catch (e) { this.error = String(e); }
  }
  async stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    await tauriInvoke()?.("companion_stop").catch(() => {});
    this.on = false; this.urls = []; this.last = ""; this.assetSig = {}; this.revisions = new RevisionCounter();
  }

  /** Apply what players sent, then publish. Safe to call at any time; overlapping calls are skipped. */
  async tick() {
    const invoke = tauriInvoke();
    if (!invoke || this.busy) return;
    this.busy = true;
    try {
      this.ensureTokens();
      weeklyJobs();
      const items = await invoke<{ authenticated: string; envelope: Envelope }[]>("companion_take");
      for (const item of items) {
        await prepareIncomingMail(item.envelope);
        const r = runFinance((l) => ({ ok: true as const, ledger: applyRequest(l, product, item.envelope, { authenticated: item.authenticated, era: era(), jobOpen, deliver: deliverFromPlayer }).ledger, notes: [] }));
        // A failed save changes nothing; the player app still holds the request and sends it again.
        if (r.ok) this.applied++; else this.error = r.error;
      }
      const l = ledger();
      const jobs: MissionItem[] = missionItems();
      const prepared = await prepareImages(revealedImageIds());
      await prepareFogged(prepared);
      const handouts = $state.snapshot(campaign.value.handouts) as never[];
      const npcs = $state.snapshot(campaign.value.npcs) as never[];
      const clueRows = $state.snapshot(campaign.value.clues) as never[];
      const mail = mailList();
      const names = Object.fromEntries(pcRows().map((r) => [r.id, r.name]));
      const tokens: Record<string, string> = {}, views: Record<string, string> = {};
      for (const r of pcRows()) {
        if (!l.profiles[r.id] || !this.tokens[r.id]) continue;
        tokens[this.tokens[r.id]] = r.id;
        // The revision follows the view's own content, so the clock stamp never causes a bump by itself.
        // The linked sheet goes through an allow-list (never GM notes, approvals or campaign rules).
        const sheet = characters.list.find((c) => c.partyId === r.id);
        const evidence = playerEvidence(handouts, r.id, r.name, (id) => prepared.get(id)?.ref);
        // Grant the files first, so the manifest is ready by the time the view that mentions them is published.
        const sharedMaps = playerMaps($state.snapshot(maps.list) as never, r.id, r.name, (id) => prepared.get(id)?.ref);
        const myMail = playerMail(mail, r.id, (id) => names[id] ?? "", (id) => prepared.get(id)?.ref);
        const granted = grantedAssets([...evidence, ...sharedMaps, ...myMail.map((m) => ({ assets: m.attachments }))]);
        const sig = granted.map((a) => a.id).join(",");
        if (this.assetSig[r.id] !== sig) {
          const byId = new Map([...prepared.values()].map((p) => [p.ref.id, p]));
          await invoke("companion_publish_assets", { character: r.id, files: granted.map((a) => [a.id, a.mime, byId.get(a.id)!.base64]) });
          this.assetSig[r.id] = sig;
        }
        const view = { ...playerView(l, r.id, era(), names), character: sheet ? playerSheet(sheet) : null, missions: playerMissions(jobs, l, r.id, r.name), evidence, contacts: playerContacts(npcs, r.id, r.name), clues: playerClues(clueRows, r.id, r.name), mail: myMail, maps: sharedMaps, combat: playerCombat($state.snapshot(campaign.value.encounters) as never, r.name), mailTo: pcRows().filter((p) => p.id !== r.id).map((p) => ({ id: p.id, name: p.name })) };
        const revision = this.revisions.next(r.id, JSON.stringify(view));
        views[r.id] = JSON.stringify(stampView(view, { era: era(), day: campaign.value.calendar.day, revision, epoch: this.revisions.epoch }));
      }
      const sig = JSON.stringify([tokens, views]);
      if (sig !== this.last) { await invoke("companion_publish", { tokens, views }); this.last = sig; }
    } catch (e) { this.error = String(e); } finally { this.busy = false; }
  }
}
export const companion = new Companion();
