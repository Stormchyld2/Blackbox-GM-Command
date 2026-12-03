import { describe, expect, it } from "vitest";
import { marketProduct } from "@blackbox/rules";
import { applyRequest, emptyLedger, pendingSubmissions, playerView, resolveSubmission, setProfile, type Envelope, type FinanceLedger, type Result } from "@blackbox/engines";
import { loadSubmissions, queueSubmission, syncSubmissions } from "../lib/submit";
import { OsState } from "../lib/os.svelte";

const token = "abcdef1234567890abcdef12";
const ok = (r: Result): FinanceLedger => { if (!r.ok) throw new Error(r.error); return r.ledger; };
const mem = (init: Record<string, string> = {}) => { const m = new Map(Object.entries(init)); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), get length() { return m.size; }, key: (i: number) => [...m.keys()][i] ?? null }; };
const view = { name: "Ana", campaignId: "camp1", characterId: "ana", acks: [] as { id: string; status: string; message: string }[] };
const ana = { id: "sheet-1", name: "Ana Reyes", version: 1, occupation: "Medic" };

/** A GM Command stand-in that runs the real engine on the posted envelope. */
function gm() {
  const s = { ledger: ok(setProfile(emptyLedger("camp1"), "ana", { cash: 0, bank: 0, netIncome: 0, lifestyle: 0 })), down: false, posts: 0 };
  const post = async (_url: string, init: { body: string }) => {
    if (s.down) throw new TypeError("offline");
    s.posts++;
    const r = applyRequest(s.ledger, marketProduct, JSON.parse(init.body) as Envelope, { authenticated: "ana", era: "core" });
    s.ledger = r.ledger;
    return { status: 202 };
  };
  const acks = () => playerView(s.ledger, "ana", "core", { ana: "Ana" }).acks;
  return { s, post, acks };
}

describe("sending a character to the GM", () => {
  it("needs one earlier sync, because the slot and campaign come from GM Command", () => {
    const store = mem();
    expect(queueSubmission(store, token, null, ana)).toContain("Connect to GM Command once");
    expect(loadSubmissions(store, token)).toEqual([]);
  });

  it("queues, sends, and shows waiting, then accepted, with a real engine on the other end", async () => {
    const store = mem(), g = gm();
    expect(queueSubmission(store, token, view, ana)).toBe("");
    let list = await syncSubmissions(store, token, "http://x", g.acks(), g.post);
    expect(list[0]).toMatchObject({ id: "cs-sheet-1-v1", status: "sent" });
    list = await syncSubmissions(store, token, "http://x", g.acks(), g.post);
    expect(list[0].status).toBe("pending");
    expect(pendingSubmissions(g.s.ledger)).toHaveLength(1);
    const done = resolveSubmission(g.s.ledger, "cs-sheet-1-v1", { accept: true }) as { ledger: FinanceLedger };
    g.s.ledger = done.ledger;
    list = await syncSubmissions(store, token, "http://x", g.acks(), g.post);
    expect(list[0]).toMatchObject({ status: "accepted", message: "Accepted by the GM." });
    expect(g.s.posts).toBe(1); // never resent once received
  });

  it("stays queued offline and is sent once when GM Command is back; a restart in between changes nothing", async () => {
    const store = mem(), g = gm();
    queueSubmission(store, token, view, ana);
    g.s.down = true;
    expect((await syncSubmissions(store, token, "http://x", [], g.post))[0].status).toBe("queued");
    expect(loadSubmissions(store, token)[0].status).toBe("queued");
    g.s.down = false;
    await syncSubmissions(store, token, "http://x", [], g.post);
    await syncSubmissions(store, token, "http://x", g.acks(), g.post);
    expect(pendingSubmissions(g.s.ledger)).toHaveLength(1);
    expect(g.s.posts).toBe(1);
  });

  it("a decline shows the reason, and a new version can be sent; the same version cannot be sent twice", async () => {
    const store = mem(), g = gm();
    queueSubmission(store, token, view, ana);
    await syncSubmissions(store, token, "http://x", [], g.post);
    expect(queueSubmission(store, token, view, ana)).toContain("already sent");
    g.s.ledger = (resolveSubmission(g.s.ledger, "cs-sheet-1-v1", { accept: false, reason: "Wrong era" }) as { ledger: FinanceLedger }).ledger;
    let list = await syncSubmissions(store, token, "http://x", g.acks(), g.post);
    expect(list[0]).toMatchObject({ status: "rejected" });
    expect(list[0].message).toContain("Wrong era");
    expect(queueSubmission(store, token, view, { ...ana, version: 2 })).toBe("");
    list = await syncSubmissions(store, token, "http://x", g.acks(), g.post);
    expect(list.map((s) => s.id).sort()).toEqual(["cs-sheet-1-v1", "cs-sheet-1-v2"]);
  });

  it("refuses a character too large for the GM to take, and reports a full disk", () => {
    expect(queueSubmission(mem(), token, view, { ...ana, portrait: "x".repeat(300 * 1024) } as never)).toContain("too large");
    const full = { ...mem(), setItem: () => { throw new DOMException("full", "QuotaExceededError"); } };
    expect(queueSubmission(full, token, view, ana)).toContain("could not save");
  });

  it("the app state sends right after queueing and picks up the answer on the next poll", async () => {
    const g = gm();
    const store = mem({ "bb-os-profiles": JSON.stringify([{ token, base: "http://x", name: "" }]), ["bb-os-state:" + token]: JSON.stringify(view) });
    const fetchFn = async (url: string, init?: { body?: string }) => {
      if (url.endsWith("/api/state")) return { ok: true, status: 200, json: async () => ({ ...view, acks: g.acks() }) };
      return g.post(url, init as { body: string });
    };
    const os = new OsState(store, fetchFn as never);
    expect(os.sendCharacter(ana)).toBe("");
    await new Promise((r) => setTimeout(r, 20));
    expect(pendingSubmissions(g.s.ledger)).toHaveLength(1);
    g.s.ledger = (resolveSubmission(g.s.ledger, "cs-sheet-1-v1", { accept: true }) as { ledger: FinanceLedger }).ledger;
    await os.poll();
    expect(os.submissions[0].status).toBe("accepted");
  });
});
