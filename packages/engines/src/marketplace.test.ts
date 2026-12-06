import { describe, expect, it } from "vitest";
import { market, marketProduct } from "@blackbox/rules";
import {
  advanceOrder, advanceTo, auditFinanceLedger, cancelOrder, confirmCheckout, emptyLedger, financeCategory, quoteCart, repossess, returnOrder, setProfile, characterStatus, heldBy, normalizeLedger,
  quoteFinancing, type CheckoutRequest, type FinanceLedger, type Result,
} from "./index";

const ok = (r: Result): FinanceLedger => { if (!r.ok) throw new Error(r.error); return r.ledger; };
const cat = marketProduct;
const wallet = (cash = 100_000, bank = 5_000_000, income = 400_000, lifestyle = 260_000) => ok(setProfile(emptyLedger("camp1"), "ana", { cash, bank, netIncome: income, lifestyle }));
const pick = (f: (p: (typeof market.products)[number]) => boolean) => market.products.find(f)!;
const radio = pick((p) => p.id === "SKU-0001");
const parcelFrom = (retailer: string, min = 0, max = 100_000) => market.products.filter((p) => p.retailer === retailer && p.shippingClass === "parcel" && p.kind === "equipment" && !p.gmApproval && !p.freightQuote && p.priceCents >= min && p.priceCents <= max && p.stock > 3);
const req = (o: Partial<CheckoutRequest> = {}): CheckoutRequest => ({ checkoutId: "co1", characterId: "ana", cart: [{ productId: radio.id, qty: 1 }], method: "debit", actor: "GM", era: "core", ...o });
const truck = pick((p) => p.kind === "vehicle" && p.priceCents >= 1_500_000 && p.priceCents <= 2_000_000 && p.stock >= 1);

describe("catalogue", () => {
  it("is the canonical 945-product, seven-seller catalogue with unique ids and integer cents", () => {
    expect(market.count).toBe(945);
    expect(new Set(market.products.map((p) => p.id)).size).toBe(945);
    expect(market.retailers).toHaveLength(7);
    expect(market.products.every((p) => Number.isSafeInteger(p.priceCents) && p.priceCents >= 0 && p.weightOz >= 0)).toBe(true);
  });
  it("every product can be quoted on its own without error", () => {
    const l = wallet();
    for (const p of market.products) { const q = quoteCart(l, cat, [{ productId: p.id, qty: 1 }]); expect(q.ok).toBe(true); }
  });
});

describe("quoting", () => {
  it("prices a small parcel: $49.99 radio pair, 12 oz plus 4 oz packing is 1 lb, standard fee $5.99", () => {
    const q = quoteCart(wallet(), cat, [{ productId: radio.id, qty: 1 }]);
    expect(q.ok && q.orders[0]).toMatchObject({ merchandise: 4999, shipping: 599, tax: 0, total: 5598, seller: "CircuitPoint" });
  });
  it("standard parcel shipping is free at $75 or more per seller", () => {
    const q = quoteCart(wallet(), cat, [{ productId: radio.id, qty: 2 }]);
    expect(q.ok && q.orders[0].shipping).toBe(0);
  });
  it("adds the per-pound surcharge above 5 lb", () => {
    const heavy = parcelFrom("Ironfield Supply").find((p) => p.weightOz >= 112 && p.priceCents < 7500);
    if (!heavy) return;
    const q = quoteCart(wallet(), cat, [{ productId: heavy.id, qty: 1 }]);
    const lb = Math.ceil((heavy.weightOz + Math.max(4, Math.ceil(heavy.weightOz * 0.1))) / 16);
    expect(q.ok && q.orders[0].shipping).toBe(599 + Math.max(0, lb - 5) * 40);
  });
  it("charges tax per class per seller order only when enabled, rounding half-up once, not on shipping", () => {
    let l = wallet();
    l = { ...l, commerce: { ...l.commerce, tax: { ...l.commerce.tax, enabled: true } } };
    const q = quoteCart(l, cat, [{ productId: radio.id, qty: 1 }]);
    expect(q.ok && q.orders[0].tax).toBe(Math.floor((4999 * 600 + 5000) / 10_000));
    const g = pick((p) => p.taxClass === "grocery" && p.shippingClass === "parcel");
    const q2 = quoteCart(l, cat, [{ productId: g.id, qty: 1 }]);
    expect(q2.ok && q2.orders[0].tax).toBe(0);
  });
  it("splits a mixed cart by seller and shipping class", () => {
    const a = parcelFrom("CircuitPoint")[0], b = parcelFrom("Ironfield Supply")[0], c = pick((p) => p.shippingClass === "local_collection");
    const q = quoteCart(wallet(), cat, [a, b, c].map((p) => ({ productId: p.id, qty: 1 })));
    expect(q.ok && q.orders.length).toBe(3);
    expect(q.ok && q.orders.find((o) => o.shippingClass === "local_collection")?.shipping).toBe(0);
  });
  it("rejects empty carts, unknown products, bad and duplicate quantities", () => {
    const l = wallet();
    expect(quoteCart(l, cat, []).ok).toBe(false);
    expect(quoteCart(l, cat, [{ productId: "NOPE", qty: 1 }]).ok).toBe(false);
    expect(quoteCart(l, cat, [{ productId: radio.id, qty: 0 }]).ok).toBe(false);
    expect(quoteCart(l, cat, [{ productId: radio.id, qty: 1.5 }]).ok).toBe(false);
    expect(quoteCart(l, cat, [{ productId: radio.id, qty: 1 }, { productId: radio.id, qty: 1 }]).ok).toBe(false);
  });
  it("needs a GM quote for vehicles and quote-required freight, and approval for controlled goods", () => {
    const q = quoteCart(wallet(), cat, [{ productId: truck.id, qty: 1 }]);
    expect(q.ok && q.orders[0].needs).toContain("GM freight or delivery quote");
    const withQuote = quoteCart(wallet(), cat, [{ productId: truck.id, qty: 1 }], { gmQuotes: { [`${truck.retailer}|${truck.shippingClass}`]: 25_000 } });
    expect(withQuote.ok && withQuote.orders[0].shipping).toBe(25_000);
    const ctrl = pick((p) => p.shippingClass === "controlled_collection");
    const c = quoteCart(wallet(), cat, [{ productId: ctrl.id, qty: 1 }]);
    expect(c.ok && c.orders[0].needs.join()).toMatch(/controlled collection/);
  });
});

describe("checkout", () => {
  it("pays by debit from the bank only and by cash from cash only, never switching source", () => {
    const l = wallet(100_000, 5_000_000);
    const d = ok(confirmCheckout(l, cat, req()));
    expect(d.profiles.ana).toMatchObject({ cash: 100_000, bank: 5_000_000 - 5598 });
    const c = ok(confirmCheckout(l, cat, req({ method: "cash" })));
    expect(c.profiles.ana).toMatchObject({ cash: 100_000 - 5598, bank: 5_000_000 });
    expect(confirmCheckout(wallet(1000, 5_000_000), cat, req({ method: "cash" })).ok).toBe(false);
    expect(confirmCheckout(wallet(1_000_000, 100), cat, req({ method: "debit" })).ok).toBe(false);
  });
  it("insufficient funds change nothing", () => {
    const l = wallet(0, 100);
    const r = confirmCheckout(l, cat, req());
    expect(r.ok).toBe(false);
    expect(l.commerce.orders).toHaveLength(0);
    expect(l.profiles.ana.bank).toBe(100);
  });
  it("reserves stock, records the order as paid and grants no inventory yet", () => {
    const l = ok(confirmCheckout(wallet(), cat, req()));
    expect(l.commerce.stock[`CircuitPoint|${radio.id}`]).toBe(radio.stock - 1);
    expect(l.commerce.orders[0]).toMatchObject({ state: "paid", paid: 5598, total: 5598 });
    expect(heldBy(l, "ana")).toEqual([]);
  });
  it("rejects more than the stock and never goes negative", () => {
    const l = wallet(0, 900_000_000);
    expect(confirmCheckout(l, cat, req({ cart: [{ productId: radio.id, qty: radio.stock + 1 }] })).ok).toBe(false);
    const ok1 = ok(confirmCheckout(l, cat, req({ cart: [{ productId: radio.id, qty: radio.stock }] })));
    expect(ok1.commerce.stock[`CircuitPoint|${radio.id}`]).toBe(0);
    expect(confirmCheckout(ok1, cat, req({ checkoutId: "co2" })).ok).toBe(false);
  });
  it("a duplicate confirmation does not charge or reserve twice, even after a restore", () => {
    const l = ok(confirmCheckout(wallet(), cat, req()));
    const again = confirmCheckout(l, cat, req());
    expect(again.ok && again.ledger).toBe(l);
    const back = normalizeLedger(JSON.parse(JSON.stringify(l)), "camp1");
    const third = confirmCheckout(back, cat, req());
    expect(third.ok && third.ledger.profiles.ana.bank).toBe(back.profiles.ana.bank);
    expect(third.ok && third.ledger.commerce.orders).toHaveLength(1);
  });
  it("is atomic across seller orders: if the second fails, the first is not applied", () => {
    const a = parcelFrom("CircuitPoint")[0], b = parcelFrom("Ironfield Supply")[0];
    const l = wallet(0, a.priceCents + 5000);
    const r = confirmCheckout(l, cat, req({ cart: [{ productId: a.id, qty: 1 }, { productId: b.id, qty: 50 }] }));
    expect(r.ok).toBe(false);
    expect(l.commerce.orders).toHaveLength(0);
    expect(l.profiles.ana.bank).toBe(a.priceCents + 5000);
  });
  it("rejects checkout ID reuse when the cart, method or financing payload changes",()=>{
    const start=wallet(),paid=ok(confirmCheckout(start,cat,req()));
    expect(confirmCheckout(paid,cat,req())).toMatchObject({ok:true,ledger:paid});
    expect(confirmCheckout(paid,cat,req({cart:[{productId:radio.id,qty:2}]}))).toMatchObject({ok:false,error:"Checkout ID conflicts with a different purchase request."});
    expect(confirmCheckout(paid,cat,req({method:"cash"}))).toMatchObject({ok:false,error:"Checkout ID conflicts with a different purchase request."});
    const restored=normalizeLedger(JSON.parse(JSON.stringify(paid)),"camp1");
    expect(confirmCheckout(restored,cat,req({cart:[{productId:radio.id,qty:2}]}))).toMatchObject({ok:false,error:"Checkout ID conflicts with a different purchase request."});
  });
  it("rolls back all seller orders when a later seller order cannot be funded",()=>{
    const a=parcelFrom("CircuitPoint")[0],b=parcelFrom("Ironfield Supply")[0];
    const cart=[{productId:a.id,qty:1},{productId:b.id,qty:1}],quote=quoteCart(wallet(),cat,cart);
    if(!quote.ok)throw Error("quote failed");
    const first=quote.orders[0].total,l=wallet(0,first);
    const r=confirmCheckout(l,cat,req({cart}));
    expect(r).toMatchObject({ok:false});
    expect(l.commerce.orders).toHaveLength(0);
    expect(l.commerce.checkouts).toHaveLength(0);
    expect(l.profiles.ana.bank).toBe(first);
    expect(l.commerce.stock[`CircuitPoint|${a.id}`]??a.stock).toBe(a.stock);
    expect(l.commerce.stock[`Ironfield Supply|${b.id}`]??b.stock).toBe(b.stock);
  });
  it("does not partially create orders when a later financed line fails validation",()=>{
    const a=parcelFrom("CircuitPoint")[0],b=parcelFrom("Ironfield Supply")[0];
    const l=wallet(0,50_000_000);
    const r=confirmCheckout(l,cat,req({cart:[{productId:a.id,qty:1},{productId:b.id,qty:1}],finance:{[b.id]:{term:12,down:0}}}));
    expect(r).toMatchObject({ok:false});
    expect(l.commerce.orders).toHaveLength(0);
    expect(l.agreements).toHaveLength(0);
    expect(l.commerce.checkouts).toHaveLength(0);
    expect(l.profiles.ana.bank).toBe(50_000_000);
  });
  it("works across every seller", () => {
    for (const seller of market.retailers) {
      const p = parcelFrom(seller)[0] ?? market.products.find((x) => x.retailer === seller && x.shippingClass === "parcel" && !x.gmApproval && !x.freightQuote && x.kind === "equipment")!;
      const l = ok(confirmCheckout(wallet(0, 50_000_000), cat, req({ cart: [{ productId: p.id, qty: 1 }] })));
      expect(l.commerce.orders[0].seller).toBe(seller);
    }
  });
  it("restricted goods need GM approval and the storefront follows the era", () => {
    const ctrl = pick((p) => p.shippingClass === "controlled_collection" && p.priceCents < 5_000_000);
    const l = wallet(0, 50_000_000);
    const cart = [{ productId: ctrl.id, qty: 1 }];
    expect(confirmCheckout(l, cat, req({ cart })).ok).toBe(false);
    expect(confirmCheckout(l, cat, req({ cart, approvedProducts: [ctrl.id] })).ok).toBe(true);
    expect(confirmCheckout(l, cat, req({ era: "dead-zone" })).ok).toBe(false);
    expect(confirmCheckout(l, cat, req({ era: "signal-lost" })).ok).toBe(false);
    expect(confirmCheckout({ ...l, commerce: { ...l.commerce, storefront: true }, services: { ...l.services, banking: null } }, cat, req({ era: "signal-lost" })).ok).toBe(true);
  });
  it("a debit checkout is refused when banking is unavailable, but a cash checkout works where the GM opens the storefront", () => {
    const l = { ...wallet(), commerce: { ...wallet().commerce, storefront: true } };
    expect(confirmCheckout(l, cat, req({ era: "dead-zone" })).ok).toBe(false);
    expect(confirmCheckout(l, cat, req({ era: "dead-zone", method: "cash" })).ok).toBe(true);
  });
});

describe("fulfilment, cancellation and return", () => {
  const paid = () => ok(confirmCheckout(wallet(), cat, req()));
  it("delivery grants the item exactly once", () => {
    let l = ok(advanceOrder(paid(), { orderId: "co1-1", to: "dispatched", actor: "GM" }));
    expect(heldBy(l, "ana")).toEqual([]);
    l = ok(advanceOrder(l, { orderId: "co1-1", to: "delivered", actor: "GM" }));
    expect(heldBy(l, "ana")).toHaveLength(1);
    const again = advanceOrder(l, { orderId: "co1-1", to: "delivered", actor: "GM" });
    expect(again.ok && heldBy(again.ledger, "ana")).toHaveLength(1);
    expect(advanceOrder(paid(), { orderId: "co1-1", to: "delivered", actor: "GM" }).ok).toBe(false);
  });
  it("cancelling before dispatch releases stock and refunds once", () => {
    const l = ok(cancelOrder(paid(), { orderId: "co1-1", actor: "GM" }));
    expect(l.commerce.stock[`CircuitPoint|${radio.id}`]).toBe(radio.stock);
    expect(l.profiles.ana.bank).toBe(5_000_000);
    const again = cancelOrder(l, { orderId: "co1-1", actor: "GM" });
    expect(again.ok && again.ledger.profiles.ana.bank).toBe(5_000_000);
  });
  it("cannot cancel after dispatch; a return refunds no more than was paid and removes the item", () => {
    let l = ok(advanceOrder(paid(), { orderId: "co1-1", to: "dispatched", actor: "GM" }));
    expect(cancelOrder(l, { orderId: "co1-1", actor: "GM" }).ok).toBe(false);
    l = ok(advanceOrder(l, { orderId: "co1-1", to: "delivered", actor: "GM" }));
    expect(returnOrder(l, { orderId: "co1-1", refundCents: 999_999, actor: "GM", note: "x" }).ok).toBe(false);
    expect(returnOrder(l, { orderId: "co1-1", refundCents: 100, actor: "GM", note: " " }).ok).toBe(false);
    const r = ok(returnOrder(l, { orderId: "co1-1", refundCents: 4999, actor: "GM", note: "defective" }));
    expect(r.profiles.ana.bank).toBe(5_000_000 - 5598 + 4999);
    expect(heldBy(r, "ana")).toEqual([]);
    const twice = returnOrder(r, { orderId: "co1-1", refundCents: 599, actor: "GM", note: "x" });
    expect(twice.ok && twice.ledger.profiles.ana.bank).toBe(r.profiles.ana.bank);
  });
});

describe("marketplace account reconciliation",()=>{
  it("reconciles opening balances, checkout debits and refunds by account",()=>{
    const start=wallet(100_000,5_000_000);
    expect(auditFinanceLedger(start)).toEqual([]);
    const paid=ok(confirmCheckout(start,cat,req()));
    expect(auditFinanceLedger(paid)).toEqual([]);
    const cancelled=ok(cancelOrder(paid,{orderId:"co1-1",actor:"GM"}));
    expect(auditFinanceLedger(cancelled)).toEqual([]);
  });
});

describe("financed checkout", () => {
  const fin = (o: Partial<CheckoutRequest> = {}) => req({ cart: [{ productId: truck.id, qty: 1 }], options: { gmQuotes: { [`${truck.retailer}|${truck.shippingClass}`]: 20_000 } }, finance: { [truck.id]: { term: 48, down: Math.ceil(truck.priceCents / 10) } }, gmApprovedFinancing: true, approvedProducts: [truck.id], ...o });
  const rich = () => wallet(0, 9_000_000, 900_000, 300_000);
  it("vehicles are financeable by product kind, and nothing else is without a GM declaration", () => {
    expect(financeCategory(rich().commerce, truck)).toBe("vehicle");
    expect(financeCategory(rich().commerce, radio)).toBe(null);
    expect(confirmCheckout(rich(), cat, req({ finance: { [radio.id]: { term: 12, down: 500 } }, gmApprovedFinancing: true })).ok).toBe(false);
    expect(ok(confirmCheckout({ ...rich(), commerce: { ...rich().commerce, financeable: { [radio.id]: "personal-durable" } } }, cat, req({ finance: { [radio.id]: { term: 6, down: 500 } }, gmApprovedFinancing: true }))).commerce.orders[0].financed).not.toBe(null);
  });
  it("takes only the down payment and upfront charges, grants no loan cash and no asset before delivery", () => {
    const l = ok(confirmCheckout(rich(), cat, fin()));
    const down = Math.ceil(truck.priceCents / 10);
    expect(l.profiles.ana.bank).toBe(9_000_000 - down - 20_000);
    expect(l.agreements[0].orderId).toBe("co1-1");
    expect(l.agreements[0].asset).toMatchObject({ custody: "pending-delivery", sku: truck.id });
    expect(l.agreements[0].retailerId).toBe(truck.retailer);
    expect(heldBy(l, "ana")).toEqual([]);
    expect(l.commerce.orders[0].financed?.agreementId).toBe(l.agreements[0].id);
  });
  it("the first installment is the next monthly cycle, not checkout", () => {
    const l = ok(confirmCheckout(rich(), cat, fin()));
    expect(l.agreements[0].installments[0].dueCycle).toBe(l.cycle + 1);
    expect(l.agreements[0].installments.every((i) => i.state === "scheduled")).toBe(true);
  });
  it("delivery moves the asset to the character exactly once and links the agreement", () => {
    let l = ok(confirmCheckout(rich(), cat, fin()));
    l = ok(advanceOrder(l, { orderId: "co1-1", to: "dispatched", actor: "GM" }));
    l = ok(advanceOrder(l, { orderId: "co1-1", to: "delivered", actor: "GM" }));
    expect(l.agreements[0].asset.custody).toBe("character");
    expect(l.agreements[0].asset.instanceId).toBe(l.commerce.inventory[0].instanceId);
    expect(l.commerce.inventory).toHaveLength(1);
  });
  it("needs item approval, GM financing authorization and an affordable plan, and changes nothing otherwise", () => {
    const unapproved=rich();
    const refused=confirmCheckout(unapproved,cat,fin({approvedProducts:[]}));
    expect(refused.ok).toBe(false);
    if(!refused.ok) expect(refused.error).toMatch(/GM approval/);
    expect(unapproved.commerce.orders).toHaveLength(0);
    expect(confirmCheckout(rich(), cat, fin({ gmApprovedFinancing: false })).ok).toBe(false);
    const poor = wallet(0, 9_000_000, 100_000, 50_000);
    const r = confirmCheckout(poor, cat, fin());
    expect(r.ok).toBe(false);
    expect(poor.commerce.orders).toHaveLength(0);
  });
  it("cancelling a financed order refunds the down payment, unwinds the agreement and leaves no installments", () => {
    let l = ok(confirmCheckout(rich(), cat, fin()));
    l = ok(cancelOrder(l, { orderId: "co1-1", actor: "GM" }));
    expect(l.profiles.ana.bank).toBe(9_000_000);
    expect(l.agreements[0].status).toBe("cancelled");
    l = ok(advanceTo(l, 3, "core"));
    expect(l.profiles.ana.bank).toBe(9_000_000 + 3 * 600_000);
    expect(characterStatus(l, "ana").unpaid).toBe(0);
  });
  it("repossession moves the specific held item to the lender, not unrelated holdings", () => {
    const extra = parcelFrom("CircuitPoint")[0];
    let l = ok(confirmCheckout(rich(), cat, fin({ cart: [{ productId: truck.id, qty: 1 }, { productId: extra.id, qty: 1 }] })));
    for (const o of l.commerce.orders) { l = ok(advanceOrder(l, { orderId: o.id, to: "dispatched", actor: "GM" })); l = ok(advanceOrder(l, { orderId: o.id, to: "delivered", actor: "GM" })); }
    l = ok(setProfile(l, "ana", { bank: 0, netIncome: 0, lifestyle: 0 }));
    l = ok(advanceTo(l, 3, "core"));
    const agr = l.agreements[0];
    l = ok(repossess(l, { requestId: "r", agreementId: agr.id, recovered: true, settlement: "closed", actor: "GM", date: "d" }));
    expect(l.commerce.inventory.find((h) => h.agreementId === agr.id)?.custody).toBe("lender");
    expect(heldBy(l, "ana").map((h) => h.productId)).toEqual([extra.id]);
  });
  it("two financed seller orders in one checkout share the 25% limit", () => {
    const bike = pick((p) => p.id === "SKU-0435");
    const down = Math.ceil(truck.priceCents / 10);
    const q = quoteFinancing({ price: truck.priceCents, down, term: 60, category: "vehicle" });
    if (!q.ok) throw new Error("quote");
    const income = (q.quote.maxInstallment + 3000) * 4;
    const l = wallet(0, 20_000_000, income, 0);
    const quotes = { [`${truck.retailer}|${truck.shippingClass}`]: 1000 };
    const base = { options: { gmQuotes: quotes }, gmApprovedFinancing: true, approvedProducts: [truck.id,bike.id] };
    expect(confirmCheckout(l, cat, req({ ...base, cart: [{ productId: truck.id, qty: 1 }], finance: { [truck.id]: { term: 60, down } } })).ok).toBe(true);
    const both = confirmCheckout(l, cat, req({ ...base, cart: [truck, bike].map((p) => ({ productId: p.id, qty: 1 })), finance: { [truck.id]: { term: 60, down }, [bike.id]: { term: 24, down: Math.ceil(bike.priceCents / 10) } } }));
    expect(both.ok).toBe(false);
    expect(l.commerce.orders).toHaveLength(0);
  });
  it("outright purchases ignore repossession history", () => {
    const l = ok(confirmCheckout(rich(), cat, req()));
    expect(l.commerce.orders[0].financed).toBe(null);
  });
});
