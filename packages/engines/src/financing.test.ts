import { describe, expect, it } from "vitest";
import { FINANCING_DEFAULTS, checkFinancing, minimumDown, paymentStatus, quoteFinancing, repoEligibility, type FinancingContext, type FinancingPerson, type FinancingAgreement } from "./financing";

const person = (o: Partial<FinancingPerson> = {}): FinancingPerson => ({ accessibleFunds: 5_000_000, netMonthlyIncome: 400_000, lifestyleExpense: 260_000, otherDebtPayments: 0, existingFinancingPayments: 0, means: false, unpaidInstallments: 0, repossessions: 0, ...o });
const ctx = (o: Partial<FinancingContext> = {}): FinancingContext => ({ upfrontCharges: 0, gmRequiredDown: 0, newFinancingAvailable: true, retailerAvailable: true, inStock: true, gmApproved: true, reviewed: true, ...o });
const car = { price: 2_400_000, down: 240_000, term: 48, category: "vehicle" };

describe("quoteFinancing", () => {
  it("matches the F18B reference case: $24,000 vehicle, 48 months", () => {
    const r = quoteFinancing(car);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.quote).toMatchObject({ principal: 2_160_000, charge: 216_000, total: 2_376_000, installment: 49_500, finalInstallment: 49_500, maxInstallment: 49_500 });
    expect(r.quote.schedule).toHaveLength(48);
    expect(r.quote.schedule.reduce((a, b) => a + b, 0)).toBe(2_376_000);
  });
  it("reference affordability: $4,000 income, $2,600 lifestyle leaves $905", () => {
    const c = checkFinancing(car, person(), ctx());
    expect(c.blockers).toEqual([]);
    expect(c.eligible).toBe(true);
    expect(c.monthly).toEqual({ debtPayments: 49_500, debtLimit: 100_000, totalExpenses: 309_500, remaining: 90_500 });
  });
  it("rounds the minimum down payment up", () => {
    expect(minimumDown(10_001)).toBe(1001);
    expect(quoteFinancing({ price: 10_001, down: 1000, term: 12, category: "professional" }).ok).toBe(false);
    expect(quoteFinancing({ price: 10_001, down: 1001, term: 12, category: "professional" }).ok).toBe(true);
  });
  it("rejects terms outside the category, consumables and unknown categories", () => {
    expect(quoteFinancing({ ...car, term: 12 })).toMatchObject({ ok: false });
    expect(quoteFinancing({ ...car, term: 60 }).ok).toBe(true);
    expect(quoteFinancing({ price: 50_000, down: 5000, term: 6, category: "consumable" })).toMatchObject({ ok: false });
    expect(quoteFinancing({ price: 50_000, down: 5000, term: 6, category: "" })).toMatchObject({ ok: false });
    expect(quoteFinancing({ price: 50_000, down: 5000, term: 6, category: "__proto__" })).toMatchObject({ ok: false });
    expect(quoteFinancing({ price: 50_000, down: 5000, term: 6, category: "personal-durable" }).ok).toBe(true);
    expect(quoteFinancing({ price: 50_000, down: 5000, term: 7, category: "personal-durable" }).ok).toBe(false);
  });
  it("puts the rounding remainder in the final payment", () => {
    const r = quoteFinancing({ price: 100_001, down: 10_001, term: 7 * 0 + 12, category: "professional" });
    expect(r.ok && r.quote.total).toBe(r.ok ? r.quote.schedule.reduce((a, b) => a + b, 0) : 0);
    if (r.ok) {
      expect(r.quote.charge).toBe(Math.floor((90_000 * 1000 + 5000) / 10_000));
      expect(r.quote.finalInstallment).toBe(r.quote.total - r.quote.installment * 11);
      expect(r.quote.maxInstallment).toBe(Math.max(r.quote.installment, r.quote.finalInstallment));
    }
  });
  it("rounds the charge half-up once", () => {
    // principal 45 cents x 10% = 4.5 -> 5
    const r = quoteFinancing({ price: 50, down: 5, term: 6, category: "personal-durable" });
    expect(r.ok && r.quote.charge).toBe(5);
  });
  it("rejects nonpositive, fractional, negative and oversized amounts", () => {
    for (const bad of [{ price: 0 }, { price: -5 }, { price: 10.5 }, { price: 2e12 }, { down: -1 }, { down: 2_400_000 }, { down: 3_000_000 }, { down: 1.5 }]) expect(quoteFinancing({ ...car, ...bad }).ok).toBe(false);
  });
  it("rejects an installment under one cent", () => {
    expect(quoteFinancing({ price: 12, down: 11, term: 24, category: "vehicle" }).ok).toBe(false);
  });
});

describe("checkFinancing", () => {
  it("blocks Means characters from cash financing", () => {
    expect(checkFinancing(car, person({ means: true }), ctx()).blockers.join()).toMatch(/Means/);
  });
  it("blocks when down payment funds are short", () => {
    expect(checkFinancing(car, person({ accessibleFunds: 239_999 }), ctx()).blockers.join()).toMatch(/Accessible funds/);
    expect(checkFinancing(car, person({ accessibleFunds: 240_000 }), ctx({ upfrontCharges: 1 })).blockers.join()).toMatch(/Accessible funds/);
    expect(checkFinancing(car, person({ accessibleFunds: 240_000 }), ctx()).eligible).toBe(true);
  });
  it("blocks when there is no recurring income", () => {
    expect(checkFinancing(car, person({ netMonthlyIncome: 0 }), ctx()).eligible).toBe(false);
  });
  it("enforces 25% of net income across all debts", () => {
    expect(checkFinancing(car, person({ otherDebtPayments: 50_500 }), ctx()).eligible).toBe(true);
    expect(checkFinancing(car, person({ otherDebtPayments: 50_501 }), ctx()).blockers.join()).toMatch(/25%/);
    expect(checkFinancing(car, person({ existingFinancingPayments: 60_000 }), ctx()).eligible).toBe(false);
  });
  it("blocks when income cannot cover lifestyle plus debts", () => {
    const c = checkFinancing(car, person({ lifestyleExpense: 360_000 }), ctx());
    expect(c.blockers.join()).toMatch(/Income does not cover/);
  });
  it("uses the highest scheduled installment for affordability", () => {
    // limit exactly the regular payment but the final payment is larger by the remainder
    const input = { price: 100_007, down: 10_001, term: 12, category: "professional" };
    const q = quoteFinancing(input);
    if (!q.ok) throw new Error("quote");
    expect(q.quote.finalInstallment).toBeGreaterThan(q.quote.installment);
    const income = Math.ceil(((q.quote.finalInstallment - 1) * 10_000) / 2500) + 1;
    const c = checkFinancing(input, person({ netMonthlyIncome: income, lifestyleExpense: 0 }), ctx());
    expect(c.monthly?.debtPayments).toBe(q.quote.finalInstallment);
  });
  it("counts several simultaneous agreements", () => {
    expect(checkFinancing(car, person({ existingFinancingPayments: 49_500 * 2 }), ctx()).eligible).toBe(false);
    expect(checkFinancing(car, person({ existingFinancingPayments: 49_500 }), ctx()).eligible).toBe(true);
  });
  it("suspends new financing at two unpaid installments", () => {
    expect(checkFinancing(car, person({ unpaidInstallments: 1 }), ctx()).eligible).toBe(true);
    expect(checkFinancing(car, person({ unpaidInstallments: 2 }), ctx()).blockers.join()).toMatch(/suspended/);
  });
  it("needs GM authorization and, after a repossession, a GM review", () => {
    expect(checkFinancing(car, person(), ctx({ gmApproved: false })).needs).toEqual(["GM authorization"]);
    expect(checkFinancing(car, person({ repossessions: 1 }), ctx({ reviewed: false })).needs).toEqual(["GM review of repossession history"]);
    expect(checkFinancing(car, person({ repossessions: 1 }), ctx()).needs).toEqual([]);
  });
  it("lets the GM require a larger down payment", () => {
    expect(checkFinancing(car, person(), ctx({ gmRequiredDown: 100_000 })).blockers.join()).toMatch(/larger down/);
    expect(checkFinancing({ ...car, down: 340_000 }, person(), ctx({ gmRequiredDown: 100_000 })).eligible).toBe(true);
  });
  it("denies when the era, seller or stock does not allow it", () => {
    expect(checkFinancing(car, person(), ctx({ newFinancingAvailable: false })).eligible).toBe(false);
    expect(checkFinancing(car, person(), ctx({ retailerAvailable: false })).eligible).toBe(false);
    expect(checkFinancing(car, person(), ctx({ inStock: false })).eligible).toBe(false);
  });
});

describe("status and repo thresholds", () => {
  it("maps unpaid counts to status", () => {
    expect(paymentStatus(0, false)).toBe("none");
    expect(paymentStatus(0, true)).toBe("current");
    expect(paymentStatus(1, true)).toBe("overdue");
    expect(paymentStatus(2, true)).toBe("suspended");
    expect(paymentStatus(3, true)).toBe("default");
    expect(FINANCING_DEFAULTS.defaultAt).toBe(3);
  });
  const agreement = (unpaid: number, custody = "character" as const): FinancingAgreement => ({
    asset: { custody }, status: "active", installments: Array.from({ length: 6 }, (_, i) => ({ state: i < unpaid ? "unpaid" : "scheduled" })),
  } as unknown as FinancingAgreement);
  it("REPO needs three unpaid, an active agreement and the asset in the character's hands", () => {
    expect(repoEligibility(agreement(2)).eligible).toBe(false);
    expect(repoEligibility(agreement(3)).eligible).toBe(true);
    expect(repoEligibility(agreement(3, "pending-delivery" as never)).eligible).toBe(false);
    expect(repoEligibility(agreement(3, "lender" as never)).eligible).toBe(false);
  });
});
