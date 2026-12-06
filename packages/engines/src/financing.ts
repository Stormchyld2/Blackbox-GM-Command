/**
 * Cindrix Financial purchase financing (F18B). Pure, deterministic and integer-only: every amount is a whole number of
 * minor currency units (USD cents for the Core baseline). Nothing here changes campaign state; the GM Command ledger
 * applies the results. All numbers live in FINANCING_DEFAULTS and are PROPOSED WORKING DEFAULTS pending the owner's
 * numerical ratification and playtest (F18B header), so no app may type them again.
 */

export const FINANCING_SCHEMA_VERSION = 1;
/** Largest amount accepted, in minor units (10 billion dollars). Keeps every product below Number.MAX_SAFE_INTEGER. */
export const MAX_MINOR_UNITS = 1_000_000_000_000;

export type PurchaseCategory = "personal-durable" | "professional" | "vehicle" | "commercial" | "agricultural" | "consumable";

export interface FinancingConfig {
  /** Minimum down payment, basis points of the eligible price (1000 = 10%), rounded up. */
  minDownBp: number;
  /** All scheduled significant debt payments, basis points of net monthly income (2500 = 25%). */
  maxDebtBp: number;
  /** Flat financing charge, basis points of financed principal (1000 = 10%), rounded half-up once. */
  chargeBp: number;
  /** Unpaid installments at which new financing is suspended. */
  suspendAt: number;
  /** Unpaid installments at which the agreement is in default and repossession becomes the GM's option. */
  defaultAt: number;
  /** Repayment terms in months, by category. An absent or empty category is ineligible. */
  terms: Record<PurchaseCategory, number[]>;
}

export const FINANCING_DEFAULTS: Readonly<FinancingConfig> = Object.freeze({
  minDownBp: 1000,
  maxDebtBp: 2500,
  chargeBp: 1000,
  suspendAt: 2,
  defaultAt: 3,
  terms: {
    "personal-durable": [6, 12, 24],
    professional: [12, 24, 36],
    vehicle: [24, 36, 48, 60],
    commercial: [24, 36, 48, 60],
    agricultural: [24, 36, 48, 60],
    consumable: [],
  },
});

export const PURCHASE_CATEGORIES = Object.keys(FINANCING_DEFAULTS.terms) as PurchaseCategory[];
export const CATEGORY_LABELS: Record<PurchaseCategory, string> = {
  "personal-durable": "Personal durable equipment",
  professional: "Professional equipment",
  vehicle: "Vehicle",
  commercial: "Commercial equipment",
  agricultural: "Agricultural equipment",
  consumable: "Routine consumable (not financeable)",
};

const isMoney = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n) && n >= 0 && n <= MAX_MINOR_UNITS;
const ceilDiv = (a: number, b: number) => Math.floor((a + b - 1) / b);

/** Terms allowed for a category; an unknown or unspecified category is ineligible. */
export function allowedTerms(category: string | undefined, config: FinancingConfig = FINANCING_DEFAULTS): number[] {
  return (category && Object.hasOwn(config.terms, category) ? config.terms[category as PurchaseCategory] : []) ?? [];
}

/** Smallest legal down payment: ceil(price x minDown). */
export const minimumDown = (price: number, config: FinancingConfig = FINANCING_DEFAULTS) => ceilDiv(price * config.minDownBp, 10_000);

export interface Quote {
  price: number;
  down: number;
  principal: number;
  charge: number;
  /** Principal plus charge: the contractual repayment. */
  total: number;
  term: number;
  /** Regular payment, floor(total / term). */
  installment: number;
  /** Last payment: the regular payment plus any rounding remainder. */
  finalInstallment: number;
  /** The highest scheduled installment, used for every affordability test. */
  maxInstallment: number;
  /** Every scheduled amount in order; sums to `total`. */
  schedule: number[];
}
export interface QuoteInput { price: number; down: number; term: number; category: string }
export type QuoteResult = { ok: true; quote: Quote } | { ok: false; issues: string[] };

/** Price an offer. Read-only: it checks the product rules only, not the character (see checkFinancing). */
export function quoteFinancing(input: QuoteInput, config: FinancingConfig = FINANCING_DEFAULTS): QuoteResult {
  const issues: string[] = [];
  const { price, down, term, category } = input;
  if (!isMoney(price) || price <= 0) issues.push("The purchase price must be a positive whole number of cents.");
  if (!isMoney(down)) issues.push("The down payment must be a whole number of cents, zero or more.");
  if (category === "consumable" || allowedTerms(category, config).length === 0) issues.push("This purchase category is not eligible for financing.");
  else if (!Number.isInteger(term) || !allowedTerms(category, config).includes(term)) issues.push(`A ${term}-month term is not available for this category. Choose ${allowedTerms(category, config).join(", ")}.`);
  if (issues.length) return { ok: false, issues };
  const min = minimumDown(price, config);
  if (down < min) issues.push(`The down payment is below the ${config.minDownBp / 100}% minimum (${min} cents).`);
  if (down >= price) issues.push("The down payment must be less than the price: nothing would be financed.");
  if (issues.length) return { ok: false, issues };
  const principal = price - down;
  const charge = Math.floor((principal * config.chargeBp + 5000) / 10_000);
  const total = principal + charge;
  const installment = Math.floor(total / term);
  if (installment < 1) return { ok: false, issues: ["The installment would be less than one cent."] };
  const finalInstallment = total - installment * (term - 1);
  const schedule = Array.from({ length: term }, (_, i) => (i === term - 1 ? finalInstallment : installment));
  return { ok: true, quote: { price, down, principal, charge, total, term, installment, finalInstallment, maxInstallment: Math.max(installment, finalInstallment), schedule } };
}

export interface FinancingPerson {
  /** Cash plus bank the character can reach now. Count each asset once. */
  accessibleFunds: number;
  /** Established recurring take-home income per month, 0 if none documented. */
  netMonthlyIncome: number;
  lifestyleExpense: number;
  /** Existing significant debt payments that are NOT Cindrix agreements in this ledger. */
  otherDebtPayments: number;
  /** Highest scheduled installments of the agreements already running. */
  existingFinancingPayments: number;
  /** Means 0 to 6 characters use Means, not cash financing. */
  means: boolean;
  /** Installments currently unpaid across the character's agreements. */
  unpaidInstallments: number;
  /** Completed repossessions for this character in this campaign. */
  repossessions: number;
}
export interface FinancingContext {
  /** Charges payable now besides the down payment (tax, shipping, other noneligible lines). */
  upfrontCharges: number;
  /** Extra down payment the GM requires on top of the minimum, after a repossession review. */
  gmRequiredDown: number;
  newFinancingAvailable: boolean;
  retailerAvailable: boolean;
  inStock: boolean;
  gmApproved: boolean;
  /** The GM has reviewed the repossession history (needed when there is one). */
  reviewed: boolean;
}
export interface FinancingCheck {
  /** Nothing in `blockers` means the request may proceed once `needs` are met. */
  blockers: string[];
  /** Discretionary steps the GM still owes: authorisation and REPO review. */
  needs: string[];
  eligible: boolean;
  quote?: Quote;
  /** Monthly figures with the proposed payment included. */
  monthly?: { debtPayments: number; debtLimit: number; totalExpenses: number; remaining: number };
}

/** The 25% test, the income test and every other F18B gate, in one pass. Returns reasons, never throws. */
export function checkFinancing(input: QuoteInput, person: FinancingPerson, ctx: FinancingContext, config: FinancingConfig = FINANCING_DEFAULTS): FinancingCheck {
  const blockers: string[] = [];
  const needs: string[] = [];
  if (person.means) blockers.push("Means characters do not use cash financing. Use GM adjudication.");
  if (!ctx.newFinancingAvailable) blockers.push("New financing is not available here (era or banking service).");
  if (!ctx.retailerAvailable) blockers.push("The seller or product is not available to this character.");
  if (!ctx.inStock) blockers.push("The item is not in stock.");
  if (person.unpaidInstallments >= config.suspendAt) blockers.push(`New financing is suspended: ${person.unpaidInstallments} installments are unpaid.`);
  if (person.netMonthlyIncome <= 0) blockers.push("No established recurring income is recorded.");
  const q = quoteFinancing(input, config);
  if (!q.ok) return { blockers: [...blockers, ...q.issues], needs, eligible: false };
  const quote = q.quote;
  if (ctx.gmRequiredDown > 0 && quote.down < minimumDown(quote.price, config) + ctx.gmRequiredDown) blockers.push("The GM requires a larger down payment than this.");
  if (quote.down + ctx.upfrontCharges > person.accessibleFunds) blockers.push("Accessible funds do not cover the down payment and upfront charges.");
  const debtPayments = person.otherDebtPayments + person.existingFinancingPayments + quote.maxInstallment;
  const debtLimit = Math.floor((person.netMonthlyIncome * config.maxDebtBp) / 10_000);
  if (debtPayments > debtLimit) blockers.push(`Scheduled debt payments (${debtPayments}) would exceed ${config.maxDebtBp / 100}% of net income (${debtLimit}).`);
  const totalExpenses = person.lifestyleExpense + person.otherDebtPayments + person.existingFinancingPayments + quote.maxInstallment;
  if (totalExpenses > person.netMonthlyIncome) blockers.push("Income does not cover lifestyle, existing debts and the new payment.");
  if (!ctx.gmApproved) needs.push("GM authorization");
  if (person.repossessions > 0 && !ctx.reviewed) needs.push("GM review of repossession history");
  return { blockers, needs, eligible: blockers.length === 0, quote, monthly: { debtPayments, debtLimit, totalExpenses, remaining: person.netMonthlyIncome - totalExpenses } };
}

// ---- ledger records -------------------------------------------------------------------------------------------

export type InstallmentState = "scheduled" | "paid" | "unpaid" | "waived" | "deferred" | "settled";
export interface Installment {
  n: number;
  /** In-game financial cycle (month index) the installment falls due. */
  dueCycle: number;
  amount: number;
  state: InstallmentState;
  /** Cycle it was actually settled in, or null. */
  paidCycle: number | null;
  /** Stable transaction key of the payment, or "". */
  txKey: string;
}
export type AgreementStatus = "active" | "completed" | "repossessed" | "cancelled";
export type AssetCustody = "pending-delivery" | "character" | "lender";
export interface Asset {
  sku: string;
  name: string;
  /** Existing inventory instance id once delivered; "" before. The ledger never copies the asset. */
  instanceId: string;
  custody: AssetCustody;
}
export interface Audit { at: string; cycle: number; actor: string; action: string; note: string }
export interface FinancingAgreement {
  schemaVersion: number;
  id: string;
  campaignId: string;
  characterId: string;
  /** Immutable payload identity used to reject conflicting agreement-ID replays. */
  creationFingerprint?: string;
  lender: string;
  retailerId: string;
  orderId: string;
  orderLineIds: string[];
  asset: Asset;
  currency: string;
  category: PurchaseCategory;
  price: number;
  down: number;
  principal: number;
  charge: number;
  total: number;
  term: number;
  installment: number;
  installments: Installment[];
  createdCycle: number;
  status: AgreementStatus;
  /** GM suspended collection for this agreement: due installments are deferred, never counted as missed. */
  collectionSuspended: boolean;
  /** Pending recovery after the GM attempted REPO and the asset could not be recovered. */
  recovery: "none" | "pending";
  /** Agreed residual debt after a repossession, explicit and GM-entered. Never calculated. */
  residual: { amount: number; terms: string } | null;
  /** Increments on every change, so a companion can detect a stale copy. */
  version: number;
  audit: Audit[];
}
export interface RepossessionEvent {
  schemaVersion: number;
  id: string;
  campaignId: string;
  characterId: string;
  agreementId: string;
  assetInstanceId: string;
  cycle: number;
  date: string;
  actor: string;
  previousStatus: AgreementStatus;
  unpaidAtEvent: number;
  outstandingAtEvent: number;
  settlement: "closed" | "residual";
  residualAmount: number;
  /** GM-only: never sent to a player. */
  gmReason: string;
}

// ---- derived views -----------------------------------------------------------------------------------------------

export const unpaidCount = (a: FinancingAgreement) => a.installments.filter((i) => i.state === "unpaid").length;
export const outstandingBalance = (a: FinancingAgreement) =>
  a.status === "active" ? a.installments.filter((i) => i.state === "scheduled" || i.state === "unpaid" || i.state === "deferred").reduce((s, i) => s + i.amount, 0) : 0;
export const paidCount = (a: FinancingAgreement) => a.installments.filter((i) => i.state === "paid").length;
export const remainingCount = (a: FinancingAgreement) => (a.status === "active" ? a.installments.filter((i) => i.state === "scheduled" || i.state === "unpaid" || i.state === "deferred").length : 0);
/** The scheduled installment still to come, or the next one owed; 0 when the agreement is closed. */
export function nextInstallment(a: FinancingAgreement): Installment | undefined {
  return a.status === "active" ? a.installments.find((i) => i.state === "scheduled" || i.state === "unpaid" || i.state === "deferred") : undefined;
}
/** The amount an active agreement adds to monthly expenses: the highest remaining scheduled installment is not used here; the next regular one is. */
export const monthlyObligation = (a: FinancingAgreement) => (a.status === "active" && !a.collectionSuspended ? nextInstallment(a)?.amount ?? 0 : 0);

export type PaymentStatus = "none" | "current" | "overdue" | "suspended" | "default";
/** Status from the number of currently unpaid installments (F18B 4). Zero agreements is "none". */
export function paymentStatus(unpaid: number, hasActive: boolean, config: FinancingConfig = FINANCING_DEFAULTS): PaymentStatus {
  if (unpaid >= config.defaultAt) return "default";
  if (unpaid >= config.suspendAt) return "suspended";
  if (unpaid >= 1) return "overdue";
  return hasActive ? "current" : "none";
}

/** Eligible for REPO: active, still subject to the agreement, held by the character, three or more unpaid. */
export function repoEligibility(a: FinancingAgreement, config: FinancingConfig = FINANCING_DEFAULTS): { eligible: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (a.status !== "active") reasons.push("The agreement is closed.");
  if (unpaidCount(a) < config.defaultAt) reasons.push(`Only ${unpaidCount(a)} unpaid installment(s); ${config.defaultAt} are needed.`);
  if (a.asset.custody !== "character") reasons.push(a.asset.custody === "lender" ? "The asset is already with the lender." : "The asset has not been delivered.");
  return { eligible: reasons.length === 0, reasons };
}
