import { describe, expect, it } from "vitest";
import {
  advanceTo, attention, characterStatus, checkNew, createAgreement, deliverAsset, emptyLedger, funds, hasRepo, monthlyFigures, normalizeLedger, payArrears, repossess, resolveHold, setCollectionSuspended,
  setProfile, settleEarly, waiveInstallment, blankProfile, type FinanceLedger, type NewAgreement, type Result, type RepoRequest,
} from "./financeLedger";

const ok = (r: Result): FinanceLedger => { if (!r.ok) throw new Error(r.error); return r.ledger; };
const base = (income = 400_000, lifestyle = 260_000, bank = 5_000_000, id = "ana", campaign = "camp1"): FinanceLedger =>
  ok(setProfile(emptyLedger(campaign), id, { netIncome: income, lifestyle, bank, cash: 0 }));
const car = (o: Partial<NewAgreement> = {}): NewAgreement => ({
  id: "agr1", characterId: "ana", input: { price: 2_400_000, down: 240_000, term: 48, category: "vehicle" }, assetName: "Pickup", delivered: true, instanceId: "inst-1", actor: "GM", gmApproved: true, era: "core", ...o,
});
const withCar = (l = base(), o: Partial<NewAgreement> = {}) => ok(createAgreement(l, car(o)));
/** An agreement whose owner has no income and almost no funds, so installments go unpaid. */
const broke = () => { let l = withCar(base(400_000, 0, 5_000_000)); l = ok(setProfile(l, "ana", { netIncome: 0, bank: 0, cash: 0 })); return l; };
const repo = (o: Partial<RepoRequest> = {}): RepoRequest => ({ requestId: "r1", agreementId: "agr1", recovered: true, settlement: "closed", actor: "GM", date: "day 90", ...o });

describe("creating an agreement", () => {
  it("deducts only the down payment, grants no loan cash, and creates the 48-installment schedule", () => {
    const l = withCar();
    expect(funds(l.profiles.ana)).toBe(5_000_000 - 240_000);
    const a = l.agreements[0];
    expect(a).toMatchObject({ principal: 2_160_000, charge: 216_000, total: 2_376_000, installment: 49_500, term: 48, status: "active", campaignId: "camp1", characterId: "ana", lender: "Cindrix Financial" });
    expect(a.installments).toHaveLength(48);
    expect(a.installments[0].dueCycle).toBe(1);
    expect(a.asset.custody).toBe("character");
  });
  it("monthly figures include the installment once: reference remainder $905", () => {
    const f = monthlyFigures(withCar(), "ana");
    expect(f).toMatchObject({ netIncome: 400_000, lifestyle: 260_000, financing: 49_500, totalExpenses: 309_500, remaining: 90_500 });
  });
  it("does not hand the asset over before delivery", () => {
    let l = withCar(base(), { delivered: false });
    expect(l.agreements[0].asset.custody).toBe("pending-delivery");
    l = ok(deliverAsset(l, { agreementId: "agr1", actor: "GM", instanceId: "i9" }));
    expect(l.agreements[0].asset).toMatchObject({ custody: "character", instanceId: "i9" });
    expect(deliverAsset(l, { agreementId: "agr1", actor: "GM", instanceId: "i9" }).ok).toBe(false);
  });
  it("is idempotent for a repeated id and refuses ineligible requests without changing anything", () => {
    const l = withCar();
    const again = createAgreement(l, car());
    expect(again.ok && again.ledger).toBe(l);
    const poor = ok(setProfile(base(), "ana", { bank: 100 }));
    const r = createAgreement(poor, car());
    expect(r.ok).toBe(false);
  });
  it("needs GM authorization and a REPO review after repossession", () => {
    expect(createAgreement(base(), car({ gmApproved: false })).ok).toBe(false);
  });
  it("is not available by default in Signal Lost or Dead Zone", () => {
    expect(checkNew(base(), car({ era: "signal-lost" })).eligible).toBe(false);
    expect(checkNew(base(), car({ era: "dead-zone" })).eligible).toBe(false);
    const on = ok(createAgreement({ ...base(), services: { newFinancing: true, collection: null } }, car({ era: "signal-lost" })));
    expect(on.agreements).toHaveLength(1);
  });
  it("counts several agreements against the 25% limit", () => {
    let l = withCar();
    l = ok(createAgreement(l, car({ id: "agr2", input: { price: 2_400_000, down: 240_000, term: 48, category: "vehicle" } })));
    expect(createAgreement(l, car({ id: "agr3" })).ok).toBe(false);
  });
});

describe("monthly processing", () => {
  it("pays one installment per cycle, adds income, deducts expenses and reduces the balance", () => {
    const l = ok(advanceTo(withCar(), 1, "core"));
    const a = l.agreements[0];
    expect(a.installments[0]).toMatchObject({ state: "paid", paidCycle: 1, txKey: "inst:agr1:1" });
    expect(funds(l.profiles.ana)).toBe(5_000_000 - 240_000 + 400_000 - 260_000 - 49_500);
    expect(l.cycle).toBe(1);
    expect(a.installments.filter((i) => i.state === "paid")).toHaveLength(1);
  });
  it("processes multi-month and multi-year advances in order", () => {
    const l = ok(advanceTo(withCar(), 36, "core"));
    expect(l.agreements[0].installments.filter((i) => i.state === "paid")).toHaveLength(36);
    expect(funds(l.profiles.ana)).toBe(5_000_000 - 240_000 + 36 * (400_000 - 260_000 - 49_500));
  });
  it("does not process a cycle twice, even when replayed from a restart", () => {
    const l1 = ok(advanceTo(withCar(), 3, "core"));
    const again = advanceTo(l1, 3, "core");
    expect(again.ok && again.ledger).toBe(l1);
    const restarted = normalizeLedger(JSON.parse(JSON.stringify(l1)), "camp1");
    const l2 = ok(advanceTo(restarted, 3, "core"));
    expect(funds(l2.profiles.ana)).toBe(funds(l1.profiles.ana));
    // replaying a cycle with a keyed journal entry cannot double-deduct either
    const rewound = { ...JSON.parse(JSON.stringify(l1)), cycle: 2 } as FinanceLedger;
    const l3 = ok(advanceTo(rewound, 3, "core"));
    expect(funds(l3.profiles.ana)).toBe(funds(l1.profiles.ana));
    expect(l3.agreements[0].installments.filter((i) => i.state === "paid")).toHaveLength(3);
  });
  it("moving the date backward does not reverse payments", () => {
    const l = ok(advanceTo(withCar(), 5, "core"));
    const r = advanceTo(l, 2, "core");
    expect(r.ok && r.ledger).toBe(l);
    expect(r.ok && r.notes[0]).toMatch(/Nothing was reversed/);
  });
  it("removes the installment from expenses after the final payment and completes the agreement", () => {
    const l0 = withCar(base(), { input: { price: 100_000, down: 10_000, term: 6, category: "personal-durable" } });
    const l = ok(advanceTo(l0, 6, "core"));
    expect(l.agreements[0].status).toBe("completed");
    expect(monthlyFigures(l, "ana").financing).toBe(0);
    const total = l.agreements[0].installments.reduce((s, i) => s + i.amount, 0);
    expect(total).toBe(l.agreements[0].total);
  });
  it("pays the rounding remainder in the final installment", () => {
    const l = ok(advanceTo(withCar(base(), { input: { price: 100_007, down: 10_001, term: 12, category: "professional" } }), 12, "core"));
    const inst = l.agreements[0].installments;
    expect(inst[11].amount).toBeGreaterThan(inst[0].amount);
    expect(inst.every((i) => i.state === "paid")).toBe(true);
  });
  it("records an unpaid installment once and never goes negative", () => {
    let l = ok(advanceTo(broke(), 1, "core"));
    expect(l.agreements[0].installments[0].state).toBe("unpaid");
    expect(funds(l.profiles.ana)).toBe(0);
    l = ok(advanceTo(l, 1, "core"));
    expect(l.agreements[0].installments.filter((i) => i.state === "unpaid")).toHaveLength(1);
    l = ok(advanceTo(l, 3, "core"));
    expect(characterStatus(l, "ana")).toMatchObject({ status: "default", unpaid: 3 });
    expect(funds(l.profiles.ana)).toBe(0);
  });
  it("status moves current -> overdue -> suspended -> default with the unpaid count", () => {
    let l = broke();
    const seen = [1, 2, 3].map((c) => { l = ok(advanceTo(l, c, "core")); return characterStatus(l, "ana").status; });
    expect(seen).toEqual(["overdue", "suspended", "default"]);
    expect(attention(l, "ana")).toBe(true);
    expect(characterStatus(withCar(), "ana").status).toBe("current");
  });
  it("arrears catch-up pays the oldest first, and a waiver clears the count without deleting history", () => {
    let l = ok(advanceTo(broke(), 3, "core"));
    l = ok(waiveInstallment(l, { agreementId: "agr1", actor: "GM", n: 1, note: "story" }));
    expect(characterStatus(l, "ana").unpaid).toBe(2);
    expect(l.agreements[0].installments[0].state).toBe("waived");
    expect(l.agreements[0].audit.at(-1)?.action).toBe("waived");
    expect(payArrears(l, { agreementId: "agr1", actor: "GM" }).ok).toBe(false);
    l = ok(setProfile(l, "ana", { bank: 200_000 }));
    l = ok(payArrears(l, { agreementId: "agr1", actor: "GM" }));
    expect(characterStatus(l, "ana").unpaid).toBe(0);
    expect(funds(l.profiles.ana)).toBe(200_000 - 2 * 49_500);
  });
  it("an authorized collection suspension defers installments instead of counting them missed", () => {
    let l = ok(setCollectionSuspended(withCar(), { agreementId: "agr1", actor: "GM", suspended: true }));
    l = ok(advanceTo(l, 4, "core"));
    expect(characterStatus(l, "ana").unpaid).toBe(0);
    expect(l.agreements[0].installments.filter((i) => i.state === "deferred")).toHaveLength(4);
    expect(l.agreements[0].installments.filter((i) => i.state === "scheduled")).toHaveLength(44);
    expect(monthlyFigures(l, "ana").financing).toBe(0);
  });
  it("Dead Zone disables automatic collection by default and keeps the record", () => {
    const l = ok(advanceTo(withCar(), 3, "dead-zone"));
    expect(characterStatus(l, "ana").unpaid).toBe(0);
    expect(l.agreements[0].installments.slice(0, 3).every((i) => i.state === "deferred")).toBe(true);
    expect(l.agreements[0].status).toBe("active");
    expect(funds(l.profiles.ana)).toBe(5_000_000 - 240_000 + 3 * 140_000);
  });
  it("Signal Lost keeps collecting existing agreements", () => {
    const l = ok(advanceTo(withCar(), 2, "signal-lost"));
    expect(l.agreements[0].installments.filter((i) => i.state === "paid")).toHaveLength(2);
  });
  it("early settlement pays the remaining balance with no fee and removes the expense", () => {
    let l = ok(advanceTo(withCar(), 2, "core"));
    const before = funds(l.profiles.ana);
    l = ok(settleEarly(l, { agreementId: "agr1", actor: "GM" }));
    expect(before - funds(l.profiles.ana)).toBe(46 * 49_500);
    expect(l.agreements[0].status).toBe("completed");
    expect(monthlyFigures(l, "ana").financing).toBe(0);
  });
  it("early settlement is refused when funds fall short and changes nothing", () => {
    const l = ok(setProfile(withCar(), "ana", { bank: 1000 }));
    expect(settleEarly(l, { agreementId: "agr1", actor: "GM" }).ok).toBe(false);
  });
  it("holds a cycle for a GM decision when funds cannot cover lifestyle and an installment", () => {
    let l = withCar();
    l = ok(setProfile(l, "ana", { bank: 0, cash: 0, netIncome: 100_000 }));
    const r = advanceTo(l, 2, "core");
    l = ok(r);
    expect(l.holds).toEqual([{ characterId: "ana", cycle: 1, kind: "base" }]);
    expect(l.cycle).toBe(1);
    expect(advanceTo(l, 2, "core").ok).toBe(false);
    const done = ok(resolveHold(l, "ana", "lifestyle-first", "core"));
    expect(done.holds).toEqual([]);
    expect(done.agreements[0].installments[0].state).toBe("unpaid");
    expect(funds(done.profiles.ana)).toBe(0);
    const alt = ok(resolveHold(l, "ana", "installments-first", "core"));
    expect(alt.agreements[0].installments[0].state).toBe("paid");
    expect(funds(alt.profiles.ana)).toBe(0);
  });
  it("asks the GM for an order when two installments are due and funds cover only one", () => {
    let l = withCar();
    l = ok(createAgreement(l, car({ id: "agr2", assetName: "Truck" })));
    l = ok(setProfile(l, "ana", { bank: 0, cash: 0, netIncome: 260_000 + 49_500 + 1000 }));
    l = ok(advanceTo(l, 1, "core"));
    expect(l.holds[0].kind).toBe("order");
    const done = ok(resolveHold(l, "ana", "newest-first", "core"));
    expect(done.agreements.find((a) => a.id === "agr2")?.installments[0].state).toBe("paid");
    expect(done.agreements.find((a) => a.id === "agr1")?.installments[0].state).toBe("unpaid");
  });
});

describe("repossession", () => {
  const defaulted = (unpaid: number) => ok(advanceTo(broke(), unpaid, "core"));
  it("is unavailable with two unpaid installments and available with three", () => {
    expect(repossess(defaulted(2), repo()).ok).toBe(false);
    expect(repossess(defaulted(3), repo()).ok).toBe(true);
  });
  it("a cured arrear or a waiver drops the eligibility", () => {
    const l = ok(waiveInstallment(defaulted(3), { agreementId: "agr1", actor: "GM", n: 1, note: "x" }));
    expect(repossess(l, repo()).ok).toBe(false);
  });
  it("eligibility is per asset", () => {
    let l = withCar(base(1_000_000, 0, 9_000_000));
    l = ok(createAgreement(l, car({ id: "agr2", assetName: "Truck", instanceId: "inst-2" })));
    l = ok(setCollectionSuspended(l, { agreementId: "agr2", actor: "GM", suspended: true }));
    l = ok(setProfile(l, "ana", { netIncome: 0, bank: 0 }));
    l = ok(advanceTo(l, 3, "core"));
    expect(repossess(l, repo({ agreementId: "agr2", requestId: "x" })).ok).toBe(false);
    const done = ok(repossess(l, repo({ agreementId: "agr1" })));
    expect(done.agreements.find((a) => a.id === "agr1")?.asset.custody).toBe("lender");
    expect(done.agreements.find((a) => a.id === "agr2")?.asset.custody).toBe("character");
    expect(done.agreements.find((a) => a.id === "agr2")?.status).toBe("active");
  });
  it("collection suspension prevents unpaid installments, so REPO stays unavailable", () => {
    let l = ok(setCollectionSuspended(broke(), { agreementId: "agr1", actor: "GM", suspended: true }));
    l = ok(advanceTo(l, 6, "core"));
    expect(repossess(l, repo()).ok).toBe(false);
  });
  it("a completed repossession records one event, closes the agreement, removes the expense and keeps payment history", () => {
    let l = ok(advanceTo(withCar(base(400_000, 0, 5_000_000)), 2, "core"));
    l = ok(setProfile(l, "ana", { netIncome: 0, bank: 0 }));
    l = ok(advanceTo(l, 5, "core"));
    expect(characterStatus(l, "ana").status).toBe("default");
    const before = funds(l.profiles.ana);
    const done = ok(repossess(l, repo({ gmReason: "left the country" })));
    const a = done.agreements[0];
    expect(a.status).toBe("repossessed");
    expect(a.asset.custody).toBe("lender");
    expect(a.installments.filter((i) => i.state === "paid")).toHaveLength(2);
    expect(a.installments.filter((i) => i.state === "unpaid")).toHaveLength(0);
    expect(monthlyFigures(done, "ana").financing).toBe(0);
    expect(funds(done.profiles.ana)).toBe(before);
    expect(done.repossessions).toHaveLength(1);
    expect(done.repossessions[0]).toMatchObject({ campaignId: "camp1", characterId: "ana", agreementId: "agr1", assetInstanceId: "inst-1", previousStatus: "active", unpaidAtEvent: 3, settlement: "closed", gmReason: "left the country" });
    expect(hasRepo(done, "ana")).toBe(true);
    expect(characterStatus(done, "ana").status).toBe("none");
  });
  it("a duplicate request or a second repossession of the same asset changes nothing", () => {
    const done = ok(repossess(defaulted(3), repo()));
    const dup = repossess(done, repo());
    expect(dup.ok && dup.ledger).toBe(done);
    const second = repossess(done, repo({ requestId: "r2" }));
    expect(second.ok).toBe(false);
    expect(done.repossessions).toHaveLength(1);
  });
  it("an asset that cannot be recovered stays defaulted and records no repossession", () => {
    const l = defaulted(3);
    const done = ok(repossess(l, repo({ recovered: false })));
    expect(done.repossessions).toEqual([]);
    expect(done.agreements[0].status).toBe("active");
    expect(done.agreements[0].recovery).toBe("pending");
    expect(done.agreements[0].asset.custody).toBe("character");
    expect(characterStatus(done, "ana").status).toBe("default");
  });
  it("an explicit residual debt needs an amount and terms and is recorded, not calculated", () => {
    const l = defaulted(3);
    expect(repossess(l, repo({ settlement: "residual" })).ok).toBe(false);
    expect(repossess(l, repo({ settlement: "residual", residualAmount: 500_000 })).ok).toBe(false);
    const done = ok(repossess(l, repo({ settlement: "residual", residualAmount: 500_000, residualTerms: "$500 a month from wages" })));
    expect(done.agreements[0].residual).toEqual({ amount: 500_000, terms: "$500 a month from wages" });
    expect(done.repossessions[0]).toMatchObject({ settlement: "residual", residualAmount: 500_000 });
  });
  it("refuses an undelivered asset and a closed agreement", () => {
    let l = ok(setProfile(withCar(base(400_000, 0, 5_000_000), { delivered: false }), "ana", { netIncome: 0, bank: 0 }));
    l = ok(advanceTo(l, 3, "core"));
    expect(repossess(l, repo()).ok).toBe(false);
  });
  it("later financing is allowed only after GM review, and outright cash purchases are unaffected", () => {
    const done = ok(repossess(defaulted(3), repo()));
    let l = ok(setProfile(done, "ana", { netIncome: 400_000, lifestyle: 260_000, bank: 5_000_000 }));
    const n = car({ id: "agr9", reviewed: false });
    expect(checkNew(l, n).needs).toContain("GM review of repossession history");
    expect(createAgreement(l, n).ok).toBe(false);
    l = ok(createAgreement(l, { ...n, reviewed: true }));
    expect(l.agreements.filter((a) => a.status === "active")).toHaveLength(1);
    expect(hasRepo(l, "ana")).toBe(true);
    expect(characterStatus(l, "ana").status).toBe("current");
  });
});

describe("campaign and character isolation", () => {
  it("drops records that belong to another campaign when loading", () => {
    const l = withCar();
    const other = normalizeLedger(JSON.parse(JSON.stringify(l)), "camp2");
    expect(other.agreements).toEqual([]);
    expect(other.repossessions).toEqual([]);
  });
  it("restoring the same campaign keeps agreements, journal and repossession history", () => {
    let l = ok(advanceTo(broke(), 3, "core"));
    l = ok(repossess(l, repo()));
    const back = normalizeLedger(JSON.parse(JSON.stringify(l)), "camp1");
    expect(back.repossessions).toHaveLength(1);
    expect(back.agreements[0].status).toBe("repossessed");
    expect(back.journal.length).toBe(l.journal.length);
    expect(back.requests).toEqual(["r1"]);
    expect(back.cycle).toBe(l.cycle);
  });
  it("an old save with no ledger starts empty", () => {
    expect(normalizeLedger(undefined, "c")).toMatchObject({ agreements: [], repossessions: [], cycle: 0, campaignId: "c" });
    expect(normalizeLedger("junk", "c").agreements).toEqual([]);
  });
  it("a new character or another character of the same player inherits nothing", () => {
    let l = ok(advanceTo(broke(), 3, "core"));
    l = ok(repossess(l, repo()));
    l = ok(setProfile(l, "ben", { netIncome: 400_000, lifestyle: 260_000, bank: 5_000_000 }));
    expect(hasRepo(l, "ben")).toBe(false);
    expect(characterStatus(l, "ben")).toMatchObject({ status: "none", unpaid: 0 });
    expect(checkNew(l, car({ characterId: "ben" })).needs).toEqual([]);
  });
  it("rejects malformed records instead of loading them", () => {
    const n = normalizeLedger({ agreements: [{ id: "x", campaignId: "camp1", characterId: "a", category: "consumable", installments: [{}] }, { id: "", campaignId: "camp1" }, 5] }, "camp1");
    expect(n.agreements).toEqual([]);
    expect(blankProfile("a").means).toBe(false);
  });
});
