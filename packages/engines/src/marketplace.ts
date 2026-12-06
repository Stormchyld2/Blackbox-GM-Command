/**
 * Marketplace checkout on the Cindrix Financial ledger (notes/MARKETPLACE-OPERATIONS.md, F17, F18, F18B). Pure and
 * integer-only: a cart is quoted into seller orders, confirmed atomically against the ledger (wallet, stock, financing),
 * and moved through delivery, collection, cancellation and return. The catalogue is passed in, never copied. Defaults
 * (tax, shipping fees, free-shipping threshold) are the proposed working defaults of the operations note.
 */
import { type FinancingAgreement, type PurchaseCategory, quoteFinancing } from "./financing";
import {
  type CommerceState, type FinanceLedger, type Holding, type Order, type OrderLine, type OrderState, type Result, type EraKey, createAgreement, deliverAsset, effectiveServices,
} from "./financeLedger";

export interface Product {
  id: string; name: string; retailer: string; priceCents: number; weightOz: number;
  shippingClass: string; taxClass: string; stock: number; kind: string; gmApproval: boolean; freightQuote: boolean;
}
export type Catalogue = (productId: string) => Product | undefined;

export const SHIPPING_DEFAULTS = {
  parcel: { fee: 599, perLbAbove: 5, perLb: 40, expeditedFee: 1299, expeditedPerLb: 75 },
  heavy_parcel: { fee: 2499, perLbAbove: 40, perLb: 60 },
  freight: { fee: 8900, perLbAbove: 70, perLb: 35, maxLb: 500 },
  freeParcelSubtotal: 7500,
} as const;
const OZ = 16;
const COLLECTION = new Set(["local_collection", "controlled_collection"]);

export interface CartLine { productId: string; qty: number }
export interface SellerOrderQuote {
  seller: string; shippingClass: string; lines: (OrderLine & { weightOz: number; taxClass: string })[];
  merchandise: number; tax: number; shipping: number; total: number;
  /** Things the GM must settle before this order can be confirmed. */
  needs: string[];
}
export interface CheckoutOptions { expedited?: boolean; /** GM quotes in cents, keyed `seller|shippingClass`, for freight, expedited heavy/freight and any quote-required line. */ gmQuotes?: Record<string, number> }

const key = (seller: string, productId: string) => `${seller}|${productId}`;
export const stockOf = (c: CommerceState, p: Product) => c.stock[key(p.retailer, p.id)] ?? p.stock;
/** Storefronts: Core live; Signal Lost and Dead Zone offline unless the GM switches them on. */
export const storefrontOpen = (l: FinanceLedger, era: EraKey) => l.commerce.storefront ?? era === "core";
const halfUp = (n: number, bp: number) => Math.floor((n * bp + 5000) / 10_000);

/** Split a cart by seller and shipping class and price each order: merchandise, tax per class, shipping, free-shipping and quote rules. */
export function quoteCart(l: FinanceLedger, cat: Catalogue, cart: CartLine[], opts: CheckoutOptions = {}): { ok: true; orders: SellerOrderQuote[] } | { ok: false; error: string } {
  if (!cart.length) return { ok: false, error: "The cart is empty." };
  const groups = new Map<string, SellerOrderQuote>();
  const seen = new Set<string>();
  for (const [i, line] of cart.entries()) {
    const p = cat(line.productId);
    if (!p) return { ok: false, error: `Unknown product ${line.productId}.` };
    if (!Number.isSafeInteger(line.qty) || line.qty < 1 || line.qty > 10_000) return { ok: false, error: `Invalid quantity for ${p.name}.` };
    if (seen.has(line.productId)) return { ok: false, error: `${p.name} appears twice. Combine the quantities.` };
    seen.add(line.productId);
    const g = `${p.retailer}|${p.shippingClass}`;
    if (!groups.has(g)) groups.set(g, { seller: p.retailer, shippingClass: p.shippingClass, lines: [], merchandise: 0, tax: 0, shipping: 0, total: 0, needs: [] });
    const q = groups.get(g)!;
    q.lines.push({ lineId: `L${i + 1}`, productId: p.id, name: p.name, qty: line.qty, unitCents: p.priceCents, weightOz: p.weightOz, taxClass: p.taxClass });
  }
  const t = l.commerce.tax;
  for (const [g, q] of groups) {
    q.merchandise = q.lines.reduce((s, x) => s + x.unitCents * x.qty, 0);
    if (t.enabled) {
      const byClass = new Map<string, number>();
      for (const x of q.lines) byClass.set(x.taxClass, (byClass.get(x.taxClass) ?? 0) + x.unitCents * x.qty);
      for (const [cls, sub] of byClass) q.tax += halfUp(sub, cls === "grocery" ? t.groceryBp : cls === "medical" ? t.medicalBp : t.generalBp);
    }
    const oz = q.lines.reduce((s, x) => s + x.weightOz * x.qty, 0);
    const needsQuote = q.lines.some((x) => cat(x.productId)?.freightQuote || cat(x.productId)?.kind !== "equipment");
    const gm = opts.gmQuotes?.[g];
    if (COLLECTION.has(q.shippingClass)) q.shipping = 0;
    else if (needsQuote || q.shippingClass === "freight" && (oz + Math.max(0, Math.ceil(oz * 0.05))) / OZ > SHIPPING_DEFAULTS.freight.maxLb) {
      if (gm === undefined) q.needs.push("GM freight or delivery quote");
      else q.shipping = gm;
    } else if (q.shippingClass === "parcel") {
      const pack = Math.max(4, Math.ceil(oz * 0.1));
      const lb = Math.ceil((oz + pack) / OZ);
      const s = SHIPPING_DEFAULTS.parcel;
      if (opts.expedited) q.shipping = s.expeditedFee + Math.max(0, lb - s.perLbAbove) * s.expeditedPerLb;
      else q.shipping = q.merchandise >= SHIPPING_DEFAULTS.freeParcelSubtotal ? 0 : s.fee + Math.max(0, lb - s.perLbAbove) * s.perLb;
    } else if (opts.expedited) {
      if (gm === undefined) q.needs.push("GM expedited quote");
      else q.shipping = gm;
    } else if (q.shippingClass === "heavy_parcel") {
      const s = SHIPPING_DEFAULTS.heavy_parcel;
      const lb = Math.ceil((oz + Math.max(4, Math.ceil(oz * 0.1))) / OZ);
      q.shipping = s.fee + Math.max(0, lb - s.perLbAbove) * s.perLb;
    } else if (q.shippingClass === "freight") {
      const s = SHIPPING_DEFAULTS.freight;
      const lb = Math.ceil((oz + Math.ceil(oz * 0.05)) / OZ);
      q.shipping = s.fee + Math.max(0, lb - s.perLbAbove) * s.perLb;
    }
    if (q.shippingClass === "controlled_collection") q.needs.push("GM approval for controlled collection");
    for (const x of q.lines) if (cat(x.productId)?.gmApproval && q.shippingClass !== "controlled_collection") q.needs.push(`GM approval for ${x.name}`);
    q.total = q.merchandise + q.tax + q.shipping;
  }
  return { ok: true, orders: [...groups.values()] };
}

export interface CheckoutRequest {
  checkoutId: string;
  characterId: string;
  cart: CartLine[];
  method: "debit" | "cash";
  /** Financed lines: productId to term and down payment (cents). One financed line, quantity 1, per seller order. */
  finance?: Record<string, { term: number; down: number }>;
  options?: CheckoutOptions;
  /** Product IDs the GM approved for this purchase (restricted and controlled goods). */
  approvedProducts?: string[];
  /** GM authorises the financing; a character with REPO history also needs `reviewedRepo`. */
  gmApprovedFinancing?: boolean;
  reviewedRepo?: boolean;
  gmRequiredDown?: number;
  actor: string;
  era: EraKey;
  date?: string;
}
const fail = (error: string): Result => ({ ok: false, error });
const clone = (l: FinanceLedger): FinanceLedger => structuredClone(l);

/** The financing category of a product: GM-declared, or "vehicle" for vehicle products. Never inferred from the seller. */
export const financeCategory = (c: CommerceState, p: Product): PurchaseCategory | null => c.financeable[p.id] ?? (p.kind === "vehicle" ? "vehicle" : null);

/**
 * Confirm a checkout atomically: every seller order is validated and paid on a copy, and the copy replaces the ledger only
 * if all of them succeed. A repeated checkout ID does nothing. Cash purchases and financed purchases use the same path.
 */
const checkoutFingerprint=(r:CheckoutRequest)=>JSON.stringify({characterId:r.characterId,cart:r.cart,method:r.method,finance:r.finance??{},options:r.options??{},approvedProducts:[...(r.approvedProducts??[])].sort(),gmApprovedFinancing:r.gmApprovedFinancing===true,reviewedRepo:r.reviewedRepo===true,gmRequiredDown:r.gmRequiredDown??0,era:r.era});
export function confirmCheckout(l: FinanceLedger, cat: Catalogue, r: CheckoutRequest): Result {
  if (!r.checkoutId?.trim()) return fail("A checkout ID is required.");
  if (l.commerce.checkouts.includes(r.checkoutId)) {
    const prior=l.commerce.checkoutFingerprints[r.checkoutId];
    if(prior&&prior!==checkoutFingerprint(r))return fail("Checkout ID conflicts with a different purchase request.");
    return { ok: true, ledger: l, notes: [prior?"Duplicate checkout: already confirmed.":"Legacy checkout replay: payload could not be verified."] };
  }
  if (!l.profiles[r.characterId]) return fail("No balances are recorded for this character.");
  if (!storefrontOpen(l, r.era)) return fail("Storefronts are offline in this era. Ask the GM to enable local trade.");
  if (r.method === "debit" && !effectiveServices(l, r.era).banking) return fail("Banking is unavailable, so debit cannot be used.");
  const q = quoteCart(l, cat, r.cart, r.options);
  if (!q.ok) return fail(q.error);
  const next = clone(l);
  const approved = new Set(r.approvedProducts ?? []);
  const from = r.method === "debit" ? "bank" : "cash";
  const stockLeft = { ...next.commerce.stock };
  // Validate everything first (stock across all orders, approvals, quotes), then pay.
  for (const o of q.orders) {
    if (o.needs.length) {
      const unmet = o.needs.filter((n) => !(n.startsWith("GM approval for ") && (o.shippingClass === "controlled_collection" ? o.lines.every((x) => approved.has(x.productId)) : o.lines.filter((x) => n.endsWith(x.name)).every((x) => approved.has(x.productId)))));
      if (unmet.length) return fail(`${o.seller}: ${unmet.join("; ")}.`);
    }
    for (const x of o.lines) {
      const p = cat(x.productId)!;
      const k = key(p.retailer, p.id);
      const left = stockLeft[k] ?? p.stock;
      if (left < x.qty) return fail(`${p.name}: only ${left} in stock.`);
      stockLeft[k] = left - x.qty;
    }
  }
  const stamp = next.cycle;
  let n = 0;
  for (const o of q.orders) {
    const orderId = `${r.checkoutId}-${++n}`;
    const financedLines = o.lines.filter((x) => r.finance?.[x.productId]);
    if (financedLines.length > 1 || (financedLines[0] && financedLines[0].qty !== 1)) return fail(`${o.seller}: finance one item (quantity 1) per seller order.`);
    const order: Order = { id: orderId, checkoutId: r.checkoutId, characterId: r.characterId, seller: o.seller, shippingClass: o.shippingClass, state: "paid", lines: o.lines.map(({ lineId, productId, name, qty, unitCents }) => ({ lineId, productId, name, qty, unitCents })), merchandise: o.merchandise, tax: o.tax, shipping: o.shipping, total: o.total, method: r.method, financed: null, paid: 0, refunded: 0, createdCycle: stamp, history: [{ state: "paid", cycle: stamp, actor: r.actor, note: "confirmed" }] };
    const p = next.profiles[r.characterId];
    if (financedLines[0]) {
      const fl = financedLines[0];
      const prod = cat(fl.productId)!;
      const category = financeCategory(next.commerce, prod);
      if (!category) return fail(`${prod.name} is not eligible for financing.`);
      const f = r.finance![fl.productId];
      const agreementId = `agr-${orderId}`;
      const upfront = o.total - fl.unitCents;
      const made = createAgreement(next, {
        id: agreementId, characterId: r.characterId, input: { price: fl.unitCents, down: f.down, term: f.term, category }, retailerId: o.seller, orderId, orderLineIds: [fl.lineId], sku: prod.id, assetName: prod.name,
        upfrontCharges: upfront, delivered: false, actor: r.actor, gmApproved: r.gmApprovedFinancing === true, reviewed: r.reviewedRepo === true, gmRequiredDown: r.gmRequiredDown ?? 0, era: r.era,
        payWith: from, retailerAvailable: true, inStock: true,
      });
      if (!made.ok) return fail(`${prod.name}: ${made.error}`);
      Object.assign(next, made.ledger);
      const quote = quoteFinancing({ price: fl.unitCents, down: f.down, term: f.term, category }, next.config);
      order.financed = { agreementId, down: f.down, principal: quote.ok ? quote.quote.principal : 0 };
      order.paid = f.down + upfront;
    } else {
      if (p.cash < 0 || next.profiles[r.characterId][from] < o.total) return fail(`${o.seller}: not enough ${from === "bank" ? "in the bank" : "cash"} for ${o.total} cents. No payment source is switched automatically.`);
      next.profiles[r.characterId][from] -= o.total;
      order.paid = o.total;
      next.journal.push({ key: `order:${orderId}`, cycle: stamp, characterId: r.characterId, kind: r.method === "debit" ? "debit" : "cash-payment", amount: o.total, agreementId: "", note: `order ${orderId} · ${o.seller}`, date: r.date ?? "", actor: r.actor, currency: "USD", cashDelta:from==="cash"?-o.total:0, bankDelta:from==="bank"?-o.total:0 });
    }
    next.commerce.orders.push(order);
  }
  next.commerce.stock = stockLeft;
  next.commerce.checkouts.push(r.checkoutId);
  next.commerce.checkoutFingerprints[r.checkoutId]=checkoutFingerprint(r);
  return { ok: true, ledger: next, notes: [`${q.orders.length} order(s) confirmed.`] };
}

const BEFORE_DISPATCH: OrderState[] = ["paid", "processing", "reserved"];
const NEXT: Partial<Record<OrderState, OrderState[]>> = { paid: ["processing", "dispatched", "collected", "cancelled"], processing: ["dispatched", "collected", "cancelled"], dispatched: ["delivered", "failed"] };
const log = (o: Order, state: OrderState, cycle: number, actor: string, note = "") => { o.state = state; o.history.push({ state, cycle, actor, note }); };

/** Move an order along: processing, dispatched, delivered or collected (inventory is granted once), failed. Cancel and return have their own functions. */
export function advanceOrder(l: FinanceLedger, r: { orderId: string; to: OrderState; actor: string; note?: string }): Result {
  const o = l.commerce.orders.find((x) => x.id === r.orderId);
  if (!o) return fail("That order no longer exists.");
  if (o.state === r.to) return { ok: true, ledger: l, notes: ["Already in that state."] };
  if (r.to === "cancelled" || r.to === "returned") return fail("Use cancel or return for that.");
  if (!NEXT[o.state]?.includes(r.to)) return fail(`An order that is ${o.state} cannot become ${r.to}.`);
  const next = clone(l);
  const order = next.commerce.orders.find((x) => x.id === r.orderId)!;
  if (r.to === "delivered" || r.to === "collected") {
    if (r.to === "collected" && order.shippingClass !== "local_collection" && order.shippingClass !== "controlled_collection" && order.state !== "dispatched") return fail("Only collection orders are collected; others are delivered.");
    for (const line of order.lines) {
      const instanceId = `inst:${order.id}:${line.lineId}`;
      if (next.commerce.inventory.some((h) => h.instanceId === instanceId)) continue;
      const financed = order.financed && next.agreements.find((a) => a.id === order.financed!.agreementId)?.orderLineIds.includes(line.lineId) ? order.financed.agreementId : "";
      next.commerce.inventory.push({ instanceId, characterId: order.characterId, productId: line.productId, name: line.name, qty: line.qty, orderId: order.id, lineId: line.lineId, agreementId: financed, custody: "character" });
      if (financed) {
        const done = deliverAsset(next, { agreementId: financed, actor: r.actor, instanceId });
        if (!done.ok) return fail(done.error);
        Object.assign(next, done.ledger);
      }
    }
  }
  // Financing delivery clones the ledger; resolve the live order again before logging.
  log(next.commerce.orders.find(x => x.id === r.orderId)!, r.to, next.cycle, r.actor, r.note);
  return { ok: true, ledger: next, notes: [] };
}

function refundTo(next: FinanceLedger, o: Order, amount: number, note: string, actor: string) {
  if (amount <= 0) return;
  const kind = o.method === "debit" ? "bank" : "cash";
  next.profiles[o.characterId][kind] += amount;
  o.refunded += amount;
  next.journal.push({ key: `refund:${o.id}:${o.history.length}`, cycle: next.cycle, characterId: o.characterId, kind: "adjustment", amount, agreementId: o.financed?.agreementId ?? "", note: `refund ${o.id}: ${note}`, actor, currency: "USD", cashDelta:kind==="cash"?amount:0, bankDelta:kind==="bank"?amount:0 });
}
function unwindAgreement(next: FinanceLedger, a: FinancingAgreement | undefined) {
  if (!a || a.status !== "active") return;
  for (const i of a.installments) if (i.state === "scheduled" || i.state === "unpaid" || i.state === "deferred") i.state = "settled";
  a.status = "cancelled"; a.version += 1;
  a.audit.push({ at: "", cycle: next.cycle, actor: "system", action: "cancelled", note: "Order cancelled or returned; agreement unwound." });
}
/** Cancel before dispatch: stock is released, what was paid is refunded once, and a financing agreement is unwound. */
export function cancelOrder(l: FinanceLedger, r: { orderId: string; actor: string; note?: string }): Result {
  const o = l.commerce.orders.find((x) => x.id === r.orderId);
  if (!o) return fail("That order no longer exists.");
  if (o.state === "cancelled") return { ok: true, ledger: l, notes: ["Already cancelled."] };
  if (!BEFORE_DISPATCH.includes(o.state)) return fail("After dispatch an order is returned, not cancelled. The GM settles it with a return.");
  const next = clone(l);
  const order = next.commerce.orders.find((x) => x.id === r.orderId)!;
  for (const line of order.lines) {
    const k = key(order.seller, line.productId);
    next.commerce.stock[k] = (next.commerce.stock[k] ?? 0) + line.qty;
  }
  refundTo(next, order, order.paid - order.refunded, "cancelled before dispatch", r.actor);
  if (order.financed) unwindAgreement(next, next.agreements.find((a) => a.id === order.financed!.agreementId));
  log(order, "cancelled", next.cycle, r.actor, r.note);
  return { ok: true, ledger: next, notes: [] };
}
/** A return after dispatch or delivery: the GM sets the refund (never more than was paid). Delivered goods leave inventory; financing is unwound. */
export function returnOrder(l: FinanceLedger, r: { orderId: string; refundCents: number; actor: string; note: string; restock?: boolean }): Result {
  const o = l.commerce.orders.find((x) => x.id === r.orderId);
  if (!o) return fail("That order no longer exists.");
  if (o.state === "returned") return { ok: true, ledger: l, notes: ["Already returned."] };
  if (!["dispatched", "delivered", "collected"].includes(o.state)) return fail("Only a dispatched, delivered or collected order can be returned.");
  if (!Number.isSafeInteger(r.refundCents) || r.refundCents < 0 || r.refundCents > o.paid - o.refunded) return fail(`The refund cannot exceed what was paid (${o.paid - o.refunded} cents).`);
  if (!r.note.trim()) return fail("A return needs the GM's written reason.");
  const next = clone(l);
  const order = next.commerce.orders.find((x) => x.id === r.orderId)!;
  for (const h of next.commerce.inventory) if (h.orderId === order.id && h.custody === "character") h.custody = "returned";
  if (r.restock) for (const line of order.lines) { const k = key(order.seller, line.productId); next.commerce.stock[k] = (next.commerce.stock[k] ?? 0) + line.qty; }
  refundTo(next, order, r.refundCents, r.note, r.actor);
  if (order.financed) unwindAgreement(next, next.agreements.find((a) => a.id === order.financed!.agreementId));
  log(order, "returned", next.cycle, r.actor, r.note);
  return { ok: true, ledger: next, notes: [] };
}

export const heldBy = (l: FinanceLedger, characterId: string): Holding[] => l.commerce.inventory.filter((h) => h.characterId === characterId && h.custody === "character");
