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
export interface FinanceServices { newFinancing: boolean | null; collection: boolean | null }
export type JournalKind = "income" | "expense" | "installment" | "down" | "settle" | "arrears";
export interface JournalEntry { key: string; cycle: number; characterId: string; kind: JournalKind; amount: number; agreementId: string }
export type HoldKind = "base" | "order";
/** A cycle the ledger will not settle by itself: obligations exceed funds and F18 gives no priority, so the GM decides. */
export interface Hold { characterId: string; cycle: number; kind: HoldKind }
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
}
export type Result = { ok: true; ledger: FinanceLedger; notes: string[] } | { ok: false; error: string };
const fail = (error: string): Result => ({ ok: false, error });

export const emptyLedger = (campaignId: string): FinanceLedger => ({
  schemaVersion: FINANCING_SCHEMA_VERSION, campaignId, cycle: 0, profiles: {}, agreements: [], repossessions: [], journal: [], holds: [], requests: [],
  services: { newFinancing: null, collection: null }, config: FINANCING_DEFAULTS,
});

export const blankProfile = (characterId: string, seed: Partial<FinanceProfile> = {}): FinanceProfile => ({ characterId, cash: 0, bank: 0, netIncome: 0, lifestyle: 0, otherDebt: 0, means: false, ...seed });
export const funds = (p: FinanceProfile) => p.cash + p.bank;

/** What the era normally allows. Core: all. Signal Lost: existing debts persist and are collected, but the GM must switch new financing on. Dead Zone: nothing automatic. */
export function eraServices(era: EraKey): { newFinancing: boolean; collection: boolean } {
  return era === "core" ? { newFinancing: true, collection: true } : era === "signal-lost" ? { newFinancing: false, collection: true } : { newFinancing: false, collection: false };
}
export const effectiveServices = (l: FinanceLedger, era: EraKey) => ({ newFinancing: l.services.newFinancing ?? eraServices(era).newFinancing, collection: l.services.collection ?? eraServices(era).collection });

const agreementsOf = (l: FinanceLedger, characterId: string) => l.agreements.filter((a) => a.characterId === characterId);
const copy = (l: FinanceLedger): FinanceLedger => structuredClone(l);
const audit = (a: FinancingAgreement, cycle: number, actor: string, action: string, note = "", at = ""): void => {
  a.audit.push({ at, cycle, actor, action, note });
  a.version += 1;
};
const hasKey = (l: FinanceLedger, key: string) => l.journal.some((j) => j.key === key);
function spend(p: FinanceProfile, amount: number): boolean {
  if (amount > funds(p)) return false;
  const fromBank = Math.min(p.bank, amount);
  p.bank -= fromBank;
  p.cash -= amount - fromBank;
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

export function personOf(l: FinanceLedger, characterId: string): FinancingPerson {
  const p = l.profiles[characterId] ?? blankProfile(characterId);
  const active = agreementsOf(l, characterId).filter((a) => a.status === "active");
  return {
    accessibleFunds: funds(p), netMonthlyIncome: p.netIncome, lifestyleExpense: p.lifestyle, otherDebtPayments: p.otherDebt,
    existingFinancingPayments: active.reduce((s, a) => s + Math.max(0, ...a.installments.filter((i) => i.state !== "paid" && i.state !== "waived" && i.state !== "settled").map((i) => i.amount)), 0),
    means: p.means, unpaidInstallments: active.reduce((s, a) => s + unpaidCount(a), 0), repossessions: l.repossessions.filter((r) => r.characterId === characterId).length,
  };
}

export function setProfile(l: FinanceLedger, characterId: string, patch: Partial<Omit<FinanceProfile, "characterId">>): Result {
  const next = copy(l);
  const p = { ...blankProfile(characterId), ...next.profiles[characterId] };
  for (const [k, v] of Object.entries(patch) as [keyof FinanceProfile, unknown][]) {
    if (k === "means") p.means = v === true;
    else if (k !== "characterId") {
      if (typeof v !== "number" || !Number.isSafeInteger(v) || v < 0 || v > MAX_MINOR_UNITS) return fail("Amounts must be whole cents, zero or more.");
      (p[k] as number) = v;
    }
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
  /** Marketplace stock and access, true when the GM enters the agreement by hand. */
  retailerAvailable?: boolean;
  inStock?: boolean;
}
export function checkNew(l: FinanceLedger, n: NewAgreement): FinancingCheck {
  const ctx: FinancingContext = {
    upfrontCharges: n.upfrontCharges ?? 0, gmRequiredDown: n.gmRequiredDown ?? 0, newFinancingAvailable: effectiveServices(l, n.era).newFinancing, retailerAvailable: n.retailerAvailable ?? true,
    inStock: n.inStock ?? true, gmApproved: n.gmApproved, reviewed: n.reviewed === true,
  };
  return checkFinancing(n.input, personOf(l, n.characterId), ctx, l.config);
}

/** Create an agreement. Deducts only the down payment and upfront charges: no loan money reaches the wallet, and the asset is not granted before delivery. */
export function createAgreement(l: FinanceLedger, n: NewAgreement): Result {
  if (l.agreements.some((a) => a.id === n.id)) return { ok: true, ledger: l, notes: ["Duplicate request: that agreement already exists."] };
  const check = checkNew(l, n);
  if (!check.eligible || !check.quote) return fail(check.blockers.join(" "));
  if (check.needs.length) return fail("Still needed: " + check.needs.join(", ") + ".");
  const q = check.quote;
  const next = copy(l);
  const p = next.profiles[n.characterId] ?? blankProfile(n.characterId);
  if (!spend(p, q.down + (n.upfrontCharges ?? 0))) return fail("Accessible funds do not cover the down payment and upfront charges.");
  next.profiles[n.characterId] = p;
  const installments: Installment[] = q.schedule.map((amount, i) => ({ n: i + 1, dueCycle: next.cycle + 1 + i, amount, state: "scheduled", paidCycle: null, txKey: "" }));
  const a: FinancingAgreement = {
    schemaVersion: FINANCING_SCHEMA_VERSION, id: n.id, campaignId: next.campaignId, characterId: n.characterId, lender: n.lender ?? "Cindrix Financial", retailerId: n.retailerId ?? "", orderId: n.orderId ?? "",
    orderLineIds: n.orderLineIds ?? [], asset: { sku: n.sku ?? "", name: n.assetName, instanceId: n.delivered ? n.instanceId ?? "" : "", custody: n.delivered ? "character" : "pending-delivery" },
    currency: n.currency ?? "USD", category: n.input.category as PurchaseCategory, price: q.price, down: q.down, principal: q.principal, charge: q.charge, total: q.total, term: q.term, installment: q.installment,
    installments, createdCycle: next.cycle, status: "active", collectionSuspended: false, recovery: "none", residual: null, version: 1, audit: [],
  };
  audit(a, next.cycle, n.actor, "created", `${CATEGORY_LABELS[a.category]}; down ${q.down}, financed ${q.principal}`, n.at);
  a.version = 1;
  next.agreements.push(a);
  next.journal.push({ key: `down:${a.id}`, cycle: next.cycle, characterId: n.characterId, kind: "down", amount: q.down + (n.upfrontCharges ?? 0), agreementId: a.id });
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
  l.journal.push({ key, cycle, characterId: a.characterId, kind, amount: i.amount, agreementId: a.id });
  return true;
}

export type HoldChoice = "installments-first" | "lifestyle-first" | "oldest-first" | "newest-first";

function settleInstallments(l: FinanceLedger, p: FinanceProfile, c: number, collectionOn: boolean, order: "oldest" | "newest", notes: string[]): void {
  const mine = agreementsOf(l, p.characterId).filter((a) => a.status === "active");
  if (order === "newest") mine.reverse();
  for (const a of mine) {
    const i = a.installments.find((x) => x.dueCycle === c && x.state === "scheduled");
    if (!i) continue;
    if (!collectionOn || a.collectionSuspended) { i.state = "deferred"; a.version += 1; continue; }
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
      next.journal.push({ key: `income:${id}:${c}`, cycle: c, characterId: id, kind: "income", amount: p.netIncome, agreementId: "" });
      p.bank += p.netIncome;
      const base = p.lifestyle + p.otherDebt;
      const due = agreementsOf(next, id).filter((a) => a.status === "active" && !a.collectionSuspended && a.installments.some((i) => i.dueCycle === c && i.state === "scheduled"));
      const dueTotal = due.reduce((s, a) => s + (a.installments.find((i) => i.dueCycle === c && i.state === "scheduled")?.amount ?? 0), 0);
      const payable = collectionOn;
      if (funds(p) < base && payable && dueTotal > 0) { next.holds.push({ characterId: id, cycle: c, kind: "base" }); held = true; continue; }
      if (payable && due.length > 1 && funds(p) - base < dueTotal) { next.holds.push({ characterId: id, cycle: c, kind: "order" }); held = true; continue; }
      if (spend(p, base)) next.journal.push({ key: baseKey, cycle: c, characterId: id, kind: "expense", amount: base, agreementId: "" });
      else { const all = funds(p); spend(p, all); next.journal.push({ key: baseKey, cycle: c, characterId: id, kind: "expense", amount: all, agreementId: "" }); notes.push(`${id}: income did not cover lifestyle and debts in cycle ${c}; funds are zero, nothing went negative.`); }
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
  const takeBase = () => { const amt = Math.min(base, funds(p)); spend(p, amt); next.journal.push({ key: baseKey, cycle: c, characterId, kind: "expense", amount: amt, agreementId: "" }); };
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
    if (!p || funds(p) < owed) return `Funds do not cover the remaining balance (${owed} cents).`;
    for (const i of a.installments) if (i.state !== "paid" && i.state !== "waived" && i.state !== "settled") {
      if (!spend(p, i.amount)) return "Funds do not cover the remaining balance.";
      i.state = "paid"; i.paidCycle = next.cycle; i.txKey = `settle:${a.id}:${i.n}`;
      next.journal.push({ key: i.txKey, cycle: next.cycle, characterId: a.characterId, kind: "settle", amount: i.amount, agreementId: a.id });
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
  return { ok: true, ledger: next, notes: [] };
}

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
    schemaVersion: FINANCING_SCHEMA_VERSION, id: str(raw.id), campaignId, characterId: str(raw.characterId), lender: str(raw.lender) || "Cindrix Financial", retailerId: str(raw.retailerId), orderId: str(raw.orderId),
    orderLineIds: Array.isArray(raw.orderLineIds) ? raw.orderLineIds.filter((x): x is string => typeof x === "string") : [],
    asset: { sku: str(asset.sku), name: str(asset.name), instanceId: str(asset.instanceId), custody: asset.custody === "character" || asset.custody === "lender" ? asset.custody : "pending-delivery" },
    currency: str(raw.currency) || "USD", category: raw.category as PurchaseCategory, price: money(raw.price), down: money(raw.down), principal: money(raw.principal), charge: money(raw.charge), total: money(raw.total), term: cyc(raw.term),
    installment: money(raw.installment), installments, createdCycle: cyc(raw.createdCycle), status: raw.status === "completed" || raw.status === "repossessed" ? raw.status : "active", collectionSuspended: raw.collectionSuspended === true,
    recovery: raw.recovery === "pending" ? "pending" : "none", residual, version: Math.max(1, cyc(raw.version)),
    audit: (Array.isArray(raw.audit) ? raw.audit : []).filter(isObj).map((x): Audit => ({ at: str(x.at), cycle: cyc(x.cycle), actor: str(x.actor), action: str(x.action), note: str(x.note) })),
  };
}

/** Accept anything saved or imported. Records of another campaign are dropped; an old save with no ledger starts empty. */
export function normalizeLedger(raw: unknown, campaignId: string): FinanceLedger {
  const base = emptyLedger(campaignId);
  if (!isObj(raw)) return base;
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
  const journal = (Array.isArray(raw.journal) ? raw.journal : []).filter(isObj).filter((j) => str(j.key)).map((j): JournalEntry => ({ key: str(j.key), cycle: cyc(j.cycle), characterId: str(j.characterId), kind: (["income", "expense", "installment", "down", "settle", "arrears"].includes(String(j.kind)) ? j.kind : "expense") as JournalKind, amount: money(j.amount), agreementId: str(j.agreementId) }));
  const sv = isObj(raw.services) ? raw.services : {};
  const tri = (v: unknown) => (typeof v === "boolean" ? v : null);
  return {
    ...base, cycle: cyc(raw.cycle), profiles, agreements: unique, repossessions, journal,
    holds: (Array.isArray(raw.holds) ? raw.holds : []).filter(isObj).filter((h) => str(h.characterId)).map((h): Hold => ({ characterId: str(h.characterId), cycle: cyc(h.cycle), kind: h.kind === "order" ? "order" : "base" })),
    requests: Array.isArray(raw.requests) ? raw.requests.filter((x): x is string => typeof x === "string") : [],
    services: { newFinancing: tri(sv.newFinancing), collection: tri(sv.collection) },
  };
}
