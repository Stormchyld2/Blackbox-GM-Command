import { describe, expect, it } from "vitest";
import {
  advanceTo, attention, auditFinanceLedger, characterStatus, checkNew, createAgreement, deliverAsset, emptyLedger, funds, hasRepo, monthlyFigures, normalizeLedger, payArrears, repossess, resolveHold, setCollectionSuspended,
  setProfile, settleEarly, deposit, withdraw, transfer, purchase, historyOf, adjustBalance, accessibleFunds, waiveInstallment, blankProfile, type FinanceLedger, type NewAgreement, type Result, type RepoRequest,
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

describe("financing agreement replay integrity",()=>{
  it("accepts an identical agreement replay but rejects a reused ID with altered terms",()=>{
    const start=base(),created=ok(createAgreement(start,car()));
    expect(createAgreement(created,car())).toMatchObject({ok:true,ledger:created});
    expect(createAgreement(created,car({input:{price:2_500_000,down:240_000,term:48,category:"vehicle"}}))).toMatchObject({ok:false,error:"Agreement ID conflicts with a different financing request."});
    expect(createAgreement(created,car({payWith:"cash"}))).toMatchObject({ok:false,error:"Agreement ID conflicts with a different financing request."});
  });
  it("preserves agreement creation identity through save normalization",()=>{
    const created=ok(createAgreement(base(),car()));
    const restored=normalizeLedger(JSON.parse(JSON.stringify(created)),"camp1");
    expect(createAgreement(restored,car())).toMatchObject({ok:true,ledger:restored});
    expect(createAgreement(restored,car({upfrontCharges:5_000}))).toMatchObject({ok:false,error:"Agreement ID conflicts with a different financing request."});
  });
});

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
    const on = ok(createAgreement({ ...base(), services: { newFinancing: true, collection: null, banking: null } }, car({ era: "signal-lost" })));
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
    // nothing is missed and no lump sum builds up: the whole schedule just shifts later, one cycle per deferred month
    expect(l.agreements[0].installments.filter((i) => i.state === "scheduled")).toHaveLength(48);
    expect(l.agreements[0].installments[0].dueCycle).toBe(5);
    expect(l.agreements[0].installments[47].dueCycle).toBe(52);
    expect(monthlyFigures(l, "ana").financing).toBe(0);
  });
  it("Dead Zone disables automatic collection by default and keeps the record", () => {
    const l = ok(advanceTo(withCar(), 3, "dead-zone"));
    expect(characterStatus(l, "ana").unpaid).toBe(0);
    expect(l.agreements[0].installments.every((i) => i.state === "scheduled")).toBe(true);
    expect(l.agreements[0].installments[0].dueCycle).toBe(4);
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

describe("financing cash-flow reconciliation",()=>{
  it("reconciles balances after scheduled installments, unpaid arrears and catch-up payments",()=>{
    let l=ok(advanceTo(withCar(),1,"core"));
    expect(auditFinanceLedger(l)).toEqual([]);
    l=ok(advanceTo(broke(),3,"core"));
    expect(l.agreements[0].installments.filter(i=>i.state==="unpaid")).toHaveLength(3);
    expect(auditFinanceLedger(l)).toEqual([]);
    const caught=ok(payArrears(l,{agreementId:"agr1",actor:"GM"}));
    expect(auditFinanceLedger(caught)).toEqual([]);
  });
  it("reconciles early settlement without changing contractual totals",()=>{
    let l=ok(advanceTo(withCar(),2,"core"));
    l=ok(settleEarly(l,{agreementId:"agr1",actor:"GM"}));
    expect(l.agreements[0].status).toBe("completed");
    expect(auditFinanceLedger(l)).toEqual([]);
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
  it("cannot transfer to a character who exists only in another campaign",()=>{
    const source=base(400_000,260_000,100_000,"ana","camp1");
    const foreign=base(400_000,260_000,50_000,"ben","camp2");
    expect(transfer(source,{requestId:"cross-campaign",characterId:"ana",amount:10_000,actor:"GM",era:"core",toCharacterId:"ben",consent:true})).toMatchObject({ok:false,error:"The recipient is not a character of this campaign."});
    const independent=transfer(foreign,{requestId:"cross-campaign",characterId:"ben",amount:10_000,actor:"GM",era:"core",toCharacterId:"ana",consent:true});
    expect(independent.ok).toBe(false);
    expect(source.profiles.ana.bank).toBe(100_000);
    expect(foreign.profiles.ben.bank).toBe(50_000);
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

describe("financial journal integrity audit",()=>{
  const two=()=>ok(setProfile(ok(setProfile(emptyLedger("camp1"),"ana",{cash:50_000,bank:200_000})),"ben",{bank:10_000}));
  it("accepts balanced internal transfers and persisted banking entries",()=>{
    const start=two();
    const moved=ok(transfer(start,{requestId:"audit-transfer",characterId:"ana",amount:25_000,actor:"GM",era:"core",toCharacterId:"ben",consent:true}));
    expect(auditFinanceLedger(moved)).toEqual([]);
    const deposited=ok(deposit(two(),{requestId:"audit-deposit",characterId:"ana",amount:10_000,actor:"GM",era:"core",accessConfirmed:true}));
    expect(auditFinanceLedger(normalizeLedger(JSON.parse(JSON.stringify(deposited)),"camp1"))).toEqual([]);
  });
  it("detects duplicate journal keys, broken transfer pairs and malformed balances",()=>{
    const moved=ok(transfer(two(),{requestId:"audit-transfer",characterId:"ana",amount:25_000,actor:"GM",era:"core",toCharacterId:"ben",consent:true}));
    const broken=structuredClone(moved);
    broken.journal.push({...broken.journal[0]});
    broken.journal=broken.journal.filter(j=>j.kind!=="transfer-in");
    broken.profiles.ana.bank=-1;
    const issues=auditFinanceLedger(broken);
    expect(issues).toContain("duplicate_journal_key:"+moved.journal[0].key);
    expect(issues).toContain("transfer_pair_incomplete:bank:audit-transfer");
    expect(issues).toContain("invalid_profile:ana");
  });
  it("detects mismatched fingerprints across paired transfer postings after persistence",()=>{
    const l=ok(transfer(two(),{requestId:"audit-transfer",characterId:"ana",amount:10_000,actor:"GM",era:"core",toCharacterId:"ben",consent:true}));
    const corrupted=structuredClone(l);
    corrupted.journal.find(j=>j.kind==="transfer-in")!.requestFingerprint="changed";
    expect(auditFinanceLedger(corrupted)).toContain("bank_request_fingerprint_conflict:audit-transfer");
  });
});

describe("basic banking", () => {
  const two = () => ok(setProfile(ok(setProfile(emptyLedger("camp1"), "ana", { cash: 50_000, bank: 200_000, netIncome: 400_000, lifestyle: 260_000 })), "ben", { cash: 0, bank: 10_000 }));
  const rq = (o: object = {}) => ({ requestId: "t1", characterId: "ana", amount: 30_000, actor: "GM", era: "core" as const, accessConfirmed: true, ...o });
  const total = (l: FinanceLedger) => Object.values(l.profiles).reduce((s, p) => s + p.cash + p.bank, 0);
  it("rejects reuse of a financial request ID with changed transaction details",()=>{
    const start=two();
    const deposited=ok(deposit(start,rq()));
    expect(deposit(deposited,rq())).toMatchObject({ok:true,ledger:deposited});
    expect(deposit(deposited,rq({amount:29_999}))).toMatchObject({ok:false,error:"Request ID conflicts with a different transaction."});
    const moved=ok(transfer(start,{...rq(),toCharacterId:"ben",consent:true}));
    expect(transfer(moved,{...rq(),toCharacterId:"ana",consent:true})).toMatchObject({ok:false,error:"Request ID conflicts with a different transaction."});
    const bought=ok(purchase(start,{...rq(),method:"debit"}));
    expect(purchase(bought,{...rq(),method:"cash"})).toMatchObject({ok:false,error:"Request ID conflicts with a different transaction."});
    const adjusted=ok(adjustBalance(start,{requestId:"adjust-1",characterId:"ana",account:"cash",delta:100,note:"correction",actor:"GM"}));
    expect(adjustBalance(adjusted,{requestId:"adjust-1",characterId:"ana",account:"cash",delta:200,note:"correction",actor:"GM"})).toMatchObject({ok:false,error:"Request ID conflicts with a different transaction."});
  });
  it("preserves transaction fingerprints through save normalization",()=>{
    const start=two(),applied=ok(deposit(start,rq()));
    const loaded=normalizeLedger(JSON.parse(JSON.stringify(applied)),"camp1");
    expect(deposit(loaded,rq())).toMatchObject({ok:true,ledger:loaded});
    expect(deposit(loaded,rq({characterId:"ben"}))).toMatchObject({ok:false,error:"Request ID conflicts with a different transaction."});
  });
  it("a deposit moves cash to the bank and creates no money (the $500/$2,000 example)", () => {
    const l = ok(deposit(two(), rq()));
    expect(l.profiles.ana).toMatchObject({ cash: 20_000, bank: 230_000 });
    expect(total(l)).toBe(total(two()));
  });
  it("a withdrawal moves bank funds to cash and creates no money", () => {
    const l = ok(withdraw(two(), rq({ amount: 40_000 })));
    expect(l.profiles.ana).toMatchObject({ cash: 90_000, bank: 160_000 });
    expect(total(l)).toBe(total(two()));
  });
  it("rejects insufficient funds, zero, negative, fractional amounts and unknown characters without changing anything", () => {
    expect(deposit(two(), rq({ amount: 50_001 })).ok).toBe(false);
    expect(withdraw(two(), rq({ amount: 200_001 })).ok).toBe(false);
    for (const amount of [0, -5, 1.5, NaN, 1e13]) expect(deposit(two(), rq({ amount })).ok).toBe(false);
    expect(deposit(two(), rq({ characterId: "nobody" })).ok).toBe(false);
  });
  it("a deposit or withdrawal needs confirmed access to a bank, ATM or service", () => {
    expect(deposit(two(), rq({ accessConfirmed: false })).ok).toBe(false);
    expect(withdraw(two(), rq({ accessConfirmed: undefined })).ok).toBe(false);
  });
  it("a transfer moves bank money between two characters of the campaign and conserves the total", () => {
    const l = ok(transfer(two(), { ...rq({ amount: 50_000 }), toCharacterId: "ben", consent: true }));
    expect(l.profiles.ana.bank).toBe(150_000);
    expect(l.profiles.ben.bank).toBe(60_000);
    expect(total(l)).toBe(total(two()));
    expect(historyOf(l, "ben")[0]).toMatchObject({ kind: "transfer-in", counterpartyId: "ana", amount: 50_000 });
    expect(historyOf(l, "ana")[0]).toMatchObject({ kind: "transfer-out", counterpartyId: "ben" });
  });
  it("rejects transfers without consent, to self, to a stranger or beyond the bank balance", () => {
    expect(transfer(two(), { ...rq(), toCharacterId: "ben", consent: false }).ok).toBe(false);
    const self = transfer(two(), { ...rq(), toCharacterId: "ana", consent: true });
    expect(self.ok).toBe(false);
    expect(transfer(two(), { ...rq(), toCharacterId: "someone-in-another-campaign", consent: true }).ok).toBe(false);
    expect(transfer(two(), { ...rq({ amount: 200_001 }), toCharacterId: "ben", consent: true }).ok).toBe(false);
    // cash is never used to cover a transfer
    expect(transfer(ok(setProfile(two(), "ana", { bank: 10_000 })), { ...rq({ amount: 30_000 }), toCharacterId: "ben", consent: true }).ok).toBe(false);
  });
  it("a replayed request cannot move money twice", () => {
    const l = ok(deposit(two(), rq()));
    const again = deposit(l, rq());
    expect(again.ok && again.ledger).toBe(l);
    const t = ok(transfer(two(), { ...rq({ requestId: "x" }), toCharacterId: "ben", consent: true }));
    const t2 = transfer(t, { ...rq({ requestId: "x" }), toCharacterId: "ben", consent: true });
    expect(t2.ok && t2.ledger).toBe(t);
    const restored = normalizeLedger(JSON.parse(JSON.stringify(t)), "camp1");
    const t3 = transfer(restored, { ...rq({ requestId: "x" }), toCharacterId: "ben", consent: true });
    expect(t3.ok && t3.ledger.profiles.ben.bank).toBe(t.profiles.ben.bank);
  });
  it("sequential spending can never overspend", () => {
    let l = two();
    let ok1 = 0;
    for (let i = 0; i < 5; i++) { const r = withdraw(l, rq({ requestId: "w" + i, amount: 60_000 })); if (r.ok) { l = r.ledger; ok1++; } }
    expect(ok1).toBe(3);
    expect(l.profiles.ana.bank).toBe(20_000);
  });
  it("banking is unavailable in Dead Zone by default, available in Signal Lost, and balances persist", () => {
    expect(deposit(two(), rq({ era: "dead-zone" })).ok).toBe(false);
    expect(transfer(two(), { ...rq({ era: "dead-zone" }), toCharacterId: "ben", consent: true }).ok).toBe(false);
    expect(deposit(two(), rq({ era: "signal-lost" })).ok).toBe(true);
    const off = { ...two(), services: { newFinancing: null, collection: null, banking: false } };
    expect(deposit(off, rq()).ok).toBe(false);
    expect(off.profiles.ana.bank).toBe(200_000);
    expect(deposit({ ...two(), services: { newFinancing: null, collection: null, banking: true } }, rq({ era: "dead-zone" })).ok).toBe(true);
  });
  it("debit uses the bank, cash uses cash, and neither falls back to the other", () => {
    const l = two();
    expect(purchase(l, { ...rq({ amount: 60_000 }), method: "cash" }).ok).toBe(false);
    expect(purchase(l, { ...rq({ amount: 250_000 }), method: "debit" }).ok).toBe(false);
    const d = ok(purchase(l, { ...rq({ amount: 100_000 }), method: "debit" }));
    expect(d.profiles.ana).toMatchObject({ cash: 50_000, bank: 100_000 });
    const c = ok(purchase(l, { ...rq({ requestId: "c", amount: 20_000 }), method: "cash" }));
    expect(c.profiles.ana).toMatchObject({ cash: 30_000, bank: 200_000 });
    expect(purchase(l, { ...rq({ era: "dead-zone", amount: 100 }), method: "debit" }).ok).toBe(false);
    expect(purchase(l, { ...rq({ era: "dead-zone", amount: 100 }), method: "cash" }).ok).toBe(true);
  });
  it("transfers and deposits do not change recurring income or financing eligibility", () => {
    const l = ok(transfer(two(), { ...rq({ amount: 50_000 }), toCharacterId: "ben", consent: true }));
    expect(l.profiles.ben.netIncome).toBe(0);
    expect(createAgreement(l, car({ characterId: "ben", id: "b1" })).ok).toBe(false);
  });
  it("direct deposit posts once and the remainder is never credited again (the $2,000 to $2,905 example)", () => {
    let l = ok(setProfile(emptyLedger("camp1"), "ana", { bank: 200_000, netIncome: 400_000, lifestyle: 260_000 }));
    l = ok(createAgreement({ ...l, profiles: { ana: { ...l.profiles.ana, bank: 440_000 } } }, car({ input: { price: 2_400_000, down: 240_000, term: 48, category: "vehicle" } })));
    expect(l.profiles.ana.bank).toBe(200_000);
    l = ok(advanceTo(l, 1, "core"));
    expect(l.profiles.ana.bank).toBe(290_500);
    expect(l.journal.filter((j) => j.kind === "income")).toHaveLength(1);
    expect(advanceTo(l, 1, "core").ok && (advanceTo(l, 1, "core") as { ledger: FinanceLedger }).ledger.profiles.ana.bank).toBe(290_500);
  });
  it("autopay never takes physical cash", () => {
    let l = withCar(base(400_000, 0, 5_000_000));
    l = ok(setProfile(l, "ana", { bank: 0, cash: 1_000_000, netIncome: 0, lifestyle: 0 }));
    l = ok(advanceTo(l, 1, "core"));
    expect(l.agreements[0].installments[0].state).toBe("unpaid");
    expect(l.profiles.ana.cash).toBe(1_000_000);
    expect(l.profiles.ana.bank).toBe(0);
  });
  it("a negative remainder never overdrafts", () => {
    let l = withCar();
    l = ok(setProfile(l, "ana", { bank: 10_000, netIncome: 100_000, lifestyle: 260_000 }));
    l = ok(advanceTo(l, 1, "core"));
    expect(l.profiles.ana.bank).toBeGreaterThanOrEqual(0);
    expect(l.profiles.ana.bank + l.profiles.ana.cash).toBeGreaterThanOrEqual(0);
  });
  it("a down payment by cash takes only cash, and a debit down payment only bank", () => {
    const l = ok(setProfile(base(), "ana", { cash: 300_000, bank: 5_000_000 }));
    const byCash = ok(createAgreement(l, car({ payWith: "cash" })));
    expect(byCash.profiles.ana).toMatchObject({ cash: 60_000, bank: 5_000_000 });
    const poorCash = ok(setProfile(l, "ana", { cash: 100_000 }));
    expect(createAgreement(poorCash, car({ payWith: "cash" })).ok).toBe(false);
  });
  it("migrating an old ledger keeps balances and grants no new starting funds", () => {
    const l = deposit(two(), rq());
    const back = normalizeLedger(JSON.parse(JSON.stringify(ok(l))), "camp1");
    expect(total(back)).toBe(total(two()));
  });
  it("another campaign's ledger shares no balances or history", () => {
    const l = ok(deposit(two(), rq()));
    const other = normalizeLedger({ ...JSON.parse(JSON.stringify(l)), journal: l.journal.map((j) => ({ ...j })) }, "camp2");
    expect(other.agreements).toEqual([]);
    expect(historyOf(emptyLedger("camp2"), "ana")).toEqual([]);
  });
  it("a GM adjustment is audited, needs a reason and cannot go negative", () => {
    expect(adjustBalance(two(), { requestId: "a", characterId: "ana", account: "bank", delta: 100, note: " ", actor: "GM" }).ok).toBe(false);
    expect(adjustBalance(two(), { requestId: "a", characterId: "ana", account: "cash", delta: -50_001, note: "x", actor: "GM" }).ok).toBe(false);
    const l = ok(adjustBalance(two(), { requestId: "a", characterId: "ana", account: "cash", delta: -1000, note: "dropped wallet", actor: "GM", date: "day 4" }));
    expect(l.profiles.ana.cash).toBe(49_000);
    expect(historyOf(l, "ana")[0]).toMatchObject({ kind: "adjustment", actor: "GM", date: "day 4" });
  });
  it("owned funds stay recorded but are not accessible while banking is unavailable", () => {
    expect(accessibleFunds(two(), "ana", "core")).toBe(250_000);
    expect(accessibleFunds(two(), "ana", "dead-zone")).toBe(50_000);
    expect(two().profiles.ana.bank).toBe(200_000);
  });
});
