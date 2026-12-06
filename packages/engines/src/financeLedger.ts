/**
 * The Cindrix Financial ledger (F18B): every agreement, payment, arrear and repossession of ONE campaign, keyed by
 * character ID inside that campaign's record, so nothing can be inherited by another campaign or character. All
 * operations are pure: they take a ledger and return a new one (or an error), so the caller can persist first and only
 * then show success. Time is the in-game financial cycle (a month index), never the device clock.
 */
import {
  CATEGORY_LABELS, FINANCING_DEFAULTS, FINANCING_SCHEMA_VERSION, MAX_MINOR_UNITS, PURCHASE_CATEGORIES, checkFinancing, monthlyObligation, outstandingBalance, paymentStatus,
  repoEligibility, unpaidCount,
  type Audit, type FinancingAgreement, type FinancingCheck, type FinancingConfig, type FinancingContext, type FinancingPerson, type Installment, type PurchaseCategory, type QuoteInput,
  type RepossessionEvent, type AssetCustody, type PaymentStatus,
} from "./financing";

export interface FinanceProfile {
  characterId: string;
  /** Physical cash and bank balance in cents. Accessible funds are their sum, never counted twice. */
  cash: number;
  bank: number;
  netIncome: number;
  lifestyle: number;
  /** Other significant debt payments per month (not Cindrix agreements). */
  otherDebt: number;
  means: boolean;
}
export type EraKey = "core" | "signal-lost" | "dead-zone";
/** GM overrides of what the era normally allows. null follows the era default. */
export interface FinanceServices { newFinancing: boolean | null; collection: boolean | null; /** Banking service (deposits, withdrawals, transfers). null follows the era. */ banking: boolean | null }
export type JournalKind = "income" | "expense" | "installment" | "down" | "settle" | "arrears" | "deposit" | "withdrawal" | "transfer-out" | "transfer-in" | "debit" | "cash-payment" | "adjustment";
/** The one financial journal: every tracked money movement of the campaign, keyed so a replay cannot repeat it. */
export interface JournalEntry { key: string; cycle: number; characterId: string; kind: JournalKind; amount: number; agreementId: string; counterpartyId?: string; note?: string; date?: string; actor?: string; currency?: string; requestFingerprint?: string; cashDelta?: number; bankDelta?: number }
const JOURNAL_KINDS: JournalKind[] = ["income", "expense", "installment", "down", "settle", "arrears", "deposit", "withdrawal", "transfer-out", "transfer-in", "debit", "cash-payment", "adjustment"];
export type HoldKind = "base" | "order";
/** A cycle the ledger will not settle by itself: obligations exceed funds and F18 gives no priority, so the GM decides. */
export interface Hold { characterId: string; cycle: number; kind: HoldKind }
/** Where an item bought through the marketplace is, once delivered. Financed assets keep their agreement link. */
export interface Holding { instanceId: string; characterId: string; productId: string; name: string; qty: number; orderId: string; lineId: string; agreementId: string; custody: "character" | "lender" | "returned" }
export type OrderState = "draft" | "quoted" | "reserved" | "paid" | "processing" | "dispatched" | "delivered" | "collected" | "cancelled" | "failed" | "returned";
export interface OrderLine { lineId: string; productId: string; name: string; qty: number; unitCents: number }
export interface Order {
  id: string; checkoutId: string; characterId: string; seller: string; shippingClass: string; state: OrderState; lines: OrderLine[];
  merchandise: number; tax: number; shipping: number; total: number; method: "debit" | "cash"; financed: { agreementId: string; down: number; principal: number } | null;
  /** Cash actually paid at checkout (down payment plus upfront charges, or the full total). */
  paid: number; refunded: number; createdCycle: number; history: { state: OrderState; cycle: number; actor: string; note: string }[];
}
export interface CommerceState {
  /** Units still available per `seller|productId` (absent = the catalogue's starting stock). Reserved units are already taken out. */
  stock: Record<string, number>;
  orders: Order[];
  inventory: Holding[];
  /** GM-declared finance category per product (financing is explicit, never inferred from the seller). */
  financeable: Record<string, PurchaseCategory>;
  tax: { enabled: boolean; generalBp: number; groceryBp: number; medicalBp: number };
  /** GM override for whether storefronts are live; null follows the era (Core on, Signal Lost and Dead Zone off). */
  storefront: boolean | null;
  checkouts: string[];
  /** Payload fingerprints prevent a reused checkout ID from confirming a different cart. */
  checkoutFingerprints: Record<string,string>;
  /** Mailbox: the authoritative answer to each player request (so a replay gets the same answer) and requests waiting for the GM. */
  acks: Record<string, Ack>;
  pending: PendingRequest[];
}
export type AckStatus = "accepted" | "rejected" | "pending" | "stale" | "duplicate";
export interface Ack { id: string; characterId: string; status: AckStatus; message: string; cycle: number }
export interface PendingRequest { id: string; characterId: string; kind: string; payload: string; cycle: number }
export const emptyCommerce = (): CommerceState => ({ stock: {}, orders: [], inventory: [], financeable: {}, tax: { enabled: false, generalBp: 600, groceryBp: 0, medicalBp: 0 }, storefront: null, checkouts: [], checkoutFingerprints: {}, acks: {}, pending: [] });

export interface FinanceLedger {
  schemaVersion: number;
  campaignId: string;
  /** Last in-game financial cycle fully processed. */
  cycle: number;
  profiles: Record<string, FinanceProfile>;
  agreements: FinancingAgreement[];
  repossessions: RepossessionEvent[];
  journal: JournalEntry[];
  holds: Hold[];
  /** Request IDs already applied: a replayed request does nothing. */
  requests: string[];
  services: FinanceServices;
  config: FinancingConfig;
  commerce: CommerceState;
}
export type Result = { ok: true; ledger: FinanceLedger; notes: string[] } | { ok: false; error: string };
const fail = (error: string): Result => ({ ok: false, error });

export const emptyLedger = (campaignId: string): FinanceLedger => ({
  schemaVersion: FINANCING_SCHEMA_VERSION, campaignId, cycle: 0, profiles: {}, agreements: [], repossessions: [], journal: [], holds: [], requests: [],
  services: { newFinancing: null, collection: null, banking: null }, config: FINANCING_DEFAULTS, commerce: emptyCommerce(),
});

export const blankProfile = (characterId: string, seed: Partial<FinanceProfile> = {}): FinanceProfile => ({ characterId, cash: 0, bank: 0, netIncome: 0, lifestyle: 0, otherDebt: 0, means: false, ...seed });
export const funds = (p: FinanceProfile) => p.cash + p.bank;

/** What the era normally allows. Core: all. Signal Lost: existing debts persist and are collected, but the GM must switch new financing on. Dead Zone: nothing automatic. */
export function eraServices(era: EraKey): { newFinancing: boolean; collection: boolean; banking: boolean } {
  return era === "core" ? { newFinancing: true, collection: true, banking: true } : era === "signal-lost" ? { newFinancing: false, collection: true, banking: true } : { newFinancing: false, collection: false, banking: false };
}
export const effectiveServices = (l: FinanceLedger, era: EraKey) => ({ newFinancing: l.services.newFinancing ?? eraServices(era).newFinancing, collection: l.services.collection ?? eraServices(era).collection, banking: l.services.banking ?? eraServices(era).banking });

const agreementsOf = (l: FinanceLedger, characterId: string) => l.agreements.filter((a) => a.characterId === characterId);
const copy = (l: FinanceLedger): FinanceLedger => structuredClone(l);
const audit = (a: FinancingAgreement, cycle: number, actor: string, action: string, note = "", at = ""): void => {
  a.audit.push({ at, cycle, actor, action, note });
  a.version += 1;
};
const hasKey = (l: FinanceLedger, key: string) => l.journal.some((j) => j.key === key);
/** Debit uses bank, cash uses cash: no silent fallback between the two balances (F18 unified procedure 2). */
function spend(p: FinanceProfile, amount: number, from: "bank" | "cash" = "bank"): boolean {
  if (amount > p[from]) return false;
  p[from] -= amount;
  return true;
}

/** A character's monthly figures, with financing counted exactly once (the next regular installment of each active agreement). */
export function monthlyFigures(l: FinanceLedger, characterId: string) {
  const p = l.profiles[characterId] ?? blankProfile(characterId);
  const mine = agreementsOf(l, characterId);
  const financing = mine.reduce((s, a) => s + monthlyObligation(a), 0);
  const totalExpenses = p.lifestyle + p.otherDebt + financing;
  return { funds: funds(p), cash: p.cash, bank: p.bank, netIncome: p.netIncome, lifestyle: p.lifestyle, otherDebt: p.otherDebt, financing, totalExpenses, remaining: p.netIncome - totalExpenses };
}
/** The status shown on a character's card. REPO is separate: see `hasRepo`. */
export function characterStatus(l: FinanceLedger, characterId: string): { status: PaymentStatus; unpaid: number; active: number } {
  const mine = agreementsOf(l, characterId).filter((a) => a.status === "active");
  const unpaid = mine.reduce((s, a) => s + unpaidCount(a), 0);
  return { status: paymentStatus(unpaid, mine.length > 0, l.config), unpaid, active: mine.length };
}
export const hasRepo = (l: FinanceLedger, characterId: string) => l.repossessions.some((r) => r.characterId === characterId);
export const attention = (l: FinanceLedger, characterId: string) => {
  const s = characterStatus(l, characterId).status;
  return s === "overdue" || s === "suspended" || s === "default" || l.holds.some((h) => h.characterId === characterId);
};

export function personOf(l: FinanceLedger, characterId: string, payWith: "bank" | "cash" = "bank"): FinancingPerson {
  const p = l.profiles[characterId] ?? blankProfile(characterId);
  const active = agreementsOf(l, characterId).filter((a) => a.status === "active");
  return {
    accessibleFunds: p[payWith], netMonthlyIncome: p.netIncome, lifestyleExpense: p.lifestyle, otherDebtPayments: p.otherDebt,
    existingFinancingPayments: active.reduce((s, a) => s + Math.max(0, ...a.installments.filter((i) => i.state !== "paid" && i.state !== "waived" && i.state !== "settled").map((i) => i.amount)), 0),
    means: p.means, unpaidInstallments: active.reduce((s, a) => s + unpaidCount(a), 0), repossessions: l.repossessions.filter((r) => r.characterId === characterId).length,
  };
}

export function setProfile(l: FinanceLedger, characterId: string, patch: Partial<Omit<FinanceProfile, "characterId">>, auditInfo: { actor?: string; note?: string; date?: string } = {}): Result {
  if(!characterId.trim())return fail("A character ID is required.");
  const next = copy(l), prior=next.profiles[characterId], p = { ...blankProfile(characterId), ...prior };
  for (const [k, v] of Object.entries(patch) as [keyof FinanceProfile, unknown][]) {
    if (k === "means") p.means = v === true;
    else if (k !== "characterId") {
      if (typeof v !== "number" || !Number.isSafeInteger(v) || v < 0 || v > MAX_MINOR_UNITS) return fail("Amounts must be whole cents, zero or more.");
      (p[k] as number) = v;
    }
  }
  const cashDelta=p.cash-(prior?.cash??0),bankDelta=p.bank-(prior?.bank??0);
  if(!prior||cashDelta!==0||bankDelta!==0){
    const actor=auditInfo.actor?.trim()||"GM",note=auditInfo.note?.trim()||(prior?"GM profile balance correction":"Opening balance established");
    next.journal.push({key:"profile:"+encodeURIComponent(characterId)+":"+next.cycle+":"+next.journal.length,cycle:next.cycle,characterId,kind:"adjustment",amount:Math.abs(cashDelta)+Math.abs(bankDelta),agreementId:"",note,date:auditInfo.date??"",actor,currency:"USD",cashDelta,bankDelta});
  }
  next.profiles[characterId] = p;
  return { ok: true, ledger: next, notes: [] };
}

export interface NewAgreement {
  id: string;
  characterId: string;
  input: QuoteInput;
  retailerId?: string;
  orderId?: string;
  orderLineIds?: string[];
  sku?: string;
  assetName: string;
  upfrontCharges?: number;
  /** Delivered or collected already: the asset goes to the character at once. */
  delivered?: boolean;
  instanceId?: string;
  lender?: string;
  currency?: string;
  actor: string;
  at?: string;
  gmApproved: boolean;
  reviewed?: boolean;
  gmRequiredDown?: number;
  era: EraKey;
  /** Which balance pays the down payment and upfront charges. Default bank (debit). */
  payWith?: "bank" | "cash";
  /** Marketplace stock and access, true when the GM enters the agreement by hand. */
  retailerAvailable?: boolean;
  inStock?: boolean;
}
export function checkNew(l: FinanceLedger, n: NewAgreement): FinancingCheck {
  const ctx: FinancingContext = {
    upfrontCharges: n.upfrontCharges ?? 0, gmRequiredDown: n.gmRequiredDown ?? 0, newFinancingAvailable: effectiveServices(l, n.era).newFinancing, retailerAvailable: n.retailerAvailable ?? true,
    inStock: n.inStock ?? true, gmApproved: n.gmApproved, reviewed: n.reviewed === true,
  };
  return checkFinancing(n.input, personOf(l, n.characterId, n.payWith ?? "bank"), ctx, l.config);
}

/** Create an agreement. Deducts only the down payment and upfront charges: no loan money reaches the wallet, and the asset is not granted before delivery. */
export function createAgreement(l: FinanceLedger, n: NewAgreement): Result {
  const creationFingerprint=JSON.stringify({characterId:n.characterId,input:n.input,retailerId:n.retailerId??"",orderId:n.orderId??"",orderLineIds:n.orderLineIds??[],sku:n.sku??"",assetName:n.assetName,upfrontCharges:n.upfrontCharges??0,delivered:n.delivered??false,instanceId:n.instanceId??"",lender:n.lender??"Cindrix Financial",currency:n.currency??"USD",gmApproved:n.gmApproved,reviewed:n.reviewed??false,gmRequiredDown:n.gmRequiredDown??0,era:n.era,payWith:n.payWith??"bank"});
  const existing=l.agreements.find(a=>a.id===n.id);
  if(existing){if(existing.creationFingerprint&&existing.creationFingerprint!==creationFingerprint)return fail("Agreement ID conflicts with a different financing request.");return { ok: true, ledger: l, notes: ["Duplicate request: that agreement already exists."] };}
  const check = checkNew(l, n);
  if (!check.eligible || !check.quote) return fail(check.blockers.join(" "));
  if (check.needs.length) return fail("Still needed: " + check.needs.join(", ") + ".");
  const q = check.quote;
  const next = copy(l);
  const p = next.profiles[n.characterId] ?? blankProfile(n.characterId);
  if (!spend(p, q.down + (n.upfrontCharges ?? 0), n.payWith ?? "bank")) return fail("Accessible funds do not cover the down payment and upfront charges.");
  next.profiles[n.characterId] = p;
  const installments: Installment[] = q.schedule.map((amount, i) => ({ n: i + 1, dueCycle: next.cycle + 1 + i, amount, state: "scheduled", paidCycle: null, txKey: "" }));
  const a: FinancingAgreement = {
    schemaVersion: FINANCING_SCHEMA_VERSION, id: n.id, campaignId: next.campaignId, characterId: n.characterId, creationFingerprint, lender: n.lender ?? "Cindrix Financial", retailerId: n.retailerId ?? "", orderId: n.orderId ?? "",
    orderLineIds: n.orderLineIds ?? [], asset: { sku: n.sku ?? "", name: n.assetName, instanceId: n.delivered ? n.instanceId ?? "" : "", custody: n.delivered ? "character" : "pending-delivery" },
    currency: n.currency ?? "USD", category: n.input.category as PurchaseCategory, price: q.price, down: q.down, principal: q.principal, charge: q.charge, total: q.total, term: q.term, installment: q.installment,
    installments, createdCycle: next.cycle, status: "active", collectionSuspended: false, recovery: "none", residual: null, version: 1, audit: [],
  };
  audit(a, next.cycle, n.actor, "created", `${CATEGORY_LABELS[a.category]}; down ${q.down}, financed ${q.principal}`, n.at);
  a.version = 1;
  next.agreements.push(a);
  next.journal.push({ key: `down:${a.id}`, cycle: next.cycle, characterId: n.characterId, kind: "down", amount: q.down + (n.upfrontCharges ?? 0), agreementId: a.id, cashDelta:(n.payWith??"bank")==="cash"?-(q.down+(n.upfrontCharges??0)):0, bankDelta:(n.payWith??"bank")==="bank"?-(q.down+(n.upfrontCharges??0)):0 });
  return { ok: true, ledger: next, notes: [] };
}

function find(l: FinanceLedger, id: string) { return l.agreements.find((a) => a.id === id); }
function closeIfPaid(a: FinancingAgreement) {
  if (a.status === "active" && a.installments.every((i) => i.state === "paid" || i.state === "waived" || i.state === "settled")) a.status = "completed";
}
function pay(l: FinanceLedger, a: FinancingAgreement, i: Installment, p: FinanceProfile, cycle: number, key: string, kind: JournalKind): boolean {
  if (hasKey(l, key)) return false;
  if (!spend(p, i.amount)) return false;
  i.state = "paid"; i.paidCycle = cycle; i.txKey = key;
  l.journal.push({ key, cycle, characterId: a.characterId, kind, amount: i.amount, agreementId: a.id, cashDelta:0, bankDelta:-i.amount });
  return true;
}

export type HoldChoice = "installments-first" | "lifestyle-first" | "oldest-first" | "newest-first";

function settleInstallments(l: FinanceLedger, p: FinanceProfile, c: number, collectionOn: boolean, order: "oldest" | "newest", notes: string[]): void {
  const mine = agreementsOf(l, p.characterId).filter((a) => a.status === "active");
  if (order === "newest") mine.reverse();
  for (const a of mine) {
    const i = a.installments.find((x) => x.dueCycle === c && x.state === "scheduled");
    if (!i) continue;
    if (!collectionOn || a.collectionSuspended) {
      // Suspension or an outage defers the installment without a miss: every remaining due cycle moves one month later (F18 unified procedure 4).
      for (const x of a.installments) if (x.state === "scheduled" && x.dueCycle >= c) x.dueCycle += 1;
      audit(a, c, "system", "deferred", `Installment ${i.n} deferred; schedule shifted one cycle.`);
      continue;
    }
    if (pay(l, a, i, p, c, `inst:${a.id}:${c}`, "installment")) { closeIfPaid(a); a.version += 1; }
    else { i.state = "unpaid"; audit(a, c, "system", "unpaid", `Installment ${i.n} could not be paid.`); notes.push(`${p.characterId}: installment ${i.n} of ${a.asset.name} unpaid.`); }
  }
}

/** Process every elapsed monthly cycle, in order, once. Stops at a cycle that needs a GM decision. Moving the date backward changes nothing. */
export function advanceTo(l: FinanceLedger, target: number, era: EraKey): Result {
  if (!Number.isSafeInteger(target) || target < 0) return fail("Cycle must be a whole number.");
  if (target <= l.cycle) return { ok: true, ledger: l, notes: [`Cycle ${l.cycle} is already processed. Nothing was reversed or repeated. Use a GM correction to change a past payment.`] };
  if (l.holds.length) return fail("A GM decision is waiting. Resolve it before advancing.");
  const next = copy(l);
  const notes: string[] = [];
  const collectionOn = effectiveServices(next, era).collection;
  for (let c = next.cycle + 1; c <= target; c++) {
    let held = false;
    for (const id of Object.keys(next.profiles).sort()) {
      const p = next.profiles[id];
      const baseKey = `base:${id}:${c}`;
      if (hasKey(next, baseKey)) continue;
      next.journal.push({ key: `income:${id}:${c}`, cycle: c, characterId: id, kind: "income", amount: p.netIncome, agreementId: "", cashDelta:0, bankDelta:p.netIncome });
      p.bank += p.netIncome;
      const base = p.lifestyle + p.otherDebt;
      const due = agreementsOf(next, id).filter((a) => a.status === "active" && !a.collectionSuspended && a.installments.some((i) => i.dueCycle === c && i.state === "scheduled"));
      const dueTotal = due.reduce((s, a) => s + (a.installments.find((i) => i.dueCycle === c && i.state === "scheduled")?.amount ?? 0), 0);
      const payable = collectionOn;
      if (p.bank < base && payable && dueTotal > 0) { next.holds.push({ characterId: id, cycle: c, kind: "base" }); held = true; continue; }
      if (payable && due.length > 1 && p.bank - base < dueTotal) { next.holds.push({ characterId: id, cycle: c, kind: "order" }); held = true; continue; }
      if (spend(p, base)) next.journal.push({ key: baseKey, cycle: c, characterId: id, kind: "expense", amount: base, agreementId: "", cashDelta:0, bankDelta:-base });
      else { const all = p.bank; spend(p, all); next.journal.push({ key: baseKey, cycle: c, characterId: id, kind: "expense", amount: all, agreementId: "", cashDelta:0, bankDelta:-all }); notes.push(`${id}: income did not cover lifestyle and debts in cycle ${c}; the bank balance is zero, nothing went negative.`); }
      settleInstallments(next, p, c, payable, "oldest", notes);
    }
    next.cycle = c;
    if (held) { notes.push(`Cycle ${c} needs a GM decision for a character whose funds cannot cover everything due. Choose an order, then advance again.`); break; }
  }
  return { ok: true, ledger: next, notes };
}

/** Settle a held cycle with the GM's explicit choice. */
export function resolveHold(l: FinanceLedger, characterId: string, choice: HoldChoice, era: EraKey): Result {
  const h = l.holds.find((x) => x.characterId === characterId);
  if (!h) return fail("There is no decision waiting for that character.");
  const next = copy(l);
  const p = next.profiles[characterId];
  const c = h.cycle;
  const notes: string[] = [];
  const base = p.lifestyle + p.otherDebt;
  const collectionOn = effectiveServices(next, era).collection;
  const baseKey = `base:${characterId}:${c}`;
  const takeBase = () => { const amt = Math.min(base, p.bank); spend(p, amt); next.journal.push({ key: baseKey, cycle: c, characterId, kind: "expense", amount: amt, agreementId: "", cashDelta:0, bankDelta:-amt }); };
  if (h.kind === "base") {
    if (choice === "installments-first") { settleInstallments(next, p, c, collectionOn, "oldest", notes); takeBase(); }
    else if (choice === "lifestyle-first") { takeBase(); settleInstallments(next, p, c, collectionOn, "oldest", notes); }
    else return fail("Choose installments first or lifestyle first.");
  } else {
    if (choice !== "oldest-first" && choice !== "newest-first") return fail("Choose oldest first or newest first.");
    takeBase();
    settleInstallments(next, p, c, collectionOn, choice === "oldest-first" ? "oldest" : "newest", notes);
  }
  next.holds = next.holds.filter((x) => x !== h && !(x.characterId === characterId && x.cycle === c));
  return { ok: true, ledger: next, notes };
}

type Edit = { agreementId: string; actor: string; at?: string };
function editAgreement(l: FinanceLedger, e: Edit, fn: (a: FinancingAgreement, next: FinanceLedger) => string | void): Result {
  if (!find(l, e.agreementId)) return fail("That agreement no longer exists.");
  const next = copy(l);
  const a = find(next, e.agreementId)!;
  const err = fn(a, next);
  return typeof err === "string" ? fail(err) : { ok: true, ledger: next, notes: [] };
}

/** Pay unpaid and deferred installments, oldest first, from available funds (an arrears catch-up). */
export function payArrears(l: FinanceLedger, e: Edit, ) : Result {
  return editAgreement(l, e, (a, next) => {
    if (a.status !== "active") return "The agreement is closed.";
    const p = next.profiles[a.characterId];
    if (!p) return "No funds are recorded for this character.";
    const owed = a.installments.filter((i) => i.state === "unpaid" || i.state === "deferred");
    if (!owed.length) return "Nothing is owed.";
    let paid = 0;
    for (const i of owed) { if (pay(next, a, i, p, next.cycle, `arrears:${a.id}:${i.n}`, "arrears")) paid++; else break; }
    if (!paid) return "Funds do not cover the oldest owed installment.";
    closeIfPaid(a);
    audit(a, next.cycle, e.actor, "arrears-paid", `${paid} installment(s)`, e.at);
  });
}
export function waiveInstallment(l: FinanceLedger, e: Edit & { n: number; note: string }): Result {
  return editAgreement(l, e, (a, next) => {
    const i = a.installments.find((x) => x.n === e.n);
    if (!i || (i.state !== "unpaid" && i.state !== "deferred" && i.state !== "scheduled")) return "That installment cannot be waived.";
    i.state = "waived";
    closeIfPaid(a);
    audit(a, next.cycle, e.actor, "waived", `Installment ${i.n}: ${e.note}`, e.at);
  });
}
/** Early settlement: pay the remaining contractual balance, no extra fee (F18B 4). */
export function settleEarly(l: FinanceLedger, e: Edit): Result {
  return editAgreement(l, e, (a, next) => {
    if (a.status !== "active") return "The agreement is closed.";
    const p = next.profiles[a.characterId];
    const owed = outstandingBalance(a);
    if (!p || p.bank < owed) return `Funds do not cover the remaining balance (${owed} cents).`;
    for (const i of a.installments) if (i.state !== "paid" && i.state !== "waived" && i.state !== "settled") {
      if (!spend(p, i.amount)) return "Funds do not cover the remaining balance.";
      i.state = "paid"; i.paidCycle = next.cycle; i.txKey = `settle:${a.id}:${i.n}`;
      next.journal.push({ key: i.txKey, cycle: next.cycle, characterId: a.characterId, kind: "settle", amount: i.amount, agreementId: a.id, cashDelta:0, bankDelta:-i.amount });
    }
    closeIfPaid(a);
    audit(a, next.cycle, e.actor, "settled-early", `${owed} cents`, e.at);
  });
}
export function setCollectionSuspended(l: FinanceLedger, e: Edit & { suspended: boolean }): Result {
  return editAgreement(l, e, (a, next) => { a.collectionSuspended = e.suspended; audit(a, next.cycle, e.actor, e.suspended ? "collection-suspended" : "collection-resumed", "", e.at); });
}
export function deliverAsset(l: FinanceLedger, e: Edit & { instanceId: string }): Result {
  return editAgreement(l, e, (a, next) => {
    if (a.asset.custody !== "pending-delivery") return "The asset was already delivered or recovered.";
    a.asset.custody = "character"; a.asset.instanceId = e.instanceId;
    audit(a, next.cycle, e.actor, "delivered", e.instanceId, e.at);
  });
}

export interface RepoRequest {
  requestId: string;
  agreementId: string;
  /** The GM confirmed that the lender can recover and that the asset was actually transferred. */
  recovered: boolean;
  settlement: "closed" | "residual";
  residualAmount?: number;
  residualTerms?: string;
  gmReason?: string;
  actor: string;
  date: string;
}
/**
 * Complete (or record as pending) a repossession of ONE financed asset. Revalidated here, not trusted from the screen.
 * A duplicate request, or an asset already recovered, changes nothing. Nothing is refunded and no cash is created.
 */
export function repossess(l: FinanceLedger, r: RepoRequest): Result {
  if (l.requests.includes(r.requestId)) return { ok: true, ledger: l, notes: ["Duplicate request: already applied."] };
  const a = find(l, r.agreementId);
  if (!a) return fail("That agreement no longer exists.");
  if (a.asset.custody === "lender" || a.status === "repossessed") return fail("That asset was already repossessed.");
  const el = repoEligibility(a, l.config);
  if (!el.eligible) return fail(el.reasons.join(" "));
  if (r.settlement === "residual" && (!Number.isSafeInteger(r.residualAmount) || (r.residualAmount ?? 0) <= 0 || !(r.residualTerms ?? "").trim())) return fail("A residual debt needs an amount and written terms.");
  const next = copy(l);
  const b = find(next, r.agreementId)!;
  next.requests.push(r.requestId);
  if (!r.recovered) {
    b.recovery = "pending";
    audit(b, next.cycle, r.actor, "repo-pending", "The asset could not be recovered; agreement stays defaulted.", r.date);
    return { ok: true, ledger: next, notes: ["Recovery is pending. No repossession was recorded and the agreement is unchanged."] };
  }
  const event: RepossessionEvent = {
    schemaVersion: FINANCING_SCHEMA_VERSION, id: `repo:${b.id}`, campaignId: next.campaignId, characterId: b.characterId, agreementId: b.id, assetInstanceId: b.asset.instanceId, cycle: next.cycle, date: r.date,
    actor: r.actor, previousStatus: b.status, unpaidAtEvent: unpaidCount(b), outstandingAtEvent: outstandingBalance(b), settlement: r.settlement, residualAmount: r.settlement === "residual" ? r.residualAmount ?? 0 : 0,
    gmReason: r.gmReason ?? "",
  };
  for (const i of b.installments) if (i.state === "scheduled" || i.state === "unpaid" || i.state === "deferred") i.state = "settled";
  b.status = "repossessed"; b.asset.custody = "lender" satisfies AssetCustody; b.recovery = "none";
  b.residual = event.settlement === "residual" ? { amount: event.residualAmount, terms: (r.residualTerms ?? "").trim() } : null;
  audit(b, next.cycle, r.actor, "repossessed", event.settlement === "residual" ? `Residual ${event.residualAmount}` : "Closed and settled", r.date);
  next.repossessions.push(event);
  for (const h of next.commerce.inventory) if (h.agreementId === b.id && h.custody === "character") h.custody = "lender";
  return { ok: true, ledger: next, notes: [] };
}


// ---- basic banking (F18 unified financial procedure) --------------------------------------------------------------

export interface BankRequest {
  /** Stable request ID: a replay does nothing. */
  requestId: string;
  characterId: string;
  amount: number;
  actor: string;
  date?: string;
  era: EraKey;
  note?: string;
  /** The GM judged that the character can actually reach a bank, ATM or authorised service (deposits and withdrawals). */
  accessConfirmed?: boolean;
}
const replay = (l: FinanceLedger, id: string, fingerprint: string): Result | null => { const rows=l.journal.filter(j=>j.key.startsWith(`bank:${id}:`)); if(!rows.length)return null; return rows.every(j=>j.requestFingerprint===fingerprint)?{ok:true,ledger:l,notes:["Duplicate request: already applied."]}:fail("Request ID conflicts with a different transaction."); };
const positive = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n > 0 && n <= MAX_MINOR_UNITS;
function bankGate(l: FinanceLedger, r: BankRequest, needsAccess: boolean): string | null {
  if (!r.requestId) return "A request ID is required.";
  if (!positive(r.amount)) return "The amount must be a positive whole number of cents.";
  if (!l.profiles[r.characterId]) return "No balances are recorded for this character.";
  if (!effectiveServices(l, r.era).banking) return "Banking service is not available.";
  if (needsAccess && !r.accessConfirmed) return "Confirm that the character can reach a bank, ATM or authorised banking service.";
  return null;
}
const requestFingerprint = (kind:string,r:BankRequest,extra:unknown=null) => JSON.stringify([kind,r.requestId,r.characterId,r.amount,r.actor,r.date??"",r.era,r.note??"",r.accessConfirmed??false,extra]);
const entry = (l: FinanceLedger, r: BankRequest, suffix: string, kind: JournalKind, characterId: string, counterpartyId = "", fingerprint=requestFingerprint(kind,r)): JournalEntry => ({
  key: `bank:${r.requestId}:${suffix}`, cycle: l.cycle, characterId, kind, amount: r.amount, agreementId: "", counterpartyId, note: r.note ?? "", date: r.date ?? "", actor: r.actor, currency: "USD", requestFingerprint:fingerprint, cashDelta:kind==="deposit"?-r.amount:kind==="withdrawal"?r.amount:kind==="cash-payment"?-r.amount:0, bankDelta:kind==="deposit"?r.amount:kind==="withdrawal"?-r.amount:kind==="transfer-out"?-r.amount:kind==="transfer-in"?r.amount:kind==="debit"?-r.amount:0,
});

/** Move cash to the existing bank balance. Total funds do not change. */
export function deposit(l: FinanceLedger, r: BankRequest): Result {
  const prior=replay(l,r.requestId,requestFingerprint("deposit",r)); if(prior)return prior;
  const bad = bankGate(l, r, true);
  if (bad) return fail(bad);
  if (l.profiles[r.characterId].cash < r.amount) return fail("Not enough physical cash.");
  const next = copy(l);
  const p = next.profiles[r.characterId];
  p.cash -= r.amount; p.bank += r.amount;
  next.journal.push(entry(next, r, "dep", "deposit", r.characterId));
  return { ok: true, ledger: next, notes: [] };
}
/** Move bank funds to physical cash. Total funds do not change. */
export function withdraw(l: FinanceLedger, r: BankRequest): Result {
  const prior=replay(l,r.requestId,requestFingerprint("withdrawal",r)); if(prior)return prior;
  const bad = bankGate(l, r, true);
  if (bad) return fail(bad);
  if (l.profiles[r.characterId].bank < r.amount) return fail("Not enough in the bank balance.");
  const next = copy(l);
  const p = next.profiles[r.characterId];
  p.bank -= r.amount; p.cash += r.amount;
  next.journal.push(entry(next, r, "wd", "withdrawal", r.characterId));
  return { ok: true, ledger: next, notes: [] };
}
/** Bank-to-bank transfer between two characters of this campaign. Needs the sender's consent; it is not income. */
export function transfer(l: FinanceLedger, r: BankRequest & { toCharacterId: string; consent: boolean }): Result {
  const prior=replay(l,r.requestId,requestFingerprint("transfer",r,{to:r.toCharacterId,consent:r.consent})); if(prior)return prior;
  const bad = bankGate(l, r, false);
  if (bad) return fail(bad);
  if (!r.consent) return fail("The sender must consent to the transfer.");
  if (r.toCharacterId === r.characterId) return fail("A character cannot send money to themselves.");
  if (!l.profiles[r.toCharacterId]) return fail("The recipient is not a character of this campaign.");
  if (l.profiles[r.characterId].bank < r.amount) return fail("Not enough in the bank balance.");
  const next = copy(l);
  next.profiles[r.characterId].bank -= r.amount;
  next.profiles[r.toCharacterId].bank += r.amount;
  const fingerprint=requestFingerprint("transfer",r,{to:r.toCharacterId,consent:r.consent});
  next.journal.push(entry(next, r, "out", "transfer-out", r.characterId, r.toCharacterId,fingerprint), entry(next, r, "in", "transfer-in", r.toCharacterId, r.characterId,fingerprint));
  return { ok: true, ledger: next, notes: [] };
}
/** A purchase paid by debit (bank) or in cash. Never falls back to the other balance. Outright purchases are unaffected by financing history. */
export function purchase(l: FinanceLedger, r: BankRequest & { method: "debit" | "cash" }): Result {
  const prior=replay(l,r.requestId,requestFingerprint("purchase",r,{method:r.method})); if(prior)return prior;
  if (!r.requestId || !positive(r.amount) || !l.profiles[r.characterId]) return fail("Invalid purchase.");
  if (r.method === "debit" && !effectiveServices(l, r.era).banking) return fail("Banking service is not available for debit.");
  const from = r.method === "debit" ? "bank" : "cash";
  const next = copy(l);
  if (!spend(next.profiles[r.characterId], r.amount, from)) return fail(r.method === "debit" ? "Not enough in the bank balance." : "Not enough physical cash.");
  next.journal.push(entry(next, r, "buy", r.method === "debit" ? "debit" : "cash-payment", r.characterId,"",requestFingerprint("purchase",r,{method:r.method})));
  return { ok: true, ledger: next, notes: [] };
}
/** An audited GM correction of one balance (positive adds, negative removes). Never below zero; always needs a reason. */
export function adjustBalance(l: FinanceLedger, r: { requestId: string; characterId: string; account: "cash" | "bank"; delta: number; note: string; actor: string; date?: string }): Result {
  const fingerprint=JSON.stringify(["adjustment",r.requestId,r.characterId,r.account,r.delta,r.note,r.actor,r.date??""]); const prior=replay(l,r.requestId,fingerprint); if(prior)return prior;
  if (!r.requestId || !Number.isSafeInteger(r.delta) || r.delta === 0 || Math.abs(r.delta) > MAX_MINOR_UNITS) return fail("Enter a non-zero whole-cent amount.");
  if (!r.note.trim()) return fail("A GM adjustment needs a written reason.");
  const p0 = l.profiles[r.characterId];
  if (!p0) return fail("No balances are recorded for this character.");
  if (p0[r.account] + r.delta < 0) return fail("That would make the balance negative.");
  const next = copy(l);
  next.profiles[r.characterId][r.account] += r.delta;
  next.journal.push({ key: `bank:${r.requestId}:adj`, cycle: next.cycle, characterId: r.characterId, kind: "adjustment", amount: Math.abs(r.delta), agreementId: "", counterpartyId: "", note: `${r.account} ${r.delta > 0 ? "+" : "-"}: ${r.note.trim()}`, date: r.date ?? "", actor: r.actor, currency: "USD", requestFingerprint:fingerprint, cashDelta:r.account==="cash"?r.delta:0, bankDelta:r.account==="bank"?r.delta:0 });
  return { ok: true, ledger: next, notes: [] };
}
/** Owned funds minus anything unreachable now: with banking unavailable only physical cash is spendable. Owned balances stay recorded. */
export function accessibleFunds(l: FinanceLedger, characterId: string, era: EraKey): number {
  const p = l.profiles[characterId];
  return !p ? 0 : p.cash + (effectiveServices(l, era).banking ? p.bank : 0);
}
/**
 * Audit the financial journal without guessing missing opening balances. Detects malformed or duplicated
 * postings, broken paired transfers and conflicting replay fingerprints. A clean result is necessary,
 * but not sufficient, for reconciling current balances to an externally established opening snapshot.
 */
export function auditFinanceLedger(l: FinanceLedger): string[] {
  const issues:string[]=[];
  if(!l||!l.profiles||!Array.isArray(l.journal)||!Number.isSafeInteger(l.cycle)||l.cycle<0)return ["invalid_ledger_structure"];
  for(const [id,p] of Object.entries(l.profiles)){
    if(!id||p.characterId!==id||![p.cash,p.bank,p.netIncome,p.lifestyle,p.otherDebt].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=MAX_MINOR_UNITS))issues.push("invalid_profile:"+id);
  }
  const keys=new Set<string>(),bankRows=new Map<string,JournalEntry[]>(),transfers=new Map<string,JournalEntry[]>();
  for(const j of l.journal){
    if(!j||typeof j.key!=="string"||!j.key.trim()){issues.push("invalid_journal_key");continue;}
    if(keys.has(j.key))issues.push("duplicate_journal_key:"+j.key); keys.add(j.key);
    if(!l.profiles[j.characterId])issues.push("journal_character_missing:"+j.key);
    if(!Number.isSafeInteger(j.amount)||j.amount<0||j.amount>MAX_MINOR_UNITS)issues.push("invalid_journal_amount:"+j.key);
    if(!Number.isSafeInteger(j.cycle)||j.cycle<0||j.cycle>l.cycle)issues.push("invalid_journal_cycle:"+j.key);
    if(!JOURNAL_KINDS.includes(j.kind))issues.push("invalid_journal_kind:"+j.key);
    if(j.kind==="transfer-out"||j.kind==="transfer-in"){
      const id=j.key.replace(/:(out|in)$/,"");const rows=transfers.get(id)??[];rows.push(j);transfers.set(id,rows);
      if(!j.counterpartyId||!l.profiles[j.counterpartyId])issues.push("transfer_counterparty_missing:"+j.key);
    }
    if(j.key.startsWith("bank:")){
      const id=j.key.slice(5).split(":")[0],rows=bankRows.get(id)??[];rows.push(j);bankRows.set(id,rows);
    }
  }
  for(const [id,rows] of transfers){
    const out=rows.filter(j=>j.kind==="transfer-out"),inside=rows.filter(j=>j.kind==="transfer-in");
    if(out.length!==1||inside.length!==1)issues.push("transfer_pair_incomplete:"+id);
    else if(out[0].amount!==inside[0].amount||out[0].characterId!==inside[0].counterpartyId||inside[0].characterId!==out[0].counterpartyId||out[0].counterpartyId!==inside[0].characterId)issues.push("transfer_pair_mismatch:"+id);
  }
  for(const [id,rows] of bankRows){
    const fingerprints=new Set(rows.map(j=>j.requestFingerprint).filter((x):x is string=>!!x));
    if(fingerprints.size>1)issues.push("bank_request_fingerprint_conflict:"+id);
    if(rows.some(j=>!j.requestFingerprint))issues.push("bank_request_fingerprint_missing:"+id);
  }
  const totals=new Map<string,{cash:number;bank:number;complete:boolean}>();
  for(const j of l.journal){
    const row=totals.get(j.characterId)??{cash:0,bank:0,complete:true};
    if(!Number.isSafeInteger(j.cashDelta)||!Number.isSafeInteger(j.bankDelta))row.complete=false;
    else {row.cash+=j.cashDelta!;row.bank+=j.bankDelta!;}
    totals.set(j.characterId,row);
  }
  for(const [id,p] of Object.entries(l.profiles)){
    const row=totals.get(id);
    if(!row)issues.push("balance_opening_record_missing:"+id);
    else if(!row.complete)issues.push("balance_journal_incomplete:"+id);
    else if(row.cash!==p.cash||row.bank!==p.bank)issues.push("balance_reconciliation_mismatch:"+id);
  }
  return [...new Set(issues)].sort();
}

/** Transaction history for one character, newest first. Records tracked exceptions, not itemised bills. */
export const historyOf = (l: FinanceLedger, characterId: string): JournalEntry[] => l.journal.filter((j) => j.characterId === characterId).reverse();

// ---- persistence ---------------------------------------------------------------------------------------------------

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const str = (v: unknown) => (typeof v === "string" ? v : "");
const money = (v: unknown) => (typeof v === "number" && Number.isSafeInteger(v) && v >= 0 && v <= MAX_MINOR_UNITS ? v : 0);
const cyc = (v: unknown) => (typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? v : 0);
const STATES = ["scheduled", "paid", "unpaid", "waived", "deferred", "settled"];

function normalizeAgreement(raw: unknown, campaignId: string): FinancingAgreement | null {
  if (!isObj(raw) || str(raw.campaignId) !== campaignId || !str(raw.id) || !str(raw.characterId)) return null;
  if (!PURCHASE_CATEGORIES.includes(raw.category as PurchaseCategory) || raw.category === "consumable") return null;
  const installments = (Array.isArray(raw.installments) ? raw.installments : []).filter(isObj).map((i): Installment => ({ n: cyc(i.n), dueCycle: cyc(i.dueCycle), amount: money(i.amount), state: STATES.includes(String(i.state)) ? (i.state as Installment["state"]) : "scheduled", paidCycle: i.paidCycle === null ? null : cyc(i.paidCycle), txKey: str(i.txKey) }));
  if (!installments.length) return null;
  const asset = isObj(raw.asset) ? raw.asset : {};
  const residual = isObj(raw.residual) ? { amount: money(raw.residual.amount), terms: str(raw.residual.terms) } : null;
  return {
    schemaVersion: FINANCING_SCHEMA_VERSION, id: str(raw.id), campaignId, characterId: str(raw.characterId), creationFingerprint:typeof raw.creationFingerprint==="string"?raw.creationFingerprint:undefined, lender: str(raw.lender) || "Cindrix Financial", retailerId: str(raw.retailerId), orderId: str(raw.orderId),
    orderLineIds: Array.isArray(raw.orderLineIds) ? raw.orderLineIds.filter((x): x is string => typeof x === "string") : [],
    asset: { sku: str(asset.sku), name: str(asset.name), instanceId: str(asset.instanceId), custody: asset.custody === "character" || asset.custody === "lender" ? asset.custody : "pending-delivery" },
    currency: str(raw.currency) || "USD", category: raw.category as PurchaseCategory, price: money(raw.price), down: money(raw.down), principal: money(raw.principal), charge: money(raw.charge), total: money(raw.total), term: cyc(raw.term),
    installment: money(raw.installment), installments, createdCycle: cyc(raw.createdCycle), status: raw.status === "completed" || raw.status === "repossessed" || raw.status === "cancelled" ? raw.status : "active", collectionSuspended: raw.collectionSuspended === true,
    recovery: raw.recovery === "pending" ? "pending" : "none", residual, version: Math.max(1, cyc(raw.version)),
    audit: (Array.isArray(raw.audit) ? raw.audit : []).filter(isObj).map((x): Audit => ({ at: str(x.at), cycle: cyc(x.cycle), actor: str(x.actor), action: str(x.action), note: str(x.note) })),
  };
}

const ORDER_STATES: OrderState[] = ["draft", "quoted", "reserved", "paid", "processing", "dispatched", "delivered", "collected", "cancelled", "failed", "returned"];
function normalizeCommerce(raw: unknown, _known: string[]): CommerceState {
  const base = emptyCommerce();
  if (!isObj(raw)) return base;
  const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  const stock: Record<string, number> = {};
  if (isObj(raw.stock)) for (const [k, v] of Object.entries(raw.stock)) if (typeof v === "number" && Number.isSafeInteger(v) && v >= 0) stock[k] = v;
  const financeable: Record<string, PurchaseCategory> = {};
  if (isObj(raw.financeable)) for (const [k, v] of Object.entries(raw.financeable)) if (PURCHASE_CATEGORIES.includes(v as PurchaseCategory) && v !== "consumable") financeable[k] = v as PurchaseCategory;
  const orders = (Array.isArray(raw.orders) ? raw.orders : []).filter(isObj).filter((o) => str(o.id) && str(o.characterId)).map((o): Order => ({
    id: str(o.id), checkoutId: str(o.checkoutId), characterId: str(o.characterId), seller: str(o.seller), shippingClass: str(o.shippingClass), state: ORDER_STATES.includes(o.state as OrderState) ? (o.state as OrderState) : "failed",
    lines: (Array.isArray(o.lines) ? o.lines : []).filter(isObj).map((l): OrderLine => ({ lineId: str(l.lineId), productId: str(l.productId), name: str(l.name), qty: cyc(l.qty), unitCents: money(l.unitCents) })),
    merchandise: money(o.merchandise), tax: money(o.tax), shipping: money(o.shipping), total: money(o.total), method: o.method === "cash" ? "cash" : "debit",
    financed: isObj(o.financed) ? { agreementId: str(o.financed.agreementId), down: money(o.financed.down), principal: money(o.financed.principal) } : null,
    paid: money(o.paid), refunded: money(o.refunded), createdCycle: cyc(o.createdCycle),
    history: (Array.isArray(o.history) ? o.history : []).filter(isObj).map((h) => ({ state: ORDER_STATES.includes(h.state as OrderState) ? (h.state as OrderState) : "failed", cycle: cyc(h.cycle), actor: str(h.actor), note: str(h.note) })),
  }));
  const ids = new Set<string>();
  const inventory = (Array.isArray(raw.inventory) ? raw.inventory : []).filter(isObj).filter((h) => str(h.instanceId) && !ids.has(str(h.instanceId)) && !!ids.add(str(h.instanceId))).map((h): Holding => ({
    instanceId: str(h.instanceId), characterId: str(h.characterId), productId: str(h.productId), name: str(h.name), qty: Math.max(1, cyc(h.qty)), orderId: str(h.orderId), lineId: str(h.lineId), agreementId: str(h.agreementId),
    custody: h.custody === "lender" || h.custody === "returned" ? h.custody : "character",
  }));
  const acks: Record<string, Ack> = {};
  if (isObj(raw.acks)) for (const [k, v] of Object.entries(raw.acks)) if (isObj(v) && str(v.id)) acks[k] = { id: str(v.id), characterId: str(v.characterId), status: (["accepted", "rejected", "pending", "stale", "duplicate"].includes(String(v.status)) ? v.status : "rejected") as AckStatus, message: str(v.message), cycle: cyc(v.cycle) };
  const pending = (Array.isArray(raw.pending) ? raw.pending : []).filter(isObj).filter((x) => str(x.id)).map((x): PendingRequest => ({ id: str(x.id), characterId: str(x.characterId), kind: str(x.kind), payload: str(x.payload), cycle: cyc(x.cycle) }));
  const t = isObj(raw.tax) ? raw.tax : {};
  const bp = (v: unknown, d: number) => (typeof v === "number" && Number.isSafeInteger(v) && v >= 0 && v <= 10_000 ? v : d);
  const checkoutFingerprints:Record<string,string>={}; if(isObj(raw.checkoutFingerprints)) for(const [id,fp] of Object.entries(raw.checkoutFingerprints)) if(typeof fp==="string"&&fp)checkoutFingerprints[id]=fp;
  return { stock, orders, inventory, financeable, checkoutFingerprints, tax: { enabled: t.enabled === true, generalBp: bp(t.generalBp, 600), groceryBp: bp(t.groceryBp, 0), medicalBp: bp(t.medicalBp, 0) }, storefront: typeof raw.storefront === "boolean" ? raw.storefront : null, checkouts: strs(raw.checkouts), acks, pending };
}

/** Accept anything saved or imported. Records of another campaign are dropped; an old save with no ledger starts empty. */
export function normalizeLedger(raw: unknown, campaignId: string): FinanceLedger {
  const base = emptyLedger(campaignId);
  if (!isObj(raw)) return base;
  // A ledger belongs to exactly one campaign. One stamped for another campaign is never merged in, so balances, journal
  // entries and holds cannot cross over with an agreement or order filter that only looks at some of the records.
  if (typeof raw.campaignId === "string" && raw.campaignId && raw.campaignId !== campaignId) return base;
  const profiles: Record<string, FinanceProfile> = {};
  if (isObj(raw.profiles)) for (const [id, v] of Object.entries(raw.profiles)) if (isObj(v) && id) profiles[id] = { characterId: id, cash: money(v.cash), bank: money(v.bank), netIncome: money(v.netIncome), lifestyle: money(v.lifestyle), otherDebt: money(v.otherDebt), means: v.means === true };
  const agreements = (Array.isArray(raw.agreements) ? raw.agreements : []).map((a) => normalizeAgreement(a, campaignId)).filter((a): a is FinancingAgreement => !!a);
  const seen = new Set<string>();
  const unique = agreements.filter((a) => !seen.has(a.id) && !!seen.add(a.id));
  const repoIds = new Set<string>();
  const repossessions = (Array.isArray(raw.repossessions) ? raw.repossessions : []).filter(isObj).filter((r) => str(r.campaignId) === campaignId && str(r.id) && !repoIds.has(str(r.id)) && !!repoIds.add(str(r.id))).map((r): RepossessionEvent => ({
    schemaVersion: FINANCING_SCHEMA_VERSION, id: str(r.id), campaignId, characterId: str(r.characterId), agreementId: str(r.agreementId), assetInstanceId: str(r.assetInstanceId), cycle: cyc(r.cycle), date: str(r.date), actor: str(r.actor),
    previousStatus: r.previousStatus === "completed" || r.previousStatus === "repossessed" ? r.previousStatus : "active", unpaidAtEvent: cyc(r.unpaidAtEvent), outstandingAtEvent: money(r.outstandingAtEvent),
    settlement: r.settlement === "residual" ? "residual" : "closed", residualAmount: money(r.residualAmount), gmReason: str(r.gmReason),
  }));
  const journal = (Array.isArray(raw.journal) ? raw.journal : []).filter(isObj).filter((j) => str(j.key)).map((j): JournalEntry => ({ key: str(j.key), cycle: cyc(j.cycle), characterId: str(j.characterId), kind: (JOURNAL_KINDS.includes(j.kind as JournalKind) ? j.kind : "expense") as JournalKind, amount: money(j.amount), agreementId: str(j.agreementId), counterpartyId: str(j.counterpartyId), note: str(j.note), date: str(j.date), actor: str(j.actor), currency: str(j.currency) || "USD", requestFingerprint:str(j.requestFingerprint)||undefined, cashDelta:typeof j.cashDelta==="number"&&Number.isSafeInteger(j.cashDelta)?j.cashDelta:undefined, bankDelta:typeof j.bankDelta==="number"&&Number.isSafeInteger(j.bankDelta)?j.bankDelta:undefined }));
  const sv = isObj(raw.services) ? raw.services : {};
  const tri = (v: unknown) => (typeof v === "boolean" ? v : null);
  return {
    ...base, cycle: cyc(raw.cycle), profiles, agreements: unique, repossessions, journal,
    holds: (Array.isArray(raw.holds) ? raw.holds : []).filter(isObj).filter((h) => str(h.characterId)).map((h): Hold => ({ characterId: str(h.characterId), cycle: cyc(h.cycle), kind: h.kind === "order" ? "order" : "base" })),
    requests: Array.isArray(raw.requests) ? raw.requests.filter((x): x is string => typeof x === "string") : [],
    services: { newFinancing: tri(sv.newFinancing), collection: tri(sv.collection), banking: tri(sv.banking) },
    commerce: normalizeCommerce(raw.commerce, agreements.map((a) => a.characterId)),
  };
}
