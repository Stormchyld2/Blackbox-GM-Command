/**
 * CF-05 verification across the whole money path: banking, marketplace checkout, monthly processing, persistence and the
 * player view, driven by a seeded random sequence so any failure can be replayed from its seed.
 */
import { describe, expect, it } from "vitest";
import { market } from "@blackbox/rules";
import { adjustBalance, advanceTo, applyRequest, emptyLedger, normalizeLedger, playerView, setProfile, type Envelope, type FinanceLedger, type Result } from "./index";

const ok = (r: Result): FinanceLedger => { if (!r.ok) throw new Error(r.error); return r.ledger; };
const IDS = ["ana", "ben", "cai"];
const names = { ana: "Ana", ben: "Ben", cai: "Cai" };
const cheap = market.products.filter((p) => p.stock > 5 && !p.gmApproval && !p.freightQuote && p.shippingClass === "parcel" && p.kind === "equipment" && p.priceCents > 500 && p.priceCents < 30_000);
const lookup = (id: string) => market.products.find((p) => p.id === id);

function rng(seed: number) { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 2 ** 32; }; }
const world = () => {
  let l = emptyLedger("camp");
  l = ok(setProfile(l, "ana", { cash: 80_000, bank: 900_000, netIncome: 400_000, lifestyle: 260_000 }));
  l = ok(setProfile(l, "ben", { cash: 20_000, bank: 300_000, netIncome: 250_000, lifestyle: 240_000 }));
  l = ok(setProfile(l, "cai", { cash: 0, bank: 50_000, netIncome: 0, lifestyle: 0 }));
  return l;
};
const total = (l: FinanceLedger) => IDS.reduce((t, id) => t + l.profiles[id].cash + l.profiles[id].bank, 0);
const IN = new Set(["income"]);
const OUT = new Set(["expense", "installment", "down", "settle", "arrears", "debit", "cash-payment"]);

/** One random step. Returns the envelope used, if the step was a player request. */
function step(l: FinanceLedger, r: () => number, n: number): { l: FinanceLedger; env?: Envelope; who?: string } {
  const who = IDS[Math.floor(r() * IDS.length)];
  const amount = Math.max(1, Math.floor(r() * 60_000));
  const kind = Math.floor(r() * 5);
  if (kind === 4) return { l: ok(advanceTo(l, l.cycle + 1, "core")) };
  const id = `q-${n}`;
  const base = { id, campaignId: "camp", characterId: who };
  const env: Envelope =
    kind === 0 ? { ...base, kind: "deposit", payload: { amountCents: amount, access: true } }
    : kind === 1 ? { ...base, kind: "withdraw", payload: { amountCents: amount, access: true } }
    : kind === 2 ? { ...base, kind: "transfer", payload: { amountCents: amount, toCharacterId: IDS.find((x) => x !== who), consent: true } }
    : { ...base, kind: "checkout", payload: { cart: [{ productId: cheap[Math.floor(r() * cheap.length)].id, qty: 1 }], method: r() < 0.5 ? "cash" : "debit" } };
  return { l: applyRequest(l, lookup, env, { authenticated: who, era: "core" }).ledger, env, who };
}

describe("CF-05 money invariants over random play", () => {
  for (const seed of [1, 7, 42, 2026, 90210]) {
    it(`seed ${seed}: money is conserved, never negative, replays change nothing, persistence is lossless`, () => {
      const r = rng(seed);
      let l = world();
      const sent: { env: Envelope; who: string }[] = [];
      for (let n = 0; n < 250; n++) {
        const before = l, tBefore = total(before);
        const s = step(l, r, n);
        l = s.l;
        if (s.env) sent.push({ env: s.env, who: s.who! });
        // no balance is ever negative
        for (const id of IDS) { expect(l.profiles[id].cash, `${id} cash step ${n}`).toBeGreaterThanOrEqual(0); expect(l.profiles[id].bank, `${id} bank step ${n}`).toBeGreaterThanOrEqual(0); }
        // total money across characters moves only by journaled income and spending
        const fresh = l.journal.filter((j) => !before.journal.some((b) => b.key === j.key));
        const delta = fresh.reduce((t, j) => t + (IN.has(j.kind) ? j.amount : OUT.has(j.kind) ? -j.amount : 0), 0);
        expect(total(l) - tBefore, `total delta step ${n} (${s.env?.kind ?? "advance"})`).toBe(delta);
        // a lossless save and load every so often
        if (n % 25 === 0) {
          const once = normalizeLedger(JSON.parse(JSON.stringify(l)), "camp"); // loading fills defaults, then must be stable
          expect(normalizeLedger(JSON.parse(JSON.stringify(once)), "camp")).toEqual(once);
          expect(once.profiles).toEqual(l.profiles);
          expect(once.journal.map((j) => [j.key, j.amount, j.kind])).toEqual(l.journal.map((j) => [j.key, j.amount, j.kind]));
          expect(Object.keys(once.commerce.acks)).toEqual(Object.keys(l.commerce.acks));
          expect(once.commerce.orders.length).toBe(l.commerce.orders.length);
        }
      }
      // delivering every request a second time (retries, replays, a restored phone queue) changes nothing at all
      const snapshot = JSON.stringify(l);
      for (const { env, who } of sent) l = applyRequest(l, lookup, env, { authenticated: who, era: "core" }).ledger;
      expect(JSON.stringify(l)).toBe(snapshot);
      // and another campaign's restore never picks any of it up
      const other = normalizeLedger(JSON.parse(snapshot), "someone-elses-campaign");
      expect(other.journal).toEqual([]);
      expect(other.agreements).toEqual([]);
      expect(other.profiles).toEqual({});
      expect(other.campaignId).toBe("someone-elses-campaign");
      expect(Object.keys(other.commerce.acks)).toEqual([]);
    });
  }
});

describe("CF-05 player view never leaks, whatever happened", () => {
  it("GM-only text, other characters' figures and audit notes are absent from every character's view", () => {
    const r = rng(5);
    let l = world();
    l = ok(adjustBalance(l, { requestId: "adj", characterId: "ben", account: "bank", delta: 123_456, note: "GM-SECRET-ADJUST", actor: "GM" }));
    for (let n = 0; n < 120; n++) l = step(l, r, n).l;
    l = ok(adjustBalance(l, { requestId: "adj2", characterId: "cai", account: "cash", delta: 1_000, note: "GM-SECRET-ADJUST-2", actor: "GM" }));
    for (const id of IDS) {
      const text = JSON.stringify(playerView(l, id, "core", names));
      for (const bad of ["GM-SECRET", "gmReason", "audit", "gmNote"]) expect(text, `${id} view leaks ${bad}`).not.toContain(bad);
      const v = playerView(l, id, "core", names);
      expect(v.characterId).toBe(id);
      expect(v.recipients.map((x) => x.id).sort()).toEqual(IDS.filter((x) => x !== id).sort());
      expect(Object.keys(v.recipients[0]).sort()).toEqual(["id", "name"]); // identity only: never a balance
      for (const h of v.history) expect(h).not.toHaveProperty("characterId"); // history carries no other person's id by itself
      for (const o of v.orders) expect(l.commerce.orders.find((x) => x.id === o.id)!.characterId).toBe(id);
      for (const a of v.acks) expect(a.characterId).toBe(id);
    }
  });
});
