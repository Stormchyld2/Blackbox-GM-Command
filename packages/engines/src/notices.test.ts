import { describe, expect, it } from "vitest";
import { marketProduct, market } from "@blackbox/rules";
import { addNotices, advanceOrder, advanceTo, cancelOrder, confirmCheckout, emptyLedger, jobPaymentNotice, setProfile, statementNotices, systemNotices, orderNotices, type FinanceLedger, type Result } from "./index";

const ok = (r: Result): FinanceLedger => { if (!r.ok) throw new Error(r.error); return r.ledger; };
const radio = market.products.find((p) => p.id === "SKU-0001")!;
const wallet = () => ok(setProfile(emptyLedger("camp1"), "ana", { cash: 100_000, bank: 5_000_000, netIncome: 400_000, lifestyle: 260_000 }));
const req = { checkoutId: "co1", characterId: "ana", cart: [{ productId: radio.id, qty: 1 }], method: "debit" as const, actor: "GM", era: "core" as const };

describe("order notices", () => {
  it("confirms a new order with only what the ledger holds, from the established name in Core and a neutral one elsewhere", () => {
    const a = wallet(); const b = ok(confirmCheckout(a, marketProduct, req));
    const [n] = orderNotices(a, b, "core", 4);
    expect(n).toMatchObject({ id: `sys-order-${b.commerce.orders[0]!.id}-confirmed`, kind: "system", to: "ana", fromName: "Cindrix Market", subject: "Order confirmed", day: 4, status: "delivered" });
    expect(n!.body).toContain("1 x");
    expect(n!.body).toContain("$55.98");
    expect(orderNotices(a, b, "dead-zone", 4)[0]!.fromName).toBe("Order notice");
  });
  it("tells the character when the order moves, is cancelled or refunded, and stays quiet on states that mean nothing new", () => {
    const placed = ok(confirmCheckout(wallet(), marketProduct, req));
    const id = placed.commerce.orders[0]!.id;
    const sent = ok(advanceOrder(placed, { orderId: id, to: "dispatched", actor: "GM", note: "Left the depot" }));
    expect(orderNotices(placed, sent, "core", 5).map((n) => n.subject)).toEqual(["Order dispatched"]);
    expect(orderNotices(placed, sent, "core", 5)[0]!.body).toContain("Left the depot");
    expect(orderNotices(sent, sent, "core", 5)).toEqual([]);
    const cancelled = ok(cancelOrder(placed, { orderId: id, actor: "GM" }));
    expect(orderNotices(placed, cancelled, "core", 5)[0]).toMatchObject({ subject: "Order cancelled" });
    expect(orderNotices(placed, cancelled, "core", 5)[0]!.body).toContain("Refunded");
  });
});

describe("statements and job payments", () => {
  it("sends one statement per character for each processed month, from that month's journal", () => {
    const a = wallet(); const b = ok(advanceTo(a, 2, "core"));
    const s = statementNotices(a, b, "core", 30);
    expect(s.map((n) => n.id)).toEqual(["sys-statement-ana-1", "sys-statement-ana-2"]);
    expect(s[1]).toMatchObject({ to: "ana", fromName: "Cindrix Financial", subject: "Statement for month 2" });
    expect(s[1]!.body).toContain("Income: $4,000.00");
    expect(s[1]!.body).toContain("Lifestyle and other debts: $2,600.00");
    expect(s[1]!.body).toContain("Balance now: bank");
    expect(s[0]!.body).not.toContain("Balance now");
    expect(statementNotices(b, b, "core", 30)).toEqual([]);
    expect(systemNotices(a, b, "core", 30).length).toBe(2);
  });
  it("only the last three months are written after a long jump", () => {
    const a = wallet(); const b = ok(advanceTo(a, 8, "core"));
    expect(statementNotices(a, b, "core", 1).map((n) => n.id)).toEqual(["sys-statement-ana-6", "sys-statement-ana-7", "sys-statement-ana-8"]);
  });
  it("a job payment names the client, the GM's amount and the account", () => {
    const n = jobPaymentNotice("m1", "ana", "Fire captain", "Fix the generator", 15_000, "cash", 9);
    expect(n).toMatchObject({ id: "sys-jobpay-m1-ana", to: "ana", fromName: "Fire captain", subject: "Payment received" });
    expect(n.body).toBe('Payment for the job "Fix the generator": $150.00, into your cash.');
    expect(jobPaymentNotice("m1", "ana", " ", "", 100, "bank", 1).fromName).toBe("Job payment");
  });
});

describe("addNotices", () => {
  it("never adds the same notice twice", () => {
    const a = wallet(); const b = ok(advanceTo(a, 1, "core"));
    const n = statementNotices(a, b, "core", 1);
    const once = addNotices([], n);
    expect(once).toHaveLength(1);
    expect(addNotices(once, n)).toBe(once);
  });
});
