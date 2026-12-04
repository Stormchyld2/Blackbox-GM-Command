/**
 * Player requests over the store-and-forward mailbox (F33). The player app only submits requests; GM Command validates and
 * commits them on the authoritative ledger and answers with an acknowledgment. Everything here is pure and idempotent: a
 * replayed or out-of-order request gets the stored answer and never moves money twice. `playerView` is the ONLY data a
 * player client may receive, so GM-only fields never leave the GM host.
 */
import { outstandingBalance, paidCount, remainingCount, unpaidCount, paymentStatus, monthlyObligation } from "./financing";
import {
  accessibleFunds, deposit, historyOf, monthlyFigures, settleEarly, transfer, withdraw, type Ack, type EraKey, type FinanceLedger, type PendingRequest, type Result, characterStatus, hasRepo,
} from "./financeLedger";
import { type Delivery, type PlayerSend } from "./mail";
import { MISSION_APPLY, parseApplication } from "./missions";
import { confirmCheckout, type Catalogue, type CheckoutRequest } from "./marketplace";

export type RequestKind = "deposit" | "withdraw" | "transfer" | "settle-early" | "checkout" | "character-submit" | "mission-apply" | "message-send";
export interface Envelope {
  /** Stable request ID chosen by the player app; the idempotency key. */
  id: string;
  campaignId: string;
  characterId: string;
  kind: RequestKind;
  /** Version of the agreement the player last saw (settle-early); a mismatch is stale. */
  baseVersion?: number;
  payload: Record<string, unknown>;
}
export interface Applied { ledger: FinanceLedger; ack: Ack }

const MAX_ACKS = 500;
const num = (v: unknown) => (typeof v === "number" && Number.isSafeInteger(v) ? v : NaN);
const withAck = (l: FinanceLedger, ack: Ack): Applied => {
  const keys = Object.keys(l.commerce.acks);
  const acks = { ...l.commerce.acks, [ack.id]: ack };
  for (const k of keys.slice(0, Math.max(0, keys.length + 1 - MAX_ACKS))) delete acks[k];
  return { ledger: { ...l, commerce: { ...l.commerce, acks } }, ack };
};
const reject = (l: FinanceLedger, e: Envelope, status: Ack["status"], message: string): Applied => withAck(l, { id: e.id, characterId: e.characterId, status, message, cycle: l.cycle });

/**
 * Apply one request. `authenticated` is the character the transport has authenticated: a request for anyone else is rejected.
 * Financing and restricted goods are never auto-approved: a checkout that needs the GM is parked as pending.
 */
export function applyRequest(l: FinanceLedger, cat: Catalogue, e: Envelope, ctx: { authenticated: string; era: EraKey; date?: string; /** Whether a job is on the board for this character; supplied by the GM host, which owns the campaign. */ jobOpen?: (characterId: string, missionId: string) => boolean; /** Stores a player's message on the GM host (the campaign owns the mailbox). Idempotent by message id. */ deliver?: (m: PlayerSend) => Delivery }): Applied {
  const known = l.commerce.acks[e.id];
  if (known) return { ledger: l, ack: { ...known, status: known.status === "pending" ? "pending" : "duplicate" } };
  if (!e.id || typeof e.id !== "string") return { ledger: l, ack: { id: String(e.id ?? ""), characterId: e.characterId, status: "rejected", message: "A request ID is required.", cycle: l.cycle } };
  if (e.campaignId !== l.campaignId) return reject(l, e, "rejected", "This request is for a different campaign.");
  if (e.characterId !== ctx.authenticated) return reject(l, e, "rejected", "You can only act for your own character.");
  if (e.kind === "character-submit") return parkSubmission(l, e);
  if (e.kind === MISSION_APPLY) return parkApplication(l, e, ctx.jobOpen);
  if (e.kind === "message-send") return sendMessage(l, e, ctx.deliver);
  if (!l.profiles[e.characterId]) return reject(l, e, "rejected", "Your character has no recorded finances.");
  const base = { requestId: e.id, characterId: e.characterId, actor: "player", era: ctx.era, date: ctx.date };
  let result: Result;
  const p = e.payload ?? {};
  switch (e.kind) {
    case "deposit": case "withdraw": {
      const amount = num(p.amountCents);
      if (!(amount > 0)) return reject(l, e, "rejected", "Enter an amount greater than zero.");
      // A player's own request counts as claiming access; the GM host still gates on the banking service.
      result = (e.kind === "deposit" ? deposit : withdraw)(l, { ...base, amount, accessConfirmed: p.access === true });
      break;
    }
    case "transfer": {
      const amount = num(p.amountCents);
      if (!(amount > 0)) return reject(l, e, "rejected", "Enter an amount greater than zero.");
      const to = typeof p.toCharacterId === "string" ? p.toCharacterId : "";
      result = transfer(l, { ...base, amount, toCharacterId: to, consent: p.consent === true });
      break;
    }
    case "settle-early": {
      const agr = l.agreements.find((a) => a.id === p.agreementId && a.characterId === e.characterId);
      if (!agr) return reject(l, e, "rejected", "That agreement was not found.");
      if (e.baseVersion !== undefined && e.baseVersion !== agr.version) return reject(l, e, "stale", "That agreement changed since you last synced. Refresh and try again.");
      result = settleEarly(l, { agreementId: agr.id, actor: "player" });
      break;
    }
    case "checkout": {
      const r: CheckoutRequest = { checkoutId: e.id, characterId: e.characterId, cart: Array.isArray(p.cart) ? (p.cart as CheckoutRequest["cart"]) : [], method: p.method === "cash" ? "cash" : "debit", finance: p.finance as CheckoutRequest["finance"], options: p.options as CheckoutRequest["options"], actor: "player", era: ctx.era, date: ctx.date };
      result = confirmCheckout(l, cat, r);
      if (!result.ok && /GM (approval|authorization|freight|delivery|expedited)|Still needed|GM review/.test(result.error)) {
        const pending: PendingRequest = { id: e.id, characterId: e.characterId, kind: "checkout", payload: JSON.stringify(p), cycle: l.cycle };
        const parked = withAck({ ...l, commerce: { ...l.commerce, pending: [...l.commerce.pending, pending] } }, { id: e.id, characterId: e.characterId, status: "pending", message: "Waiting for the GM: " + result.error, cycle: l.cycle });
        return parked;
      }
      break;
    }
    default: return reject(l, e, "rejected", "Unknown request.");
  }
  if (!result.ok) return reject(l, e, "rejected", result.error);
  return withAck(result.ledger, { id: e.id, characterId: e.characterId, status: "accepted", message: result.notes[0] ?? "Done.", cycle: l.cycle });
}

/** A character made on the player's device, sent for the GM to accept or decline (docs: standalone creation and handoff). */
export const MAX_SUBMISSION_BYTES = 256 * 1024;
export const SUBMISSION_KIND = "character-submit";
export interface SubmissionPayload { sheetId: string; version: number; sheet: Record<string, unknown> }

/**
 * Park a submitted character as a pending request. It changes nothing in the campaign until the GM accepts. A newer version of
 * the same sheet from the same character replaces the older waiting one; a replayed request id gets its stored answer upstream.
 */
function parkSubmission(l: FinanceLedger, e: Envelope): Applied {
  const p = e.payload ?? {};
  const sheet = p.sheet as Record<string, unknown> | undefined;
  if (typeof p.sheetId !== "string" || !p.sheetId || !sheet || typeof sheet !== "object" || Array.isArray(sheet)) return reject(l, e, "rejected", "That character could not be read.");
  const text = JSON.stringify({ sheetId: p.sheetId, version: num(p.version) || 1, sheet });
  if (text.length > MAX_SUBMISSION_BYTES) return reject(l, e, "rejected", "That character is too large to send. Remove or shrink the portrait and try again.");
  const older = l.commerce.pending.filter((x) => x.kind === SUBMISSION_KIND && x.characterId === e.characterId && (JSON.parse(x.payload) as SubmissionPayload).sheetId === p.sheetId);
  let acks = { ...l.commerce.acks };
  for (const o of older) acks[o.id] = { id: o.id, characterId: o.characterId, status: "stale", message: "Replaced by a newer version you sent.", cycle: l.cycle };
  const pending: PendingRequest = { id: e.id, characterId: e.characterId, kind: SUBMISSION_KIND, payload: text, cycle: l.cycle };
  const next = { ...l, commerce: { ...l.commerce, acks, pending: [...l.commerce.pending.filter((x) => !older.includes(x)), pending] } };
  return withAck(next, { id: e.id, characterId: e.characterId, status: "pending", message: "Sent. Waiting for your GM to accept this character.", cycle: l.cycle });
}

/** The waiting submissions, for the GM's review list. */
export function pendingSubmissions(l: FinanceLedger): { id: string; characterId: string; cycle: number; sheetId: string; version: number; sheet: Record<string, unknown> }[] {
  return l.commerce.pending.filter((x) => x.kind === SUBMISSION_KIND).map((x) => ({ id: x.id, characterId: x.characterId, cycle: x.cycle, ...(JSON.parse(x.payload) as SubmissionPayload) }));
}

/** GM decision on a submitted character. Neither choice can run twice; a decline carries the GM's reason back to the player. */
export function resolveSubmission(l: FinanceLedger, id: string, d: { accept: boolean; reason?: string }): Applied | { error: string } {
  const pend = l.commerce.pending.find((x) => x.id === id && x.kind === SUBMISSION_KIND);
  if (!pend) return { error: "That character is no longer waiting." };
  const rest = { ...l, commerce: { ...l.commerce, pending: l.commerce.pending.filter((x) => x.id !== id), acks: Object.fromEntries(Object.entries(l.commerce.acks).filter(([k]) => k !== id)) } };
  const reason = (d.reason ?? "").trim().slice(0, 500);
  return d.accept
    ? withAck(rest, { id, characterId: pend.characterId, status: "accepted", message: "Accepted by the GM.", cycle: l.cycle })
    : withAck(rest, { id, characterId: pend.characterId, status: "rejected", message: reason ? `The GM declined this character: ${reason}` : "The GM declined this character.", cycle: l.cycle });
}

/** GM decision on a parked checkout. Approving runs it with the GM's approvals; declining rejects it. Neither can run twice. */
export function resolvePending(l: FinanceLedger, cat: Catalogue, id: string, d: { approve: boolean; approvedProducts?: string[]; gmApprovedFinancing?: boolean; reviewedRepo?: boolean; gmQuotes?: Record<string, number>; era: EraKey; actor: string }): Applied | { error: string } {
  const pend = l.commerce.pending.find((x) => x.id === id);
  if (!pend) return { error: "That request is no longer waiting." };
  const rest = { ...l, commerce: { ...l.commerce, pending: l.commerce.pending.filter((x) => x.id !== id), acks: Object.fromEntries(Object.entries(l.commerce.acks).filter(([k]) => k !== id)) } };
  const e = { id, characterId: pend.characterId };
  if (!d.approve) return withAck(rest, { ...e, status: "rejected", message: "The GM declined this request.", cycle: l.cycle });
  const p = JSON.parse(pend.payload) as Record<string, unknown>;
  const r = confirmCheckout(rest, cat, {
    checkoutId: id, characterId: pend.characterId, cart: (p.cart as CheckoutRequest["cart"]) ?? [], method: p.method === "cash" ? "cash" : "debit", finance: p.finance as CheckoutRequest["finance"],
    options: { ...(p.options as object), gmQuotes: { ...((p.options as { gmQuotes?: object })?.gmQuotes ?? {}), ...(d.gmQuotes ?? {}) } }, approvedProducts: d.approvedProducts, gmApprovedFinancing: d.gmApprovedFinancing, reviewedRepo: d.reviewedRepo, actor: d.actor, era: d.era,
  });
  if (!r.ok) return { error: r.error };
  return withAck(r.ledger, { ...e, status: "accepted", message: "Approved by the GM.", cycle: l.cycle });
}

/** The ONLY data a player client receives: their own finances, never the GM's notes or anyone else's records. */
export function playerView(l: FinanceLedger, characterId: string, era: EraKey, names: Record<string, string> = {}) {
  const f = monthlyFigures(l, characterId);
  const st = characterStatus(l, characterId);
  const mine = l.agreements.filter((a) => a.characterId === characterId);
  const title = (id: string) => names[id] ?? "";
  return {
    campaignId: l.campaignId, cycle: l.cycle, characterId, name: title(characterId),
    balances: { cash: f.cash, bank: f.bank, owned: f.funds, accessible: accessibleFunds(l, characterId, era) },
    monthly: { income: f.netIncome, lifestyle: f.lifestyle, otherDebt: f.otherDebt, financing: f.financing, totalExpenses: f.totalExpenses, remaining: f.remaining },
    status: { payment: paymentStatus(st.unpaid, st.active > 0, l.config), unpaid: st.unpaid, activeAgreements: st.active, repo: hasRepo(l, characterId) },
    agreements: mine.map((a) => ({
      id: a.id, version: a.version, asset: a.asset.name, status: a.status, lender: a.lender, price: a.price, down: a.down, principal: a.principal, charge: a.charge, total: a.total, term: a.term, installment: a.installment,
      outstanding: outstandingBalance(a), paid: paidCount(a), remaining: remainingCount(a), overdue: unpaidCount(a), nextDue: a.installments.find((i) => i.state === "scheduled" || i.state === "unpaid")?.dueCycle ?? null,
      collectionSuspended: a.collectionSuspended, monthly: monthlyObligation(a), assetCustody: a.asset.custody, recoveryPending: a.recovery === "pending", residual: a.residual,
    })),
    repossessions: l.repossessions.filter((r) => r.characterId === characterId).map((r) => ({ agreementId: r.agreementId, cycle: r.cycle, date: r.date, settlement: r.settlement, residualAmount: r.residualAmount })),
    history: historyOf(l, characterId).slice(0, 200).map((h) => ({ key: h.key, cycle: h.cycle, date: h.date ?? "", kind: h.kind, amount: h.amount, with: h.counterpartyId ? title(h.counterpartyId) : "", reference: h.agreementId || (h.note?.startsWith("order") ? h.note : "") })),
    orders: l.commerce.orders.filter((o) => o.characterId === characterId).map((o) => ({ id: o.id, seller: o.seller, state: o.state, total: o.total, paid: o.paid, refunded: o.refunded, lines: o.lines.map((x) => ({ name: x.name, qty: x.qty })) })),
    holdings: l.commerce.inventory.filter((h) => h.characterId === characterId).map((h) => ({ instanceId: h.instanceId, name: h.name, qty: h.qty, custody: h.custody })),
    /** Minimum identity only: no balances, no finances of anyone else. */
    recipients: Object.keys(l.profiles).filter((id) => id !== characterId).map((id) => ({ id, name: title(id) })),
    pending: l.commerce.pending.filter((p) => p.characterId === characterId).map((p) => ({ id: p.id, kind: p.kind })),
    acks: Object.values(l.commerce.acks).filter((a) => a.characterId === characterId),
  };
}


/**
 * A player's application for a published job, parked for the GM. It changes nothing until the GM accepts. Only a job that is
 * on the board for this character can be applied to, and a repeat for the same job gets the answer already waiting.
 */
function parkApplication(l: FinanceLedger, e: Envelope, jobOpen?: (characterId: string, missionId: string) => boolean): Applied {
  const a = parseApplication(e);
  if (!a) return reject(l, e, "rejected", "Choose a job to apply for.");
  if (!jobOpen || !jobOpen(e.characterId, a.missionId)) return reject(l, e, "rejected", "That job is not on the board any more.");
  const again = l.commerce.pending.find((x) => x.kind === MISSION_APPLY && x.characterId === e.characterId && (JSON.parse(x.payload) as { missionId?: string }).missionId === a.missionId);
  if (again) return withAck(l, { id: e.id, characterId: e.characterId, status: "pending", message: "You have already applied for this job. Waiting for the GM.", cycle: l.cycle });
  const pending: PendingRequest = { id: e.id, characterId: e.characterId, kind: MISSION_APPLY, payload: JSON.stringify(a), cycle: l.cycle };
  return withAck({ ...l, commerce: { ...l.commerce, pending: [...l.commerce.pending, pending] } }, { id: e.id, characterId: e.characterId, status: "pending", message: "Applied. Waiting for the GM.", cycle: l.cycle });
}

/** GM decision on an application. Neither choice can run twice; a decline carries the GM's reason back to the player. */
export function resolveApplication(l: FinanceLedger, id: string, d: { accept: boolean; reason?: string }): Applied | { error: string } {
  const pend = l.commerce.pending.find((x) => x.id === id && x.kind === MISSION_APPLY);
  if (!pend) return { error: "That application is no longer waiting." };
  const rest = { ...l, commerce: { ...l.commerce, pending: l.commerce.pending.filter((x) => x.id !== id), acks: Object.fromEntries(Object.entries(l.commerce.acks).filter(([k]) => k !== id)) } };
  const reason = (d.reason ?? "").trim().slice(0, 500);
  return d.accept
    ? withAck(rest, { id, characterId: pend.characterId, status: "accepted", message: "The GM accepted you for this job.", cycle: l.cycle })
    : withAck(rest, { id, characterId: pend.characterId, status: "rejected", message: reason ? `The GM did not take you on for this job: ${reason}` : "The GM did not take you on for this job.", cycle: l.cycle });
}


/** A player's message. Delivery is automatic; the GM host decides only whether the GM has asked to hold messages for release. */
function sendMessage(l: FinanceLedger, e: Envelope, deliver?: (m: PlayerSend) => Delivery): Applied {
  const p = e.payload ?? {};
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  if (!deliver) return reject(l, e, "rejected", "Messages are not available right now.");
  // The GM host turns the pictures a phone sends into its own stored references before this runs; a problem is reported here.
  if (typeof p.attachError === "string" && p.attachError) return reject(l, e, "rejected", p.attachError);
  const d = deliver({ id: e.id, from: e.characterId, fromName: str(p.fromName), to: str(p.to), subject: str(p.subject), body: str(p.body), replyTo: str(p.replyTo), attachments: Array.isArray(p.attachments) ? (p.attachments as never[]) : [] });
  if (!d.ok) return reject(l, e, "rejected", d.error);
  return withAck(l, { id: e.id, characterId: e.characterId, status: "accepted", message: d.held ? "Sent. Your GM has to release it before it is delivered." : "Delivered.", cycle: l.cycle });
}
