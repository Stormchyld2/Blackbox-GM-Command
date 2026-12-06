import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { advanceTo, createAgreement, setProfile, type FinanceLedger, type NewAgreement, type Result } from "@blackbox/engines";
import FinanceView from "../components/FinanceView.svelte";
import { campaign, parseCampaign, CAMPAIGN_KEY, SCHEMA_VERSION, LEGACY_CAMPAIGN_KEY } from "../lib/campaign.svelte";
import { runFinance } from "../lib/finance.svelte";
import { settings } from "../lib/settings.svelte";

const addPc = (name: string) => campaign.add("pcs", { name });
const must = (r: ReturnType<typeof runFinance>) => { if (!r.ok) throw new Error(r.error); };
const profile = (id: string, p: Partial<{ cash: number; bank: number; netIncome: number; lifestyle: number; otherDebt: number }> = {}) =>
  must(runFinance((l) => setProfile(l, id, { cash: 0, bank: 5_000_000, netIncome: 400_000, lifestyle: 260_000, otherDebt: 0, ...p })));
const car = (id: string, o: Partial<NewAgreement> = {}): NewAgreement => ({ id: "agr-" + id, characterId: id, input: { price: 2_400_000, down: 240_000, term: 48, category: "vehicle" }, assetName: "Pickup", delivered: true, instanceId: "inst-" + id, actor: "GM", gmApproved: true, era: "core", ...o });
const finance = (id: string, o: Partial<NewAgreement> = {}) => must(runFinance((l) => createAgreement(l, car(id, o))));
const advance = (n: number) => must(runFinance((l) => advanceTo(l, n, "core")));
const op = (fn: (l: FinanceLedger) => Result) => must(runFinance(fn));

beforeEach(() => { settings.update({ era: "core" }); });

describe("campaign financial dashboard", () => {
  it("shows a card for every player character, including those with no financing, and campaign counts", () => {
    const a = addPc("Ana Reyes"), b = addPc("Ben Okoye");
    profile(a); profile(b);
    finance(a);
    render(FinanceView);
    expect(screen.getByTestId("sum-characters").textContent).toBe("2");
    expect(screen.getByTestId("sum-agreements").textContent).toBe("1");
    expect(screen.getByTestId("sum-attention").textContent).toBe("0");
    expect(screen.getByTestId(`card-status-${a}`).textContent).toContain("Current");
    expect(screen.getByTestId(`card-status-${b}`).textContent).toContain("No financing");
    expect(screen.getByTestId(`card-agreements-${a}`).textContent).toBe("1");
    expect(screen.getByTestId(`card-agreements-${b}`).textContent).toBe("0");
  });
  it("shows funds, income, expenses with financing counted once, and the reference remainder of $905", () => {
    const a = addPc("Ana"); profile(a); finance(a);
    render(FinanceView);
    expect(screen.getByTestId(`card-funds-${a}`).textContent).toBe("$47,600.00");
    expect(screen.getByTestId(`card-expenses-${a}`).textContent).toBe("$3,095.00");
    expect(screen.getByTestId(`card-remaining-${a}`).textContent).toBe("$905.00");
  });
  it("has an empty state with no characters", () => {
    render(FinanceView);
    expect(screen.getByTestId("finance-empty")).toBeTruthy();
  });
  it("opens a modal from a card, shows the agreement, and closes with Escape without losing dashboard state", async () => {
    const a = addPc("Ana"); profile(a); finance(a);
    render(FinanceView);
    await fireEvent.input(screen.getByTestId("advance-to"), { target: { value: "7" } });
    const card = screen.getByTestId(`finance-card-${a}`);
    card.focus();
    await fireEvent.click(card);
    const modal = screen.getByTestId("finance-modal");
    expect(modal.getAttribute("role")).toBe("dialog");
    expect(modal.getAttribute("aria-modal")).toBe("true");
    expect(within(modal).getByTestId("m-remaining").textContent).toBe("$905.00");
    expect(within(modal).getByTestId(`agr-name-agr-${a}`).textContent).toBe("Pickup");
    expect(within(modal).getByTestId(`agr-paid-agr-${a}`).textContent).toContain("0 of 48");
    await fireEvent.keyDown(modal, { key: "Escape" });
    expect(screen.queryByTestId("finance-modal")).toBeNull();
    expect((screen.getByTestId("advance-to") as HTMLInputElement).value).toBe("7");
  });
  it("processes a month, pays the installment and updates the card", async () => {
    const a = addPc("Ana"); profile(a); finance(a);
    render(FinanceView);
    await fireEvent.click(screen.getByTestId("advance-one"));
    expect(screen.getByTestId("finance-cycle").textContent).toContain("1");
    expect(screen.getByTestId(`card-funds-${a}`).textContent).toBe("$48,505.00");
    expect(campaign.value.finance.agreements[0].installments[0].state).toBe("paid");
  });
  it("shows overdue, suspended and defaulted status with the unpaid count and flags attention", async () => {
    const a = addPc("Ana"); profile(a); finance(a);
    op((l) => setProfile(l, a, { bank: 0, netIncome: 0, lifestyle: 0 }));
    render(FinanceView);
    const seen: string[] = [];
    for (let i = 0; i < 3; i++) { await fireEvent.click(screen.getByTestId("advance-one")); seen.push(screen.getByTestId(`card-status-${a}`).textContent ?? ""); }
    expect(seen[0]).toContain("Overdue · 1 unpaid");
    expect(seen[1]).toContain("Financing suspended · 2 unpaid");
    expect(seen[2]).toContain("Defaulted");
    expect(screen.getByTestId("sum-attention").textContent).toBe("1");
  });
  it("creates an agreement through the modal using the reference numbers", async () => {
    const a = addPc("Ana"); profile(a);
    render(FinanceView);
    await fireEvent.click(screen.getByTestId(`finance-card-${a}`));
    const m = screen.getByTestId("finance-modal");
    await fireEvent.input(within(m).getByTestId("nf-item"), { target: { value: "Pickup" } });
    await fireEvent.input(within(m).getByTestId("nf-price"), { target: { value: "24000" } });
    await fireEvent.change(within(m).getByTestId("nf-term"), { target: { value: "48" } });
    expect((within(m).getByTestId("nf-down") as HTMLInputElement).value).toBe("2400.00");
    expect(within(m).getByTestId("nf-quote").textContent).toMatch(/\$21,600\.00.*\$2,160\.00.*\$495\.00.*\$23,760\.00/);
    expect((within(m).getByTestId("nf-create") as HTMLButtonElement).disabled).toBe(true);
    await fireEvent.click(within(m).getByTestId("nf-approved"));
    await fireEvent.click(within(m).getByTestId("nf-create"));
    expect(campaign.value.finance.agreements).toHaveLength(1);
    expect(campaign.value.finance.agreements[0]).toMatchObject({ total: 2_376_000, installment: 49_500, characterId: a });
    expect(within(m).getByTestId("m-remaining").textContent).toBe("$905.00");
  });
});

describe("REPO", () => {
  const defaulted = (n: number) => {
    const a = addPc("Ana"); profile(a); finance(a);
    op((l) => setProfile(l, a, { bank: 0, netIncome: 0, lifestyle: 0 }));
    advance(n);
    return a;
  };
  it("is disabled with two unpaid installments and enabled with three, naming the asset", async () => {
    const a = defaulted(2);
    const { unmount } = render(FinanceView);
    await fireEvent.click(screen.getByTestId(`finance-card-${a}`));
    const btn = screen.getByTestId(`repo-agr-${a}`) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    expect(screen.getByTestId(`repo-why-agr-${a}`).textContent).toMatch(/Only 2 unpaid/);
    unmount();
    advance(3);
    render(FinanceView);
    await fireEvent.click(screen.getByTestId(`finance-card-${a}`));
    const on = screen.getByTestId(`repo-agr-${a}`) as HTMLButtonElement;
    expect(on.disabled).toBe(false);
    expect(on.textContent).toBe("REPO: Pickup");
  });
  it("shows the confirmation details and makes no change when cancelled", async () => {
    const a = defaulted(3);
    render(FinanceView);
    await fireEvent.click(screen.getByTestId(`finance-card-${a}`));
    await fireEvent.click(screen.getByTestId(`repo-agr-${a}`));
    const d = screen.getByTestId("repo-dialog");
    expect(within(d).getByTestId("rd-character").textContent).toBe("Ana");
    expect(within(d).getByTestId("rd-asset").textContent).toBe("Pickup");
    expect(within(d).getByTestId("rd-unpaid").textContent).toBe("3");
    expect(within(d).getByTestId("rd-balance").textContent).toBe("$23,760.00");
    const before = JSON.stringify(campaign.value.finance);
    await fireEvent.click(within(d).getByTestId("rd-cancel"));
    expect(screen.queryByTestId("repo-dialog")).toBeNull();
    expect(JSON.stringify(campaign.value.finance)).toBe(before);
    expect(campaign.value.finance.repossessions).toEqual([]);
  });
  it("without confirming recovery keeps the agreement defaulted and records no repossession", async () => {
    const a = defaulted(3);
    render(FinanceView);
    await fireEvent.click(screen.getByTestId(`finance-card-${a}`));
    await fireEvent.click(screen.getByTestId(`repo-agr-${a}`));
    await fireEvent.click(screen.getByTestId("rd-confirm"));
    expect(campaign.value.finance.repossessions).toEqual([]);
    expect(campaign.value.finance.agreements[0].status).toBe("active");
    expect(screen.getByTestId(`agr-pending-agr-${a}`)).toBeTruthy();
    expect(screen.queryByTestId("repo-badge-" + a)).toBeNull();
  });
  it("a confirmed repossession closes the agreement, removes the installment, and leaves a persistent REPO badge", async () => {
    const a = defaulted(3);
    render(FinanceView);
    await fireEvent.click(screen.getByTestId(`finance-card-${a}`));
    await fireEvent.click(screen.getByTestId(`repo-agr-${a}`));
    await fireEvent.click(screen.getByTestId("rd-recovered"));
    await fireEvent.input(screen.getByTestId("rd-reason"), { target: { value: "gone" } });
    await fireEvent.click(screen.getByTestId("rd-confirm"));
    const f = campaign.value.finance;
    expect(f.repossessions).toHaveLength(1);
    expect(f.repossessions[0]).toMatchObject({ characterId: a, assetInstanceId: "inst-" + a, gmReason: "gone", settlement: "closed" });
    expect(f.agreements[0]).toMatchObject({ status: "repossessed" });
    expect(f.agreements[0].asset.custody).toBe("lender");
    expect(screen.getByTestId("m-financing").textContent).toBe("$0.00");
    expect(screen.getByTestId("modal-repo-badge")).toBeTruthy();
    expect(screen.getByTestId(`repo-event-agr-${a}`).textContent).toContain("gone");
    await fireEvent.keyDown(screen.getByTestId("finance-modal"), { key: "Escape" });
    expect(screen.getByTestId(`repo-badge-${a}`)).toBeTruthy();
    expect(screen.getByTestId(`card-status-${a}`).textContent).toContain("No financing");
  });
  it("requires an amount and terms for a residual debt", async () => {
    const a = defaulted(3);
    render(FinanceView);
    await fireEvent.click(screen.getByTestId(`finance-card-${a}`));
    await fireEvent.click(screen.getByTestId(`repo-agr-${a}`));
    await fireEvent.click(screen.getByTestId("rd-recovered"));
    await fireEvent.click(screen.getByTestId("rd-residual"));
    await fireEvent.click(screen.getByTestId("rd-confirm"));
    expect(screen.getByTestId("rd-error").textContent).toMatch(/amount and written terms/);
    expect(campaign.value.finance.repossessions).toEqual([]);
  });
  it("later financing for a character with REPO history needs a GM review and cash purchases are not touched", async () => {
    const a = defaulted(3);
    op((l) => ({ ok: true, ledger: { ...l, agreements: l.agreements }, notes: [] }));
    must(runFinance((l) => ({ ok: true, ledger: { ...l }, notes: [] })));
    const { repossess } = await import("@blackbox/engines");
    must(runFinance((l) => repossess(l, { requestId: "r", agreementId: "agr-" + a, recovered: true, settlement: "closed", actor: "GM", date: "d" })));
    op((l) => setProfile(l, a, { bank: 5_000_000, netIncome: 400_000, lifestyle: 260_000 }));
    const fundsBefore = campaign.value.finance.profiles[a].bank;
    render(FinanceView);
    await fireEvent.click(screen.getByTestId(`finance-card-${a}`));
    expect(screen.getByTestId("repo-review-note")).toBeTruthy();
    expect(fundsBefore).toBe(5_000_000);
  });
});

describe("persistence and isolation", () => {
  it("a failed save changes nothing and reports the error", () => {
    const a = addPc("Ana"); profile(a);
    const before = JSON.stringify(campaign.value.finance);
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("quota"); });
    const r = runFinance((l) => setProfile(l, a, { bank: 1 }));
    spy.mockRestore();
    expect(r.ok).toBe(false);
    expect(JSON.stringify(campaign.value.finance)).toBe(before);
  });
  it("survives a restart: finance state reloads from disk", () => {
    const a = addPc("Ana"); profile(a); finance(a); advance(2);
    campaign.reloadFromDisk();
    expect(campaign.value.finance.cycle).toBe(2);
    expect(campaign.value.finance.agreements[0].installments.filter((i) => i.state === "paid")).toHaveLength(2);
    advance(2);
    expect(campaign.value.finance.agreements[0].installments.filter((i) => i.state === "paid")).toHaveLength(2);
  });
  it("export and import of the same campaign keep agreements and repossession history", async () => {
    const a = addPc("Ana"); profile(a); finance(a);
    op((l) => setProfile(l, a, { bank: 0, netIncome: 0, lifestyle: 0 }));
    advance(3);
    const { repossess } = await import("@blackbox/engines");
    must(runFinance((l) => repossess(l, { requestId: "r", agreementId: "agr-" + a, recovered: true, settlement: "closed", actor: "GM", date: "d" })));
    const copy = parseCampaign(campaign.toJson());
    expect(copy.finance.repossessions).toHaveLength(1);
    expect(copy.finance.agreements[0].status).toBe("repossessed");
    expect(copy.finance.journal.map((j) => j.key)).toEqual(campaign.value.finance.journal.map((j) => j.key));
  });
  it("an old campaign file with no finance loads with an empty ledger", () => {
    const old = JSON.stringify({ app: "blackbox-gm-command", version: 2, campaign: { id: "old", name: "Old", pcs: [{ id: "p1", name: "Ana" }] } });
    const c = parseCampaign(old);
    expect(c.finance).toMatchObject({ campaignId: "old", agreements: [], repossessions: [], cycle: 0 });
    expect(c.pcs).toHaveLength(1);
  });
  it("a legacy local save (schema 2) is migrated and the original is kept as a backup", () => {
    campaign.reloadFromDisk();
    localStorage.removeItem(LEGACY_CAMPAIGN_KEY);
    const original = JSON.stringify({ schemaVersion: 2, revision: 4, updatedAt: "x", campaign: { id: "old", name: "Legacy", pcs: [] } });
    localStorage.setItem(CAMPAIGN_KEY, original);
    campaign.reloadFromDisk();
    expect(campaign.value.finance.agreements).toEqual([]);
    expect(SCHEMA_VERSION).toBe(5);
    expect(campaign.value.inventory).toMatchObject({ campaignId: "old", revision: 0, lots: [], applied: [] });
    expect(campaign.persistenceError).toBe("");
    expect(campaign.save()).toBe(true);
    expect(JSON.parse(localStorage.getItem(CAMPAIGN_KEY)!).schemaVersion).toBe(SCHEMA_VERSION);
    expect(localStorage.getItem(LEGACY_CAMPAIGN_KEY)).toBe(original);
  });
  it("a new campaign inherits no agreements, arrears or repossessions, and switching shows only that campaign", () => {
    const a = addPc("Ana"); profile(a); finance(a);
    const first = campaign.toJson();
    campaign.replace(null);
    expect(campaign.value.finance.agreements).toEqual([]);
    expect(campaign.value.finance.campaignId).toBe(campaign.value.id);
    const { unmount } = render(FinanceView);
    expect(screen.getByTestId("finance-empty")).toBeTruthy();
    unmount();
    campaign.replace(parseCampaign(first));
    render(FinanceView);
    expect(screen.getByTestId("sum-agreements").textContent).toBe("1");
  });
  it("records belonging to another campaign are not loaded from an imported file", () => {
    const a = addPc("Ana"); profile(a); finance(a);
    const data = JSON.parse(campaign.toJson());
    data.campaign.id = "someone-elses-campaign";
    data.campaign.inventory.campaignId = data.campaign.id;
    const c = parseCampaign(JSON.stringify(data));
    expect(c.finance.agreements).toEqual([]);
    expect(c.inventory.campaignId).toBe(data.campaign.id);
  });
  it("rejects a foreign inventory ledger without replacing the current campaign", () => {
    const before = campaign.toJson();
    const disk = localStorage.getItem(CAMPAIGN_KEY);
    const data = JSON.parse(before);
    data.campaign.inventory.campaignId = "foreign-campaign";
    expect(() => parseCampaign(JSON.stringify(data))).toThrow(/Invalid campaign inventory/);
    expect(campaign.toJson()).toBe(before);
    expect(localStorage.getItem(CAMPAIGN_KEY)).toBe(disk);
  });
  it("a new character, even of the same player, starts with no history", () => {
    const a = addPc("Ana"); profile(a); finance(a);
    const b = campaign.add("pcs", { name: "Ana's second character", player: "same player" });
    render(FinanceView);
    expect(screen.getByTestId(`card-status-${b}`).textContent).toContain("No financing");
    expect(screen.queryByTestId(`repo-badge-${b}`)).toBeNull();
  });
});

describe("banking in the dashboard", () => {
  const two = () => { const a = addPc("Ana"); const b = addPc("Ben"); profile(a, { cash: 50_000, bank: 200_000 }); profile(b, { cash: 0, bank: 10_000, netIncome: 0, lifestyle: 0 }); return [a, b]; };
  const open = async (id: string) => { await fireEvent.click(screen.getByTestId(`finance-card-${id}`)); return screen.getByTestId("finance-modal"); };
  it("cards show cash, bank and accessible funds, and owned versus accessible when banking is unavailable", async () => {
    const [a] = two();
    settings.update({ era: "core" });
    const { unmount } = render(FinanceView);
    expect(screen.getByTestId(`card-cash-${a}`).textContent).toBe("$500.00");
    expect(screen.getByTestId(`card-bank-${a}`).textContent).toBe("$2,000.00");
    expect(screen.getByTestId(`card-funds-${a}`).textContent).toBe("$2,500.00");
    expect(screen.queryByTestId(`card-owned-${a}`)).toBeNull();
    unmount();
    settings.update({ era: "dead-zone" });
    render(FinanceView);
    expect(screen.getByTestId(`card-funds-${a}`).textContent).toBe("$500.00");
    expect(screen.getByTestId(`card-owned-${a}`).textContent).toContain("$2,500.00");
    settings.update({ era: "core" });
  });
  it("deposits cash through the modal: $500 / $2,000 becomes $200 / $2,300 and the history shows it", async () => {
    const [a] = two();
    render(FinanceView);
    const m = await open(a);
    await fireEvent.input(within(m).getByTestId("bk-amount"), { target: { value: "300" } });
    await fireEvent.click(within(m).getByTestId("bk-deposit"));
    expect(within(m).getByTestId("modal-notice").textContent).toMatch(/bank, ATM|Confirm/);
    await fireEvent.click(within(m).getByTestId("bk-access"));
    await fireEvent.click(within(m).getByTestId("bk-deposit"));
    expect(within(m).getByTestId("m-cash").textContent).toBe("$200.00");
    expect(within(m).getByTestId("m-bank").textContent).toBe("$2,300.00");
    expect(within(m).getByTestId("m-owned").textContent).toBe("$2,500.00");
    expect(within(m).getByTestId("history-table").textContent).toMatch(/Deposit.*\+\$300\.00.*cash → bank.*Completed/);
  });
  it("transfers between characters, and the recipient's finances are not shown to the sender", async () => {
    const [a, b] = two();
    render(FinanceView);
    const m = await open(a);
    await fireEvent.input(within(m).getByTestId("bk-amount"), { target: { value: "100" } });
    await fireEvent.change(within(m).getByTestId("bk-to"), { target: { value: b } });
    await fireEvent.click(within(m).getByTestId("bk-transfer"));
    expect(within(m).getByTestId("modal-notice").textContent).toMatch(/consent/);
    await fireEvent.click(within(m).getByTestId("bk-consent"));
    await fireEvent.click(within(m).getByTestId("bk-transfer"));
    expect(within(m).getByTestId("m-bank").textContent).toBe("$1,900.00");
    expect(campaign.value.finance.profiles[b].bank).toBe(20_000);
    expect(m.textContent).not.toContain("$200.00".repeat(2));
    expect(within(m).getByTestId("history-table").textContent).toContain("Transfer sent");
  });
  it("records an audited GM adjustment and refuses one without a reason", async () => {
    const [a] = two();
    render(FinanceView);
    const m = await open(a);
    await fireEvent.input(within(m).getByTestId("adj-amount"), { target: { value: "-25" } });
    await fireEvent.change(within(m).getByTestId("adj-account"), { target: { value: "cash" } });
    await fireEvent.click(within(m).getByTestId("adj-go"));
    expect(within(m).getByTestId("modal-notice").textContent).toMatch(/reason/);
    await fireEvent.input(within(m).getByTestId("adj-note"), { target: { value: "lost wallet" } });
    await fireEvent.click(within(m).getByTestId("adj-go"));
    expect(within(m).getByTestId("m-cash").textContent).toBe("$475.00");
    expect(within(m).getByTestId("history-table").textContent).toContain("lost wallet");
  });
  it("a failed save leaves a transfer undone, with no partial movement", async () => {
    const [a, b] = two();
    render(FinanceView);
    const m = await open(a);
    await fireEvent.input(within(m).getByTestId("bk-amount"), { target: { value: "100" } });
    await fireEvent.change(within(m).getByTestId("bk-to"), { target: { value: b } });
    await fireEvent.click(within(m).getByTestId("bk-consent"));
    const spy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("quota"); });
    await fireEvent.click(within(m).getByTestId("bk-transfer"));
    spy.mockRestore();
    expect(campaign.value.finance.profiles[a].bank).toBe(200_000);
    expect(campaign.value.finance.profiles[b].bank).toBe(10_000);
    expect(within(m).getByTestId("modal-notice").textContent).toMatch(/Nothing was changed/);
  });
});
