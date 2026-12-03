/**
 * System notifications for the Mailbox (owner ruling R2). They are messages the software writes about events that already
 * exist in the engines: an order placed or moving along, a monthly statement, a job payment. They carry only facts the ledger
 * holds (amounts, states, names); they invent no fees, deadlines, rules or consequences. Each has a stable id derived from the
 * event, so replaying a ledger, a restore or a second commit never makes a duplicate. They are addressed to one character.
 */
import { characterStatus, type EraKey, type FinanceLedger, type Order, type OrderState } from "./financeLedger";
import { MAX_MAIL, type MailMessage } from "./mail";

const usd = (cents: number) => `${cents < 0 ? "-" : ""}$${(Math.abs(cents) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** The sender shown on a notice. Core uses the established Cindrix names; the other eras use neutral labels because the canon names no in-world sender. */
export const senderFor = (kind: "order" | "statement", era: EraKey) =>
  era === "core" ? (kind === "order" ? "Cindrix Market" : "Cindrix Financial") : kind === "order" ? "Order notice" : "Account statement";

const notice = (id: string, characterId: string, fromName: string, subject: string, body: string, day: number): MailMessage =>
  ({ id, kind: "system", from: "", fromName, to: characterId, subject, body, day, status: "delivered", replyTo: "", attachments: [] });

const NOTED: Partial<Record<OrderState, string>> = {
  processing: "Order being prepared", dispatched: "Order dispatched", delivered: "Order delivered", collected: "Order collected",
  cancelled: "Order cancelled", failed: "Order could not be completed", returned: "Return processed",
};
const lines = (o: Order) => o.lines.map((l) => `${l.qty} x ${l.name}`).join("\n");

export function orderNotices(prev: FinanceLedger, next: FinanceLedger, era: EraKey, day: number): MailMessage[] {
  const before = new Map(prev.commerce.orders.map((o) => [o.id, o]));
  const out: MailMessage[] = [];
  for (const o of next.commerce.orders) {
    const from = senderFor("order", era);
    const p = before.get(o.id);
    if (!p) {
      out.push(notice(`sys-order-${o.id}-confirmed`, o.characterId, from, "Order confirmed",
        `Your order from ${o.seller} is confirmed.\n${lines(o)}\nTotal: ${usd(o.total)}, ${o.method === "cash" ? "paid in cash" : "paid by debit"}${o.financed ? `, financed (down payment ${usd(o.financed.down)})` : ""}.`, day));
    } else if (p.state !== o.state && NOTED[o.state]) {
      const refund = o.state === "cancelled" || o.state === "returned" ? (o.refunded > 0 ? `\nRefunded: ${usd(o.refunded)}.` : "") : "";
      const note = o.history.at(-1)?.note ? `\nNote: ${o.history.at(-1)!.note}` : "";
      out.push(notice(`sys-order-${o.id}-${o.state}`, o.characterId, from, NOTED[o.state]!, `Your order from ${o.seller}:\n${lines(o)}${refund}${note}`, day));
    }
  }
  return out;
}

/** One statement per character for each month the ledger just processed (at most the last three), from that month's journal. */
export function statementNotices(prev: FinanceLedger, next: FinanceLedger, era: EraKey, day: number): MailMessage[] {
  if (next.cycle <= prev.cycle) return [];
  const out: MailMessage[] = [];
  for (let c = Math.max(prev.cycle + 1, next.cycle - 2); c <= next.cycle; c++) {
    for (const id of Object.keys(next.profiles).sort()) {
      const mine = next.journal.filter((j) => j.cycle === c && j.characterId === id);
      if (!mine.length) continue;
      const sum = (kinds: string[]) => mine.filter((j) => kinds.includes(j.kind)).reduce((s, j) => s + j.amount, 0);
      const rows = [`Income: ${usd(sum(["income"]))}`, `Lifestyle and other debts: ${usd(sum(["expense"]))}`];
      const inst = sum(["installment"]);
      if (inst) rows.push(`Installment payments: ${usd(inst)}`);
      if (c === next.cycle) rows.push(`Balance now: bank ${usd(next.profiles[id]!.bank)}, cash ${usd(next.profiles[id]!.cash)}`);
      const st = characterStatus(next, id);
      if (c === next.cycle && (st.status === "overdue" || st.status === "suspended" || st.status === "default")) rows.push(`Account status: ${st.status} (${st.unpaid} unpaid installment${st.unpaid === 1 ? "" : "s"}).`);
      out.push(notice(`sys-statement-${id}-${c}`, id, senderFor("statement", era), `Statement for month ${c}`, rows.join("\n"), day));
    }
  }
  return out;
}

/** What a payment of a job's fee tells the character. The amount and account are the ones the GM entered. */
export const jobPaymentNotice = (missionId: string, characterId: string, client: string, title: string, cents: number, account: "cash" | "bank", day: number): MailMessage =>
  notice(`sys-jobpay-${missionId}-${characterId}`, characterId, client.trim() || "Job payment", "Payment received", `Payment for the job "${title || "job"}": ${usd(cents)}, into your ${account === "cash" ? "cash" : "bank account"}.`, day);

/** Notices for everything the step from `prev` to `next` changed. */
export const systemNotices = (prev: FinanceLedger, next: FinanceLedger, era: EraKey, day: number): MailMessage[] => [...orderNotices(prev, next, era, day), ...statementNotices(prev, next, era, day)];

/** Adds notices whose id is not in the mailbox yet. A full mailbox drops the surplus rather than refusing the event it describes. */
export function addNotices(mail: MailMessage[], notices: MailMessage[]): MailMessage[] {
  const have = new Set(mail.map((m) => m.id));
  const fresh = notices.filter((n) => !have.has(n.id));
  return fresh.length ? [...mail, ...fresh].slice(-MAX_MAIL) : mail;
}
