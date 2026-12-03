/**
 * Blackbox OS companion, end to end: the real player page (apps/blackbox-os-web/player.html) talks to a fake of the Rust
 * LAN server (same rules: token decides the character, body is just queued), and GM Command's companion loop applies
 * requests to the real ledger. Rust's own behaviour is covered by the cargo tests in src-tauri/src/companion.rs.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { setProfile } from "@blackbox/engines";
import { campaign } from "../lib/campaign.svelte";
import { runFinance } from "../lib/finance.svelte";
import { companion } from "../lib/companion.svelte";
import { settings } from "../lib/settings.svelte";

const html = readFileSync(resolve(process.cwd(), "../blackbox-os-web/player.html"), "utf8");
const script = html.match(/<script>([\s\S]*)<\/script>/)![1];
type Player = { sync(): Promise<void>; flush(): void; submit(k: string, p: object, v?: number): string | null; state(): any; queue(): any[] };
const g = globalThis as any;
g.__BB_TEST__ = true;
new Function(script)();

/** In-memory stand-in for src-tauri/src/companion.rs. */
function fakeServer() {
  const s = { tokens: {} as Record<string, string>, views: {} as Record<string, string>, inbox: [] as any[], up: true, posts: 0 };
  const invoke = vi.fn(async (cmd: string, args?: any) => {
    if (cmd === "companion_start") return { port: 1, urls: ["http://192.168.1.5:8788/"] };
    if (cmd === "companion_take") return s.inbox.splice(0);
    if (cmd === "companion_publish") { s.tokens = args.tokens; s.views = args.views; return; }
    return undefined;
  });
  const fetch = async (url: string, init: any = {}) => {
    if (!s.up) throw new TypeError("offline");
    const t = String(init.headers?.Authorization ?? "").replace("Bearer ", "");
    const who = s.tokens[t];
    const res = (status: number, body: unknown) => ({ ok: status < 300, status, json: async () => body });
    if (!who) return res(401, { error: "unauthorized" });
    if (url.endsWith("/api/state")) return s.views[who] ? res(200, JSON.parse(s.views[who])) : res(404, {});
    s.posts++;
    s.inbox.push({ authenticated: who, envelope: JSON.parse(init.body) });
    return res(202, { queued: true });
  };
  return { s, invoke, fetch };
}

const storage = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m }; };
const money = (c: number) => g.BBPlayer.money(c);
let A = "", B = "";
let srv: ReturnType<typeof fakeServer>;

function player(characterId: string, store = storage()) {
  document.body.innerHTML = '<main id="app"><p id="sync"></p><div id="toasts"></div><div id="body"></div></main>';
  const app: Player = g.BBPlayer.start({ storage: store, document, fetch: srv.fetch, token: companion.tokens[characterId] });
  return { app, store };
}
const type = (id: string, v: string) => { (document.getElementById(id) as HTMLInputElement).value = v; };
const click = (sel: string) => (document.querySelector(sel) as HTMLElement).click();

beforeEach(async () => {
  settings.update({ era: "core" });
  campaign.replace(null);
  A = campaign.add("pcs", { name: "Ana Reyes" }) as unknown as string;
  B = campaign.add("pcs", { name: "Ben Okoye" }) as unknown as string;
  A = campaign.value.pcs[0].id; B = campaign.value.pcs[1].id;
  for (const [id, cash, bank] of [[A, 100_000, 500_000], [B, 20_000, 777_700]] as const)
    expect(runFinance((l) => setProfile(l, id, { cash, bank, netIncome: 400_000, lifestyle: 260_000, otherDebt: 0 })).ok).toBe(true);
  srv = fakeServer();
  vi.stubGlobal("__TAURI_INTERNALS__", { invoke: srv.invoke });
  await companion.start();
});
afterEach(async () => { await companion.stop(); vi.unstubAllGlobals(); });

describe("Blackbox OS companion", () => {
  it("gives each character a link and shows only that character's own figures", async () => {
    expect(companion.link(A)).toMatch(/^http:\/\/192\.168\.1\.5:8788\/\?t=[0-9a-f]{24}$/);
    expect(companion.tokens[A]).not.toBe(companion.tokens[B]);
    const { app } = player(A);
    await app.sync();
    expect(document.querySelector('[data-testid="bank"]')!.textContent).toBe("$5,000.00");
    expect(document.querySelector('[data-testid="cash"]')!.textContent).toBe("$1,000.00");
    const view = srv.s.views[A];
    // Ben's money, GM-only fields and other characters' records never reach Ana's view; recipients are names only.
    expect(view).not.toContain("7777");
    expect(view).not.toMatch(/gmReason|gmNote|notes/i);
    expect(JSON.parse(view).recipients).toEqual([{ id: B, name: "Ben Okoye" }]);
  });

  it("changes nothing until GM Command confirms: deposit shows pending, then done after the loop applies it", async () => {
    const { app } = player(A);
    await app.sync();
    type("amt", "200"); click("#dep");
    click('[data-testid="confirm-ok"]');
    expect(document.querySelector('[data-testid="pending"]')).not.toBeNull();
    expect(document.querySelector('[data-testid="bank"]')!.textContent).toBe("$5,000.00"); // not optimistic
    expect(campaign.value.finance.profiles[A].bank).toBe(500_000);
    await companion.tick();
    await app.sync();
    expect(campaign.value.finance.profiles[A].bank).toBe(520_000);
    expect(campaign.value.finance.profiles[A].cash).toBe(80_000);
    expect(document.querySelector('[data-testid="bank"]')!.textContent).toBe("$5,200.00");
    expect(document.querySelector('[data-testid="pending"]')).toBeNull();
    expect(document.querySelector('[data-testid="toast"]')!.textContent).toContain("Done");
    expect(app.queue()).toHaveLength(0);
  });

  it("cancelling the confirmation sends nothing", async () => {
    const { app } = player(A);
    await app.sync();
    type("amt", "200"); click("#wd");
    click('[data-testid="confirm-cancel"]');
    expect(app.queue()).toHaveLength(0);
    expect(srv.s.posts).toBe(0);
  });

  it("keeps requests offline, survives a restart, sends once, and a replay never double-applies", async () => {
    const { app, store } = player(A);
    await app.sync();
    srv.s.up = false;
    type("amt", "100"); click("#wd"); click('[data-testid="confirm-ok"]');
    await Promise.resolve(); await Promise.resolve();
    expect(JSON.parse(store.m.get("bb-os-queue")!)).toHaveLength(1);
    expect(document.getElementById("sync")!.textContent).toContain("Offline");
    // phone restarted: a new page instance reads the stored queue
    srv.s.up = true;
    const again = player(A, store);
    await again.app.sync();
    await companion.tick();
    await again.app.sync();
    expect(campaign.value.finance.profiles[A].cash).toBe(110_000);
    expect(campaign.value.finance.profiles[A].bank).toBe(490_000);
    // the same envelope arriving again (retry, replay) is a duplicate, not a second withdrawal
    const id = Object.keys(campaign.value.finance.commerce.acks)[0];
    await srv.fetch("/api/request", { method: "POST", headers: { Authorization: "Bearer " + companion.tokens[A] }, body: JSON.stringify({ id, campaignId: campaign.value.finance.campaignId, characterId: A, kind: "withdraw", payload: { amountCents: 10_000, access: true } }) });
    await companion.tick();
    expect(campaign.value.finance.profiles[A].cash).toBe(110_000);
    expect(campaign.value.finance.profiles[A].bank).toBe(490_000);
  });

  it("attributes a request to the token's character: a spoofed character id is rejected and nothing moves", async () => {
    const { app } = player(A);
    await app.sync();
    const id = "q-spoof0001";
    await srv.fetch("/api/request", { method: "POST", headers: { Authorization: "Bearer " + companion.tokens[A] }, body: JSON.stringify({ id, campaignId: campaign.value.finance.campaignId, characterId: B, kind: "withdraw", payload: { amountCents: 500_000, access: true } }) });
    await companion.tick();
    expect(campaign.value.finance.profiles[B].bank).toBe(777_700);
    expect(campaign.value.finance.profiles[B].cash).toBe(20_000);
    expect(campaign.value.finance.commerce.acks[id].status).toBe("rejected");
  });

  it("sends money to another character by name and shows the result only after confirmation", async () => {
    const { app } = player(A);
    await app.sync();
    type("amt", "250"); (document.getElementById("to") as HTMLSelectElement).value = B;
    click("#send"); click('[data-testid="confirm-ok"]');
    await companion.tick(); await app.sync();
    expect(campaign.value.finance.profiles[A].bank).toBe(475_000);
    expect(campaign.value.finance.profiles[B].bank).toBe(802_700);
    const rows = document.querySelector('[data-testid="history"]')!.textContent!;
    expect(rows).toContain("Transfer sent");
    expect(rows).toContain("Ben Okoye");
  });

  it("a failed save leaves the ledger untouched and the player's request is retried until it lands once", async () => {
    const { app } = player(A);
    await app.sync();
    type("amt", "200"); click("#dep"); click('[data-testid="confirm-ok"]');
    const spy = vi.spyOn(campaign, "commitFinance").mockReturnValue(false);
    await companion.tick();
    expect(spy).toHaveBeenCalled();
    expect(campaign.value.finance.profiles[A].bank).toBe(500_000);
    expect(companion.error).not.toBe("");
    await app.sync(); // not acknowledged, so it is sent again
    spy.mockRestore();
    await companion.tick(); await app.sync();
    expect(campaign.value.finance.profiles[A].bank).toBe(520_000);
    expect(app.queue()).toHaveLength(0);
  });

  it("a new link revokes the old one immediately", async () => {
    const old = companion.tokens[A];
    await companion.regenerate(A);
    expect(companion.tokens[A]).not.toBe(old);
    expect((await srv.fetch("/api/state", { headers: { Authorization: "Bearer " + old } })).status).toBe(401);
    expect((await srv.fetch("/api/state", { headers: { Authorization: "Bearer " + companion.tokens[A] } })).status).toBe(200);
  });

  it("formats and parses money exactly in whole cents", () => {
    expect(money(2_376_000)).toBe("$23,760.00");
    expect(g.BBPlayer.cents("$1,234.5")).toBe(123_450);
    expect(g.BBPlayer.cents("12.345")).toBeNull();
    expect(g.BBPlayer.cents("-5")).toBeNull();
  });
});
