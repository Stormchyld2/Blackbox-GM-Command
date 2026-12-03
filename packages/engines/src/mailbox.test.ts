import { describe, expect, it } from "vitest";
import { marketProduct } from "@blackbox/rules";
import { MAX_SUBMISSION_BYTES, pendingSubmissions, resolveSubmission, advanceTo, applyRequest, createAgreement, emptyLedger, normalizeLedger, playerView, repossess, resolvePending, setProfile, type Envelope, type FinanceLedger, type Result } from "./index";

const ok = (r: Result): FinanceLedger => { if (!r.ok) throw new Error(r.error); return r.ledger; };
const cat = marketProduct;
const world = () => {
  let l = emptyLedger("camp1");
  l = ok(setProfile(l, "ana", { cash: 50_000, bank: 5_000_000, netIncome: 400_000, lifestyle: 260_000 }));
  l = ok(setProfile(l, "ben", { cash: 777_700, bank: 888_800, netIncome: 0, lifestyle: 0 }));
  return l;
};
const env = (o: Partial<Envelope> = {}): Envelope => ({ id: "q1", campaignId: "camp1", characterId: "ana", kind: "deposit", payload: { amountCents: 10_000, access: true }, ...o });
const ctx = { authenticated: "ana", era: "core" as const };
const names = { ana: "Ana", ben: "Ben" };

describe("mailbox requests", () => {
  it("applies a deposit and answers accepted", () => {
    const r = applyRequest(world(), cat, env(), ctx);
    expect(r.ack.status).toBe("accepted");
    expect(r.ledger.profiles.ana).toMatchObject({ cash: 40_000, bank: 5_010_000 });
  });
  it("a replayed request gets a duplicate answer and moves no money, even after a restore", () => {
    const first = applyRequest(world(), cat, env(), ctx);
    const again = applyRequest(first.ledger, cat, env(), ctx);
    expect(again.ack.status).toBe("duplicate");
    expect(again.ledger.profiles.ana.bank).toBe(5_010_000);
    const back = normalizeLedger(JSON.parse(JSON.stringify(first.ledger)), "camp1");
    expect(applyRequest(back, cat, env(), ctx).ledger.profiles.ana.bank).toBe(5_010_000);
  });
  it("rejects a wrong campaign, someone else's character and unknown kinds, changing nothing", () => {
    const l = world();
    expect(applyRequest(l, cat, env({ id: "a", campaignId: "other" }), ctx).ack.status).toBe("rejected");
    expect(applyRequest(l, cat, env({ id: "b", characterId: "ben" }), ctx).ack.status).toBe("rejected");
    expect(applyRequest(l, cat, env({ id: "c", kind: "nonsense" as never }), ctx).ack.status).toBe("rejected");
    expect(applyRequest(l, cat, env({ id: "d", payload: { amountCents: -5 } }), ctx).ack.status).toBe("rejected");
    for (const id of ["a", "b", "c", "d"]) expect(applyRequest(l, cat, env({ id }), { ...ctx, authenticated: "zed" }).ledger.profiles.ana.cash).toBe(50_000);
  });
  it("transfers need consent and a recipient in the same campaign", () => {
    const l = world();
    const bad = applyRequest(l, cat, env({ id: "t1", kind: "transfer", payload: { amountCents: 100, toCharacterId: "ben", consent: false } }), ctx);
    expect(bad.ack.status).toBe("rejected");
    const stranger = applyRequest(l, cat, env({ id: "t2", kind: "transfer", payload: { amountCents: 100, toCharacterId: "x", consent: true } }), ctx);
    expect(stranger.ack.status).toBe("rejected");
    const good = applyRequest(l, cat, env({ id: "t3", kind: "transfer", payload: { amountCents: 100, toCharacterId: "ben", consent: true } }), ctx);
    expect(good.ack.status).toBe("accepted");
    expect(good.ledger.profiles.ben.bank).toBe(888_900);
  });
  it("a rejected request is remembered, so a replay cannot succeed later", () => {
    const l = world();
    const first = applyRequest(l, cat, env({ id: "w", kind: "withdraw", payload: { amountCents: 99_999_999, access: true } }), ctx);
    expect(first.ack.status).toBe("rejected");
    const topped = ok(setProfile(first.ledger, "ana", { bank: 999_999_999 }));
    const replay = applyRequest(topped, cat, env({ id: "w", kind: "withdraw", payload: { amountCents: 99_999_999, access: true } }), ctx);
    expect(replay.ack.status).toBe("duplicate");
    expect(replay.ledger.profiles.ana.cash).toBe(50_000);
  });
  it("early settlement detects a stale agreement version and out-of-order delivery", () => {
    let l = ok(createAgreement(world(), { id: "agr1", characterId: "ana", input: { price: 100_000, down: 10_000, term: 6, category: "personal-durable" }, assetName: "Generator", delivered: true, instanceId: "i1", actor: "GM", gmApproved: true, era: "core" }));
    const seen = l.agreements[0].version;
    l = ok(advanceTo(l, 1, "core"));
    l = ok(advanceTo({ ...l, agreements: l.agreements.map((a) => ({ ...a, version: a.version + 1 })) }, 2, "core"));
    const stale = applyRequest(l, cat, env({ id: "s1", kind: "settle-early", baseVersion: seen, payload: { agreementId: "agr1" } }), ctx);
    expect(stale.ack.status).toBe("stale");
    const current = applyRequest(l, cat, env({ id: "s2", kind: "settle-early", baseVersion: l.agreements[0].version, payload: { agreementId: "agr1" } }), ctx);
    expect(current.ack.status).toBe("accepted");
    expect(current.ledger.agreements[0].status).toBe("completed");
    expect(applyRequest(l, cat, env({ id: "s3", kind: "settle-early", payload: { agreementId: "nope" } }), ctx).ack.status).toBe("rejected");
  });
  it("a player cannot settle someone else's agreement", () => {
    const l = ok(createAgreement(world(), { id: "agr1", characterId: "ana", input: { price: 100_000, down: 10_000, term: 6, category: "personal-durable" }, assetName: "Generator", delivered: true, actor: "GM", gmApproved: true, era: "core" }));
    const r = applyRequest(ok(setProfile(l, "ben", { bank: 9_000_000 })), cat, env({ id: "s", characterId: "ben", kind: "settle-early", payload: { agreementId: "agr1" } }), { ...ctx, authenticated: "ben" });
    expect(r.ack.status).toBe("rejected");
  });
  it("a checkout needing GM approval is parked as pending, then approved or declined once", () => {
    const ctrl = marketProduct("SKU-0001")!;
    const withFin = { id: "co", kind: "checkout" as const, payload: { cart: [{ productId: ctrl.id, qty: 1 }], method: "debit", finance: { [ctrl.id]: { term: 12, down: 500 } } } };
    let l = world();
    l = { ...l, commerce: { ...l.commerce, financeable: { [ctrl.id]: "personal-durable" } } };
    const parked = applyRequest(l, cat, env(withFin), ctx);
    expect(parked.ack.status).toBe("pending");
    expect(parked.ledger.commerce.pending).toHaveLength(1);
    expect(parked.ledger.commerce.orders).toHaveLength(0);
    const done = resolvePending(parked.ledger, cat, "co", { approve: true, gmApprovedFinancing: true, era: "core", actor: "GM" });
    if ("error" in done) throw new Error(done.error);
    expect(done.ack.status).toBe("accepted");
    expect(done.ledger.commerce.orders).toHaveLength(1);
    expect(done.ledger.commerce.pending).toHaveLength(0);
    expect("error" in resolvePending(done.ledger, cat, "co", { approve: true, era: "core", actor: "GM" })).toBe(true);
    const declined = resolvePending(parked.ledger, cat, "co", { approve: false, era: "core", actor: "GM" });
    if ("error" in declined) throw new Error(declined.error);
    expect(declined.ack.status).toBe("rejected");
    expect(declined.ledger.commerce.orders).toHaveLength(0);
  });
  it("a plain cash checkout is accepted straight away and never twice", () => {
    const p = marketProduct("SKU-0001")!;
    const e = env({ id: "buy", kind: "checkout", payload: { cart: [{ productId: p.id, qty: 1 }], method: "cash" } });
    const a = applyRequest(world(), cat, e, ctx);
    expect(a.ack.status).toBe("accepted");
    expect(applyRequest(a.ledger, cat, e, ctx).ledger.commerce.orders).toHaveLength(1);
  });
});

describe("player view privacy", () => {
  const rich = () => {
    let l = world();
    l = ok(createAgreement(l, { id: "agr1", characterId: "ana", input: { price: 100_000, down: 10_000, term: 6, category: "personal-durable" }, assetName: "Generator", delivered: true, instanceId: "i1", actor: "GM", gmApproved: true, era: "core" }));
    l = ok(setProfile(l, "ana", { bank: 0, netIncome: 0, lifestyle: 0 }));
    l = ok(advanceTo(l, 3, "core"));
    return ok(repossess(l, { requestId: "r", agreementId: "agr1", recovered: true, settlement: "closed", actor: "GM", date: "d", gmReason: "SECRET GM NOTE" }));
  };
  it("shows the player their own finances, status and repossession", () => {
    const v = playerView(rich(), "ana", "core", names);
    expect(v.agreements[0]).toMatchObject({ id: "agr1", status: "repossessed", asset: "Generator" });
    expect(v.status.repo).toBe(true);
    expect(v.repossessions).toHaveLength(1);
  });
  it("never includes GM-only notes, audit entries, or another character's money", () => {
    const text = JSON.stringify(playerView(rich(), "ana", "core", names));
    expect(text).not.toContain("SECRET GM NOTE");
    expect(text).not.toContain("gmReason");
    expect(text).not.toContain("audit");
    expect(text).not.toContain("777700");
    expect(text).not.toContain("888800");
  });
  it("lists other characters by name only, as transfer recipients", () => {
    const v = playerView(rich(), "ana", "core", names);
    expect(v.recipients).toEqual([{ id: "ben", name: "Ben" }]);
  });
  it("one character's view contains none of another character's agreements, orders or history", () => {
    const v = playerView(rich(), "ben", "core", names);
    expect(v.agreements).toEqual([]);
    expect(v.repossessions).toEqual([]);
    expect(v.status.repo).toBe(false);
    expect(v.history.every((h) => h.key.includes(":ben:") || h.key.endsWith(":in") || h.key.endsWith(":out"))).toBe(true);
    expect(JSON.stringify(v)).not.toContain("agr1");
  });
  it("owned versus accessible funds when banking is unavailable", () => {
    const v = playerView(world(), "ana", "dead-zone", names);
    expect(v.balances).toMatchObject({ owned: 5_050_000, accessible: 50_000 });
  });
});

describe("character submissions", () => {
  const sub = (o: Partial<Envelope> = {}, sheet: Record<string, unknown> = { name: "Ana Reyes", occupation: "Medic" }, version = 1): Envelope =>
    env({ id: "cs-1", kind: "character-submit", payload: { sheetId: "sheet-1", version, sheet }, ...o });
  it("parks the character for the GM and changes nothing else", () => {
    const l = world();
    const r = applyRequest(l, cat, sub(), ctx);
    expect(r.ack).toMatchObject({ status: "pending", id: "cs-1" });
    expect(pendingSubmissions(r.ledger)).toHaveLength(1);
    expect(r.ledger.profiles).toEqual(l.profiles);
  });
  it("works for a character with no finance profile yet", () => {
    const r = applyRequest(world(), cat, sub({ characterId: "zed" }), { ...ctx, authenticated: "zed" });
    expect(r.ack.status).toBe("pending");
  });
  it("a replay never makes a duplicate, before or after the GM decides", () => {
    const first = applyRequest(world(), cat, sub(), ctx);
    expect(applyRequest(first.ledger, cat, sub(), ctx).ack.status).toBe("pending");
    expect(pendingSubmissions(applyRequest(first.ledger, cat, sub(), ctx).ledger)).toHaveLength(1);
    const done = resolveSubmission(first.ledger, "cs-1", { accept: true }) as { ledger: FinanceLedger };
    const again = applyRequest(done.ledger, cat, sub(), ctx);
    expect(again.ack.status).toBe("duplicate");
    expect(pendingSubmissions(again.ledger)).toHaveLength(0);
  });
  it("rejects someone else's slot, an unreadable character and an oversize one", () => {
    const l = world();
    expect(applyRequest(l, cat, sub({ characterId: "ben" }), ctx).ack.status).toBe("rejected");
    expect(applyRequest(l, cat, sub({ id: "x", payload: { sheetId: "s", sheet: "no" } }), ctx).ack.status).toBe("rejected");
    const big = applyRequest(l, cat, sub({ id: "y" }, { name: "x".repeat(MAX_SUBMISSION_BYTES) }), ctx);
    expect(big.ack.status).toBe("rejected");
    expect(big.ack.message).toContain("too large");
    expect(pendingSubmissions(big.ledger)).toHaveLength(0);
  });
  it("a newer version replaces the waiting one, and the old request is answered stale", () => {
    const a = applyRequest(world(), cat, sub(), ctx).ledger;
    const b = applyRequest(a, cat, sub({ id: "cs-2" }, { name: "Ana v2" }, 2), ctx);
    expect(pendingSubmissions(b.ledger).map((p) => p.id)).toEqual(["cs-2"]);
    expect(b.ledger.commerce.acks["cs-1"].status).toBe("stale");
  });
  it("accept and decline answer the player, carry the reason, and cannot run twice", () => {
    const l = applyRequest(world(), cat, sub(), ctx).ledger;
    const no = resolveSubmission(l, "cs-1", { accept: false, reason: "Not in this campaign" }) as { ack: { status: string; message: string }; ledger: FinanceLedger };
    expect(no.ack.status).toBe("rejected");
    expect(no.ack.message).toContain("Not in this campaign");
    expect(resolveSubmission(no.ledger, "cs-1", { accept: true })).toEqual({ error: "That character is no longer waiting." });
    expect(playerView(no.ledger, "ana", "core", names).acks.find((x) => x.id === "cs-1")?.status).toBe("rejected");
  });
});
