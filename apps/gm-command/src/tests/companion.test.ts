/**
 * Blackbox OS companion, end to end: the real player page (apps/blackbox-os-web/player.html) talks to a fake of the Rust
 * LAN server (same rules: token decides the character, body is just queued), and GM Command's companion loop applies
 * requests to the real ledger. Rust's own behaviour is covered by the cargo tests in src-tauri/src/companion.rs.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { advanceTo, setProfile } from "@blackbox/engines";
import { characters } from "../lib/characters.svelte";
import { market } from "@blackbox/rules";
import { campaign } from "../lib/campaign.svelte";
import { runFinance } from "../lib/finance.svelte";
import { companion } from "../lib/companion.svelte";
import { settings } from "../lib/settings.svelte";
import { addImage } from "../lib/handoutImages";
import { maps } from "../lib/maps.svelte";
import { setFogRenderer } from "../lib/fogImage";
import { storeGmAttachments, composeFromGm, held, inbox, release, discard } from "../lib/mail.svelte";
import { acceptApplication, declineApplication, payJob, waitingJobs, weeklyJobs } from "../lib/missions.svelte";
import { acceptSubmission, declineSubmission, waitingSubmissions } from "../lib/submissions.svelte";

const html = readFileSync(resolve(process.cwd(), "../blackbox-os-web/player.html"), "utf8");
const script = html.match(/<script>([\s\S]*)<\/script>/)![1];
type Player = { sync(): Promise<void>; flush(): void; submit(k: string, p: object, v?: number): string | null; state(): any; queue(): any[] };
const g = globalThis as any;
g.__BB_TEST__ = true;
new Function(script)();

/** In-memory stand-in for src-tauri/src/companion.rs. */
function fakeServer() {
  const s = { catalogue: "", tokens: {} as Record<string, string>, views: {} as Record<string, string>, inbox: [] as any[], up: true, posts: 0, assets: {} as Record<string, [string, string, string][]>, assetCalls: 0 };
  const invoke = vi.fn(async (cmd: string, args?: any) => {
    if (cmd === "companion_start") return { port: 1, urls: ["http://192.168.1.5:8788/"] };
    if (cmd === "companion_catalogue") { s.catalogue = args.json; return; }
    if (cmd === "companion_take") return s.inbox.splice(0);
    if (cmd === "companion_publish") { s.tokens = args.tokens; s.views = args.views; return; }
    if (cmd === "companion_publish_assets") { s.assets[args.character] = args.files; s.assetCalls++; return; }
    return undefined;
  });
  const fetch = async (url: string, init: any = {}) => {
    if (!s.up) throw new TypeError("offline");
    const t = String(init.headers?.Authorization ?? "").replace("Bearer ", "");
    const who = s.tokens[t];
    const res = (status: number, body: unknown) => ({ ok: status < 300, status, json: async () => body });
    if (!who) return res(401, { error: "unauthorized" });
    if (url.endsWith("/api/catalogue")) return s.catalogue ? res(200, JSON.parse(s.catalogue)) : res(404, []);
    if (url.endsWith("/api/state")) return s.views[who] ? res(200, JSON.parse(s.views[who])) : res(404, {});
    s.posts++;
    s.inbox.push({ authenticated: who, envelope: JSON.parse(init.body) });
    return res(202, { queued: true });
  };
  return { s, invoke, fetch };
}

const storage = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m }; };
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
  characters.list = [];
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
    expect(JSON.parse(store.m.get(`bb-os-queue:${companion.tokens[A]}`)!)).toHaveLength(1);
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

  it("orders from the phone: search, cart, confirm, then the GM loop debits the bank and records the order", async () => {
    const item = market.products.find((p) => p.stock > 0 && !p.gmApproval && !p.freightQuote && p.shippingClass === "parcel" && p.kind === "equipment" && p.priceCents > 1000 && p.priceCents < 40_000)!;
    expect(campaign.runInventory({kind:"receive",id:"phone-test-stock",campaignId:campaign.value.id,expectedRevision:campaign.value.inventory.revision,lot:{id:"phone-test-stock",definitionId:item.id,ownerId:item.retailer,custodianId:item.retailer,locationId:item.retailer,unit:"each",quantity:item.stock,reserved:0,condition:"usable",unitWeightOz:item.weightOz,carried:false,asset:false}}).ok).toBe(true);
    const { app } = player(A);
    await app.sync(); await app.sync();
    type("q", item.name); (document.getElementById("q") as HTMLInputElement).dispatchEvent(new Event("input"));
    click(`[data-add="${item.id}"]`);
    expect(document.querySelector('[data-testid="cart"]')!.textContent).toContain(item.name);
    click('[data-testid="order"]'); click('[data-testid="confirm-ok"]');
    expect(document.querySelector('[data-testid="cart"]')).toBeNull();
    const bankBefore = campaign.value.finance.profiles[A].bank;
    await companion.tick(); await app.sync();
    const l = campaign.value.finance.commerce;
    expect(l.orders).toHaveLength(1);
    expect(l.orders[0].characterId).toBe(A);
    expect(campaign.value.finance.profiles[A].bank).toBeLessThan(bankBefore - item.priceCents + 1);
    expect(document.body.textContent).toContain(item.name);
    expect(app.queue()).toHaveLength(0);
  });

  it("a refresh from the GM never wipes what the player is typing", async () => {
    const { app } = player(A);
    await app.sync();
    type("amt", "42.5");
    await app.sync(); // same state: page untouched
    expect((document.getElementById("amt") as HTMLInputElement).value).toBe("42.5");
    await companion.regenerate(B); await companion.tick(); // other character's change republishes
    expect((document.getElementById("amt") as HTMLInputElement).value).toBe("42.5");
  });

  it("a bundled copy of the page connects to a typed GM address and key", async () => {
    document.body.innerHTML = '<main id="app"><p id="sync"></p><div id="toasts"></div><div id="body"></div></main>';
    const urls: string[] = [];
    const store = storage();
    g.BBPlayer.start({ storage: store, document, fetch: (u: string, i: any) => { urls.push(u); return srv.fetch(u, i); } });
    (document.getElementById("tok") as HTMLInputElement).value = companion.tokens[A];
    (document.getElementById("adr") as HTMLInputElement).value = "http://192.168.1.5:8788/";
    click('[data-testid="connect"]');
    await new Promise((r) => setTimeout(r, 10));
    expect(urls[0]).toBe("http://192.168.1.5:8788/api/state");
    expect(JSON.parse(store.m.get("bb-os-profiles")!)[0].base).toBe("http://192.168.1.5:8788");
    expect(document.querySelector('[data-testid="bank"]')!.textContent).toBe("$5,000.00");
  });

  it("adding a pasted link signs in; several characters live side by side with their own queue and cached view", async () => {
    document.body.innerHTML = '<main id="app"><p id="sync"></p><div id="toasts"></div><div id="body"></div></main>';
    const store = storage();
    const app: any = g.BBPlayer.start({ storage: store, document, fetch: srv.fetch });
    expect(document.querySelector('[data-testid="token"]')).not.toBeNull(); // nothing added yet
    expect(app.add("not a link")).toMatch(/does not look like/);
    expect(app.add(companion.link(A))).toBe("");
    await app.sync();
    expect(document.querySelector('[data-testid="bank"]')!.textContent).toBe("$5,000.00");
    expect(document.querySelector('[data-testid="profile-select"]')!.textContent).toContain("Ana Reyes");
    type("amt", "100"); click("#dep"); click('[data-testid="confirm-ok"]'); // Ana's request, waiting
    expect(app.queue()).toHaveLength(1);
    app.add(companion.link(B));
    await app.sync();
    expect(app.queue()).toHaveLength(0); // Ben starts with his own empty queue
    expect(document.querySelector('[data-testid="bank"]')!.textContent).toBe("$7,777.00");
    expect(JSON.parse(store.m.get("bb-os-profiles")!).map((p: any) => p.name).sort()).toEqual(["Ana Reyes", "Ben Okoye"]);
    expect(document.querySelector('[data-testid="profile-select"]')!.textContent).toContain("Ana Reyes (1 waiting)");
    // Ana is not active, yet her saved request is still delivered in the background
    await app.syncAll();
    await companion.tick();
    expect(campaign.value.finance.profiles[A].bank).toBe(510_000);
    expect(campaign.value.finance.profiles[B].bank).toBe(777_700);
    await app.syncAll();
    // switching back shows Ana's confirmed result, and nothing of Ben's
    await app.activate(companion.tokens[A]);
    expect(document.querySelector('[data-testid="bank"]')!.textContent).toBe("$5,100.00");
    expect(document.body.textContent).not.toContain("7,777");
    // a restart remembers who was signed in
    const again: any = g.BBPlayer.start({ storage: store, document, fetch: srv.fetch });
    expect(again.profiles()).toHaveLength(2);
    expect(again.state().characterId).toBe(A);
  });

  it("a link that later points at a different character is refused, and removing a profile wipes its stored data", async () => {
    const { app, store } = player(A);
    await app.sync();
    srv.s.views[A] = JSON.stringify({ ...JSON.parse(srv.s.views[A]), characterId: "someone-else", balances: { cash: 1, bank: 999_999_999, owned: 1, accessible: 1 } });
    await app.sync();
    expect(document.querySelector('[data-testid="toast"]')!.textContent).toContain("different campaign or character");
    expect(JSON.parse(store.m.get(`bb-os-state:${companion.tokens[A]}`)!).characterId).toBe(A); // cache untouched
    click('[data-testid="remove-profile"]'); click('[data-testid="confirm-ok"]');
    expect(store.m.has(`bb-os-state:${companion.tokens[A]}`) || store.m.get(`bb-os-state:${companion.tokens[A]}`)).toBeFalsy();
    expect(JSON.parse(store.m.get("bb-os-profiles")!)).toHaveLength(0);
  });

  it("formats and parses money exactly in whole cents", () => {
    expect(money(2_376_000)).toBe("$23,760.00");
    expect(g.BBPlayer.cents("$1,234.5")).toBe(123_450);
    expect(g.BBPlayer.cents("12.345")).toBeNull();
    expect(g.BBPlayer.cents("-5")).toBeNull();
  });

  it("stamps every view with era, day, revision and a per-session epoch; unchanged content keeps its revision", async () => {
    await companion.tick();
    const first = JSON.parse(srv.s.views[A]);
    expect(first.sync).toMatchObject({ era: "core", day: campaign.value.calendar.day, revision: 1 });
    expect(first.sync.epoch).toMatch(/^[0-9a-f]{12}$/);
    await companion.tick();
    expect(JSON.parse(srv.s.views[A]).sync.revision).toBe(1);
    // Ben's activity does not move Ana's revision
    expect(runFinance((l) => setProfile(l, B, { cash: 1, bank: 2, netIncome: 400_000, lifestyle: 260_000, otherDebt: 0 })).ok).toBe(true);
    await companion.tick();
    expect(JSON.parse(srv.s.views[A]).sync.revision).toBe(1);
    expect(JSON.parse(srv.s.views[B]).sync.revision).toBe(2);
    expect(JSON.parse(srv.s.views[B]).sync.epoch).toBe(first.sync.epoch);
  });

  it("starts a new epoch when sharing is turned off and on again", async () => {
    await companion.tick();
    const e1 = JSON.parse(srv.s.views[A]).sync.epoch;
    await companion.stop();
    await companion.start();
    await companion.tick();
    expect(JSON.parse(srv.s.views[A]).sync.epoch).not.toBe(e1);
  });

  it("publishes the linked character sheet through the allow-list: no GM notes, approvals or campaign names", async () => {
    characters.add({ name: "Ana Reyes", occupation: "Medic", notes: "GM-ONLY-NOTE", approved: ["rare-gun"], gmBuild: true, campaignName: "Hidden Campaign", partyId: A, conditions: ["Unwell"] });
    await companion.tick();
    await companion.tick(); 
    const raw = srv.s.views[A];
    const view = JSON.parse(raw);
    expect(view.character.occupation).toBe("Medic");
    expect(view.character.conditions).toEqual(["Unwell"]);
    for (const secret of ["GM-ONLY-NOTE", "rare-gun", "Hidden Campaign", "gmBuild"]) expect(raw).not.toContain(secret);
    expect(JSON.parse(srv.s.views[B]).character).toBeNull();
  });

  describe("characters sent from the phone", () => {
    const send = (id: string, who: string, sheet: object, version = 1, sheetId = "sheet-ana") => {
      srv.s.inbox.push({ authenticated: who, envelope: { id, campaignId: campaign.value.finance.campaignId, characterId: who, kind: "character-submit", payload: { sheetId, version, sheet } } });
    };
    const ack = (who: string, id: string) => JSON.parse(srv.s.views[who]).acks.find((a: { id: string }) => a.id === id);
    const sheet = { name: "Ana Reyes", occupation: "Medic", gmBuild: true, approved: ["rare-gun"], campaignRules: { x: true }, startingStanding: [{ faction: "f", standing: 9 }] };

    it("waits for the GM, changes nothing until accepted, then adds the sheet with GM-only fields reset", async () => {
      send("cs-1", A, sheet);
      await companion.tick();
      await companion.tick();
      expect(ack(A, "cs-1").status).toBe("pending");
      expect(characters.list.some((c) => c.id === "sheet-ana")).toBe(false);
      expect(waitingSubmissions()).toMatchObject([{ id: "cs-1", name: "Ana Reyes", occupation: "Medic", version: 1, update: false }]);
      expect(acceptSubmission("cs-1")).toBe("");
      const c = characters.list.find((x) => x.id === "sheet-ana")!;
      expect(c).toMatchObject({ name: "Ana Reyes", partyId: A, gmBuild: false, approved: [], campaignRules: {}, startingStanding: [] });
      await companion.tick();
      expect(ack(A, "cs-1").status).toBe("accepted");
      expect(waitingSubmissions()).toEqual([]);
      // the player's sheet now rides along in her own view
      expect(JSON.parse(srv.s.views[A]).character.occupation).toBe("Medic");
    });

    it("a replay after acceptance is a duplicate and adds no second sheet", async () => {
      send("cs-1", A, sheet); await companion.tick(); await companion.tick();
      expect(acceptSubmission("cs-1")).toBe("");
      const before = characters.list.length;
      send("cs-1", A, sheet); await companion.tick(); await companion.tick();
      expect(waitingSubmissions()).toEqual([]);
      expect(characters.list.length).toBe(before);
      expect(ack(A, "cs-1").status).toBe("accepted");
    });

    it("a decline carries the reason back, adds nothing, and the player can send a new version", async () => {
      send("cs-1", A, sheet); await companion.tick(); await companion.tick();
      expect(declineSubmission("cs-1", "Wrong era")).toBe("");
      await companion.tick();
      expect(ack(A, "cs-1")).toMatchObject({ status: "rejected" });
      expect(ack(A, "cs-1").message).toContain("Wrong era");
      expect(characters.list.some((c) => c.id === "sheet-ana")).toBe(false);
      send("cs-2", A, { ...sheet, name: "Ana v2" }, 2); await companion.tick(); await companion.tick();
      expect(waitingSubmissions().map((w) => w.id)).toEqual(["cs-2"]);
    });

    it("a request token cannot submit into another character's slot", async () => {
      send("cs-x", A, sheet, 1, "s");
      srv.s.inbox[0].envelope.characterId = B;
      await companion.tick(); await companion.tick();
      expect(waitingSubmissions()).toEqual([]);
      expect(characters.list.some((c) => c.id === "s")).toBe(false);
      expect(ack(B, "cs-x").status).toBe("rejected"); // answered on the slot it named, never queued
    });

    it("accepting a newer version updates the sheet already in the campaign instead of copying it", async () => {
      send("cs-1", A, sheet); await companion.tick(); await companion.tick(); acceptSubmission("cs-1");
      send("cs-2", A, { ...sheet, name: "Ana v2" }, 2); await companion.tick(); await companion.tick();
      expect(waitingSubmissions()[0].update).toBe(true);
      const before = characters.list.length;
      expect(acceptSubmission("cs-2")).toBe("");
      expect(characters.list.length).toBe(before);
      expect(characters.list.find((c) => c.id === "sheet-ana")!.name).toBe("Ana v2");
    });
  });
});

describe("missions and jobs", () => {
  const view = (who: string) => JSON.parse(srv.s.views[who]);
  const jobsOf = (who: string): any[] => view(who).missions;
  const apply = (id: string, who: string, missionId: string, note = "") =>
    srv.s.inbox.push({ authenticated: who, envelope: { id, campaignId: campaign.value.finance.campaignId, characterId: who, kind: "mission-apply", payload: { missionId, note } } });
  const ack = (who: string, id: string) => view(who).acks.find((a: { id: string }) => a.id === id);
  const gmJob = (patch: Record<string, unknown> = {}) => {
    const id = campaign.add("missions", { title: "Fix the generator", where: "Alder Crossing", client: "Fire captain", pay: "Goods, fair tickets", status: "published", gmNotes: "SECRET: the captain is skimming", ...patch });
    return id;
  };

  it("adds this week's two jobs once, however often the loop or calendar runs, and more when the week changes", async () => {
    await companion.tick(); await companion.tick();
    expect(campaign.value.missions.length).toBe(2);
    expect(campaign.value.missions.every((m) => m.source === "generated" && m.status === "published" && /^B-/.test(String(m.templateId)))).toBe(true);
    expect(weeklyJobs()).toBe(0);
    campaign.update({ calendar: { ...campaign.value.calendar, day: 8 } });
    await companion.tick(); await companion.tick();
    expect(campaign.value.missions.length).toBe(4);
    expect(new Set(campaign.value.missions.map((m) => m.templateId)).size).toBe(4);
    expect(jobsOf(A).length).toBe(4);
  });

  it("the GM can turn the weekly jobs off", async () => {
    campaign.update({ missions: [], missionSettings: { ...campaign.value.missionSettings, perWeek: 0, generatedThrough: 0 } });
    campaign.update({ calendar: { ...campaign.value.calendar, day: 15 } });
    await companion.tick();
    expect(campaign.value.missions).toEqual([]);
  });

  it("publishes only what the GM publishes, never GM notes, and targets named characters only", async () => {
    campaign.update({ missions: [], missionSettings: { ...campaign.value.missionSettings, perWeek: 0 } });
    const open = gmJob();
    gmJob({ title: "Hidden draft", status: "draft" });
    gmJob({ title: "For Ben", audience: "targeted", targets: "Ben Okoye" });
    await companion.tick();
    expect(jobsOf(A).map((j) => j.title)).toEqual(["Fix the generator"]);
    expect(jobsOf(B).map((j) => j.title).sort()).toEqual(["Fix the generator", "For Ben"]);
    for (const raw of [srv.s.views[A], srv.s.views[B]]) { expect(raw).not.toContain("SECRET"); expect(raw).not.toContain("gmNotes"); expect(raw).not.toContain("Hidden draft"); }
    expect(open).toBeTruthy();
  });

  it("an application waits for the GM; accepting assigns the character and answers; the board shows the state", async () => {
    campaign.update({ missions: [], missionSettings: { ...campaign.value.missionSettings, perWeek: 0 } });
    const id = gmJob();
    apply("ap-1", A, id, "I can repair it");
    await companion.tick(); await companion.tick();
    expect(ack(A, "ap-1").status).toBe("pending");
    expect(jobsOf(A)[0].mine).toBe("applied");
    expect(jobsOf(B)[0].mine).toBe("none");
    expect(waitingJobs()).toMatchObject([{ id: "ap-1", pcName: "Ana Reyes", jobTitle: "Fix the generator", note: "I can repair it" }]);
    expect(acceptApplication("ap-1")).toBe("");
    await companion.tick();
    expect(ack(A, "ap-1").status).toBe("accepted");
    expect(campaign.value.missions[0].assigned).toBe(A);
    expect(jobsOf(A)[0].mine).toBe("assigned");
    expect(waitingJobs()).toEqual([]);
    // a replay of the same request changes nothing
    apply("ap-1", A, id); await companion.tick(); await companion.tick();
    expect(waitingJobs()).toEqual([]);
    expect(campaign.value.missions[0].assigned).toBe(A);
  });

  it("declining carries the reason back and marks the job declined for that player only", async () => {
    campaign.update({ missions: [], missionSettings: { ...campaign.value.missionSettings, perWeek: 0 } });
    const id = gmJob();
    apply("ap-2", B, id);
    await companion.tick(); await companion.tick();
    expect(declineApplication("ap-2", "Already staffed")).toBe("");
    await companion.tick();
    expect(ack(B, "ap-2").message).toContain("Already staffed");
    expect(jobsOf(B)[0].mine).toBe("declined");
    expect(jobsOf(A)[0].mine).toBe("none");
  });

  it("refuses applications for drafts, withdrawn jobs, other people's targeted jobs and unknown ids", async () => {
    campaign.update({ missions: [], missionSettings: { ...campaign.value.missionSettings, perWeek: 0 } });
    const draft = gmJob({ status: "draft" });
    const forBen = gmJob({ audience: "targeted", targets: "Ben Okoye" });
    apply("x1", A, draft); apply("x2", A, forBen); apply("x3", A, "nope");
    await companion.tick(); await companion.tick();
    for (const id of ["x1", "x2", "x3"]) expect(ack(A, id).status).toBe("rejected");
    expect(waitingJobs()).toEqual([]);
  });

  it("pays the money the GM entered to each assigned character once", async () => {
    campaign.update({ missions: [], missionSettings: { ...campaign.value.missionSettings, perWeek: 0 } });
    const id = gmJob({ payAmount: "150", payAccount: "bank" });
    apply("ap-3", A, id); await companion.tick(); await companion.tick();
    expect(acceptApplication("ap-3")).toBe("");
    expect(payJob(id)).toBe("");
    expect(campaign.value.finance.profiles[A].bank).toBe(500_000 + 15_000);
    expect(campaign.value.finance.profiles[B].bank).toBe(777_700);
    expect(payJob(id)).toContain("already been paid");
    expect(campaign.value.finance.profiles[A].bank).toBe(515_000);
  });

  it("will not pay with no amount or nobody assigned", async () => {
    campaign.update({ missions: [], missionSettings: { ...campaign.value.missionSettings, perWeek: 0 } });
    const noAmount = gmJob();
    const nobody = gmJob({ payAmount: "10" });
    expect(payJob(noAmount)).toContain("amount");
    expect(payJob(nobody)).toContain("Nobody");
  });
});

describe("evidence and contacts shared by the GM", () => {
  const view = (who: string) => JSON.parse(srv.s.views[who]);
  const png = () => new File([new Uint8Array([137, 80, 78, 71, 1, 2, 3, 4])], "map.png", { type: "image/png" });
  const clean = () => campaign.update({ handouts: [], npcs: [], missions: [], missionSettings: { ...campaign.value.missionSettings, perWeek: 0 } });

  it("shares only revealed handouts, to the characters named, and never anything else of the handout", async () => {
    clean();
    campaign.add("handouts", { title: "Manifest", body: "Crate 4 left at dawn.", revealed: true });
    campaign.add("handouts", { title: "Unrevealed", body: "SECRET twist", revealed: false });
    campaign.add("handouts", { title: "For Ben", body: "Private note", revealed: true, to: "Ben Okoye" });
    await companion.tick();
    expect(view(A).evidence.map((e: { title: string }) => e.title)).toEqual(["Manifest"]);
    expect(view(B).evidence.map((e: { title: string }) => e.title).sort()).toEqual(["For Ben", "Manifest"]);
    expect(srv.s.views[A]).not.toContain("SECRET");
    expect(srv.s.views[A]).not.toContain("Private note");
    expect(Object.keys(view(A).evidence[0]).sort()).toEqual(["assets", "body", "id", "title"]);
  });

  it("grants a revealed handout's image to the right characters only, as a content-hashed file, once", async () => {
    clean();
    const img = await addImage(png());
    if ("error" in img) throw new Error(img.error);
    const id = campaign.add("handouts", { title: "Map", revealed: true, images: img.id, to: "Ana Reyes" });
    await companion.tick();
    const granted = srv.s.assets[A];
    expect(granted.length).toBe(1);
    expect(granted[0][0]).toMatch(/^[0-9a-f]{64}$/);
    expect(granted[0][1]).toBe("image/png");
    expect(view(A).evidence[0].assets).toEqual([{ id: granted[0][0], mime: "image/png", size: 8 }]);
    expect(srv.s.assets[B] ?? []).toEqual([]);
    expect(view(B).evidence).toEqual([]);
    const calls = srv.s.assetCalls;
    await companion.tick(); await companion.tick();
    expect(srv.s.assetCalls).toBe(calls);
    // hiding the handout withdraws the file
    campaign.edit("handouts", id, { revealed: false });
    await companion.tick();
    expect(srv.s.assets[A]).toEqual([]);
    expect(view(A).evidence).toEqual([]);
  });

  it("shares only the contact details the GM wrote, for NPCs the GM turned sharing on for", async () => {
    clean();
    campaign.add("npcs", { name: "Mara Voss", faction: "Dock Union", attitude: "Hostile", standing: -7, notes: "SECRET: sells us out", location: "Docks", shareContact: true, contactOccupation: "Harbor clerk", contactAffiliation: "Port office", contactReach: "Pier 3", contactLocation: "Port Aldane" });
    campaign.add("npcs", { name: "Hidden Informant", notes: "SECRET too", shareContact: false });
    campaign.add("npcs", { name: "Ben's Fence", shareContact: true, contactTo: "Ben Okoye", contactReach: "Back door" });
    await companion.tick();
    expect(view(A).contacts).toEqual([{ id: expect.any(String), name: "Mara Voss", occupation: "Harbor clerk", affiliation: "Port office", reach: "Pier 3", location: "Port Aldane" }]);
    expect(view(B).contacts.map((c: { name: string }) => c.name).sort()).toEqual(["Ben's Fence", "Mara Voss"]);
    for (const raw of [srv.s.views[A], srv.s.views[B]]) for (const secret of ["SECRET", "Dock Union", "Hostile", "Hidden Informant", "Docks"]) expect(raw).not.toContain(secret);
  });

  const send = (id: string, who: string, to: string, subject = "Hello", body = "Meet at the docks", extra: Record<string, unknown> = {}) =>
    srv.s.inbox.push({ authenticated: who, envelope: { id, campaignId: campaign.value.finance.campaignId, characterId: who, kind: "message-send", payload: { to, subject, body, ...extra } } });
  const ack = (who: string, id: string) => view(who).acks.find((a: { id: string }) => a.id === id);
  const mailOf = (who: string): any[] => view(who).mail;

  it("delivers a message between characters at once, to the recipient only, and keeps a single copy on replay", async () => {
    clean(); campaign.update({ mail: [], mailSettings: { hold: false } });
    send("ms-1", A, B, "Docks", "Meet at the docks");
    await companion.tick(); await companion.tick();
    expect(ack(A, "ms-1").status).toBe("accepted");
    expect(mailOf(B)).toMatchObject([{ direction: "in", from: "Ana Reyes", subject: "Docks", body: "Meet at the docks" }]);
    expect(mailOf(A)).toMatchObject([{ direction: "out", to: "Ben Okoye", state: "delivered" }]);
    send("ms-1", A, B); await companion.tick(); await companion.tick();
    expect(campaign.value.mail.length).toBe(1);
  });

  it("messages to the GM are stored for the GM and visible to the sender only", async () => {
    clean(); campaign.update({ mail: [], mailSettings: { hold: true } });
    send("ms-2", A, "gm", "Question", "Can I buy a car?");
    await companion.tick(); await companion.tick();
    expect(ack(A, "ms-2").message).toBe("Delivered.");
    expect(inbox().map((m) => m.subject)).toEqual(["Question"]);
    expect(mailOf(B)).toEqual([]);
    expect(srv.s.views[B]).not.toContain("Can I buy a car");
  });

  it("hold for release keeps a message from the recipient until the GM releases it, and a discard never delivers it", async () => {
    clean(); campaign.update({ mail: [], mailSettings: { hold: true } });
    send("ms-3", A, B, "Held", "secret plan"); send("ms-4", A, B, "Junk", "ignore me");
    await companion.tick(); await companion.tick();
    expect(ack(A, "ms-3").message).toContain("release");
    expect(mailOf(B)).toEqual([]);
    expect(mailOf(A).map((m) => m.state)).toEqual(["held", "held"]);
    expect(held().length).toBe(2);
    release("m-ms-3"); discard("m-ms-4");
    await companion.tick();
    expect(mailOf(B).map((m) => m.subject)).toEqual(["Held"]);
    expect(mailOf(A).map((m) => m.subject)).toEqual(["Held"]);
  });

  it("rejects a message to nobody, to oneself or an empty one, and the GM can write as an NPC or to the whole party", async () => {
    clean(); campaign.update({ mail: [], mailSettings: { hold: false } });
    send("ms-5", A, A); send("ms-6", A, "nobody"); send("ms-7", A, B, "", "");
    await companion.tick(); await companion.tick();
    for (const id of ["ms-5", "ms-6", "ms-7"]) expect(ack(A, id).status).toBe("rejected");
    expect(campaign.value.mail).toEqual([]);
    expect(composeFromGm({ to: "party", asName: "Cindrix Financial", npc: true, subject: "Statement", body: "Your statement is ready.", })).toBe("");
    expect(composeFromGm({ to: B, asName: "", npc: false, subject: "", body: "" })).not.toBe("");
    await companion.tick();
    expect(mailOf(A)).toMatchObject([{ direction: "in", from: "Cindrix Financial", kind: "npc" }]);
    expect(mailOf(B)[0].to).toBe("The whole party");
  });

  it("shares a revealed map's clean image and only the pins turned on for players, to the named characters", async () => {
    clean(); maps.list = [];
    const img = await addImage(png());
    if ("error" in img) throw new Error(img.error);
    const mid = maps.add("Harbor")!;
    maps.list = maps.list.map((m) => (m.id === mid ? { ...m, imageId: img.id } : m));
    const open = maps.addPin(mid, 0.2, 0.3)!, hidden = maps.addPin(mid, 0.5, 0.5)!, gm = maps.addPin(mid, 0.7, 0.7)!;
    maps.editPin(mid, open, { label: "Pier 3", showPlayers: true, category: "shop", note: "SECRET: smugglers" });
    maps.editPin(mid, hidden, { label: "Vault", note: "SECRET vault" });
    maps.editPin(mid, gm, { label: "Trap", gmOnly: true, showPlayers: true });
    await companion.tick();
    expect(view(A).maps ?? []).toEqual([]);                         // hidden maps are not shared at all
    maps.edit(mid, { revealed: true, to: "Ana Reyes" });
    await companion.tick();
    const m = view(A).maps[0];
    expect(m).toMatchObject({ id: mid, name: "Harbor", pins: [{ label: "Pier 3", x: 0.2, y: 0.3, category: "shop" }] });
    expect(m.assets.length).toBe(1);
    expect(srv.s.assets[A].length).toBe(1);
    expect(view(B).maps).toEqual([]);
    expect(srv.s.assets[B] ?? []).toEqual([]);
    for (const raw of [srv.s.views[A], srv.s.views[B]]) for (const secret of ["SECRET", "Vault", "Trap", "gmOnly", "showPlayers"]) expect(raw).not.toContain(secret);
    maps.edit(mid, { to: "" });
    await companion.tick();
    expect(view(B).maps.map((x: { id: string }) => x.id)).toEqual([mid]);
    expect(view(B).maps[0].live).toBe(false);
    expect(maps.setLive(mid)).toBe("");
    await companion.tick();
    expect(view(A).maps[0].live).toBe(true);
    expect(view(B).maps[0].live).toBe(true);
    maps.edit(mid, { revealed: false });
    expect(maps.byId(mid)!.live).toBe(false);
    await companion.tick();
    expect(view(A).maps).toEqual([]);
    expect(maps.setLive(mid)).toContain("Reveal");
  });

  const b64 = (n: number) => { let t = ""; for (let i = 0; i < n; i++) t += "\u0007"; return btoa(t); };
  const pic = (extra: Record<string, unknown> = {}) => ({ name: "clue.png", mime: "image/png", data: b64(8), ...extra });

  it("stores a phone's picture on the GM host and grants it to the recipient and the sender only", async () => {
    clean(); campaign.update({ mail: [], mailSettings: { hold: false } });
    send("pa-1", A, B, "Look", "Found this", { attachments: [pic()] });
    await companion.tick(); await companion.tick();
    expect(ack(A, "pa-1").status).toBe("accepted");
    expect(campaign.value.mail[0].attachments).toHaveLength(1);
    const seen = mailOf(B)[0].attachments;
    expect(seen).toEqual([{ id: expect.stringMatching(/^[0-9a-f]{64}$/), name: "clue.png", mime: "image/png", size: 8 }]);
    expect(srv.s.assets[B].map((f) => f[0])).toEqual([seen[0].id]);
    expect(srv.s.assets[A].map((f) => f[0])).toEqual([seen[0].id]);
    expect(JSON.stringify(view(B))).not.toContain(campaign.value.mail[0].attachments[0].imageId);
    // a replay stores nothing again
    send("pa-1", A, B, "Look", "Found this", { attachments: [pic()] });
    await companion.tick(); await companion.tick();
    expect(campaign.value.mail).toHaveLength(1);
  });

  it("refuses pictures that are not pictures, too many, or too large, and stores no message", async () => {
    clean(); campaign.update({ mail: [], mailSettings: { hold: false } });
    send("pa-2", A, B, "x", "y", { attachments: [pic({ mime: "application/pdf" })] });
    send("pa-3", A, B, "x", "y", { attachments: [pic(), pic(), pic(), pic()] });
    send("pa-4", A, B, "x", "y", { attachments: [pic({ data: b64(210 * 1024) })] });
    send("pa-5", A, B, "x", "y", { attachments: [pic({ data: "!!!" })], imageId: "evil" });
    await companion.tick(); await companion.tick();
    for (const id of ["pa-2", "pa-3", "pa-4", "pa-5"]) expect(ack(A, id).status).toBe("rejected");
    expect(ack(A, "pa-2").message).toContain("Only pictures");
    expect(ack(A, "pa-4").message).toContain("too large");
    expect(campaign.value.mail).toEqual([]);
  });

  it("a picture the GM attaches reaches only the character it was written to", async () => {
    clean(); campaign.update({ mail: [], mailSettings: { hold: false } });
    const stored = await storeGmAttachments([new File([new Uint8Array(8).fill(3)], "map.png", { type: "image/png" })]);
    if ("error" in stored) throw new Error(stored.error);
    expect(composeFromGm({ to: A, asName: "", npc: false, subject: "For you", body: "see attached", attachments: stored.refs })).toBe("");
    await companion.tick(); await companion.tick();
    expect(mailOf(A)[0].attachments).toHaveLength(1);
    expect(mailOf(B)).toEqual([]);
    expect(srv.s.assets[B] ?? []).toEqual([]);
  });

  it("writes system notices for orders, statements and job payments to the character they concern only", async () => {
    clean(); campaign.update({ mail: [], mailSettings: { hold: false } });
    const next = campaign.value.finance.cycle + 1;
    expect(runFinance((l) => advanceTo(l, next, "core")).ok).toBe(true);
    await companion.tick();
    const statements = mailOf(A).filter((m) => m.subject === `Statement for month ${next}`);
    expect(statements).toHaveLength(1);
    expect(statements[0]).toMatchObject({ direction: "in", kind: "system", from: "Cindrix Financial" });
    expect(campaign.value.mail.filter((m) => m.to === B && m.kind === "system").length).toBe(mailOf(B).filter((m) => m.kind === "system").length);
    const before = campaign.value.mail.length;
    // a repeat of the same event adds nothing
    runFinance((l) => advanceTo(l, next, "core"));
    expect(campaign.value.mail.length).toBe(before);
    // a job payment
    campaign.update({ missions: [] });
    const id = campaign.add("missions", { title: "Fix the generator", client: "Fire captain", status: "closed", assigned: A, payAmount: "150", payAccount: "cash" });
    expect(payJob(id)).toBe("");
    await companion.tick();
    const n = mailOf(A).find((m) => m.subject === "Payment received")!;
    expect(n).toMatchObject({ from: "Fire captain", kind: "system" });
    expect(n.body).toContain("$150.00");
    expect(mailOf(B).some((m) => m.subject === "Payment received")).toBe(false);
  });

  it("shares a clue's player-facing text only, to the characters named, and never the GM's clue fields", async () => {
    clean(); campaign.update({ clues: [] });
    campaign.add("clues", { description: "SECRET: forged by the captain", conclusion: "CONCLUSION hidden", source: "SOURCE hidden", reliability: "RELIABLE hidden", shareClue: true, clueTo: "Ana Reyes", clueTitle: "Torn ledger page", clueText: "Three crates are marked in red.", clueWhere: "Behind the dock office" });
    campaign.add("clues", { description: "Not shared", shareClue: false, clueTitle: "Hidden clue", clueText: "nope" });
    await companion.tick();
    expect(view(A).clues).toEqual([{ id: expect.any(String), title: "Torn ledger page", text: "Three crates are marked in red.", where: "Behind the dock office" }]);
    expect(view(B).clues).toEqual([]);
    for (const raw of [srv.s.views[A], srv.s.views[B]]) for (const secret of ["SECRET", "CONCLUSION", "SOURCE", "RELIABLE", "Hidden clue", "nope", "shareClue"]) expect(raw).not.toContain(secret);
    campaign.update({ clues: [] });
  });

  it("with fog on, players get only the fogged render and the pins in uncovered ground; the clean image is never granted", async () => {
    clean(); maps.list = [];
    const old = setFogRenderer(async (_src, fog) => new Blob([new Uint8Array(8).fill(fog.rects.length + 1)], { type: "image/png" }));
    try {
      const img = await addImage(png());
      if ("error" in img) throw new Error(img.error);
      const mid = maps.add("Harbor")!;
      maps.list = maps.list.map((m) => (m.id === mid ? { ...m, imageId: img.id } : m));
      const near = maps.addPin(mid, 0.1, 0.1)!, far = maps.addPin(mid, 0.9, 0.9)!;
      maps.editPin(mid, near, { label: "Pier 3", showPlayers: true });
      maps.editPin(mid, far, { label: "Vault", showPlayers: true });
      maps.edit(mid, { revealed: true, to: "" });
      await companion.tick();
      const cleanHash = view(A).maps[0].assets[0].id;           // fog off: the clean image
      maps.setFog(mid, true);
      await companion.tick();
      expect(view(A).maps[0].pins.map((p: { label: string }) => p.label)).toEqual([]);     // everything covered
      const covered = view(A).maps[0].assets[0].id;
      expect(covered).not.toBe(cleanHash);
      expect(maps.revealArea(mid, { x: 0, y: 0, w: 0.3, h: 0.3 })).toBe(true);
      await companion.tick();
      const m = view(A).maps[0];
      expect(m.pins.map((p: { label: string }) => p.label)).toEqual(["Pier 3"]);
      expect(m.assets[0].id).not.toBe(covered);
      expect(srv.s.assets[A].map((f) => f[0])).toEqual([m.assets[0].id]);                  // only the fogged file is granted now
      expect(srv.s.assets[A].map((f) => f[0])).not.toContain(cleanHash);
      expect(srv.s.views[A]).not.toContain("Vault");
      // an uncovered area can be covered again, and fog off shares the whole map as before
      maps.coverAll(mid);
      await companion.tick();
      expect(view(A).maps[0].assets[0].id).toBe(covered);
      maps.setFog(mid, false);
      await companion.tick();
      expect(view(A).maps[0].assets[0].id).toBe(cleanHash);
      expect(view(A).maps[0].pins).toHaveLength(2);
    } finally { setFogRenderer(old); }
  });

  it("if the fogged picture cannot be drawn, the player gets no image at all, not the clean one", async () => {
    clean(); maps.list = [];
    const old = setFogRenderer(async () => null);
    try {
      const img = await addImage(png());
      if ("error" in img) throw new Error(img.error);
      const mid = maps.add("Harbor")!;
      maps.list = maps.list.map((m) => (m.id === mid ? { ...m, imageId: img.id } : m));
      maps.edit(mid, { revealed: true });
      maps.setFog(mid, true);
      await companion.tick();
      expect(view(A).maps[0].assets).toEqual([]);
      expect(srv.s.assets[A] ?? []).toEqual([]);
    } finally { setFogRenderer(old); }
  });

  it("a player's map shared with the whole party reaches the other characters, not the sender's inbox, and is hidden from the GM screen", async () => {
    clean(); campaign.update({ mail: [], mailSettings: { hold: false } });
    send("pp-1", A, "party", "Map: Harbor", "My copy", { attachments: [pic()] });
    await companion.tick(); await companion.tick();
    expect(ack(A, "pp-1").status).toBe("accepted");
    expect(mailOf(B)).toMatchObject([{ direction: "in", from: "Ana Reyes", to: "The whole party", subject: "Map: Harbor" }]);
    expect(mailOf(B)[0].attachments).toHaveLength(1);
    expect(srv.s.assets[B]).toHaveLength(1);
    expect(mailOf(A)[0]).toMatchObject({ direction: "out" });
    expect(inbox()).toEqual([]);
    // with "hold for release" on, the party does not get it until the GM releases it
    campaign.update({ mail: [], mailSettings: { hold: true } });
    send("pp-2", A, "party", "Held map", "x", { attachments: [pic()] });
    await companion.tick(); await companion.tick();
    expect(mailOf(B)).toEqual([]);
    expect(held().map((m) => m.subject)).toEqual(["Held map"]);
  });
});

