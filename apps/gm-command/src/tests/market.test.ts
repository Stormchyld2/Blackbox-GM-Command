import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/svelte";
import { setProfile, applyRequest, type Result, type FinanceLedger } from "@blackbox/engines";
import MarketView from "../components/MarketView.svelte";
import FinanceView from "../components/FinanceView.svelte";
import { campaign } from "../lib/campaign.svelte";
import { runFinance } from "../lib/finance.svelte";
import { product } from "../lib/market.svelte";
import { settings } from "../lib/settings.svelte";

const must = (r: ReturnType<typeof runFinance>) => { if (!r.ok) throw new Error(r.error); };
const buyer = (cash = 100_000, bank = 5_000_000, netIncome = 900_000, lifestyle = 300_000) => { const id = campaign.add("pcs", { name: "Ana" }); must(runFinance((l) => setProfile(l, id, { cash, bank, netIncome, lifestyle }))); return id; };
function seedStock(id: string) {
  const p=product(id)!;
  expect(campaign.runInventory({kind:"receive",id:"test-stock:"+id,campaignId:campaign.value.id,expectedRevision:campaign.value.inventory.revision,lot:{id:"test-stock:"+id,definitionId:id,ownerId:p.retailer,custodianId:p.retailer,locationId:p.retailer,unit:"each",quantity:p.stock,reserved:0,condition:"usable",unitWeightOz:p.weightOz,carried:false,asset:p.kind!=="equipment"}}).ok).toBe(true);
}
beforeEach(() => { settings.update({ era: "core" }); seedStock("SKU-0001"); seedStock("SKU-0445"); });

describe("marketplace view", () => {
  it("lists the canonical catalogue, searches it and filters by seller", async () => {
    buyer();
    render(MarketView);
    expect(screen.getByTestId("market-count").textContent).toBe("945 products");
    await fireEvent.input(screen.getByTestId("market-search"), { target: { value: "SKU-0001" } });
    expect(screen.getByTestId("market-count").textContent).toBe("1 products");
    expect(screen.getByTestId("product-SKU-0001")).toBeTruthy();
    await fireEvent.input(screen.getByTestId("market-search"), { target: { value: "" } });
    await fireEvent.change(screen.getByTestId("market-seller"), { target: { value: "Cindrix Market" } });
    expect(screen.getByTestId("market-count").textContent).toBe("198 products");
  });
  it("quotes a cart and a debit purchase takes the bank balance, creates a paid order and reserves stock", async () => {
    const a = buyer();
    render(MarketView);
    await fireEvent.input(screen.getByTestId("market-search"), { target: { value: "SKU-0001" } });
    await fireEvent.click(screen.getByTestId("add-SKU-0001"));
    expect(screen.getByTestId("quote-total").textContent).toBe("$55.98");
    await fireEvent.click(screen.getByTestId("cart-confirm"));
    const l = campaign.value.finance;
    expect(l.profiles[a]).toMatchObject({ cash: 100_000, bank: 5_000_000 - 5598 });
    expect(l.commerce.orders[0]).toMatchObject({ state: "paid", seller: "CircuitPoint" });
    expect(l.commerce.stock["CircuitPoint|SKU-0001"]).toBe(product("SKU-0001")!.stock - 1);
    expect(screen.getByTestId("cart-empty")).toBeTruthy();
    expect(campaign.value.inventory.lots.filter(l=>l.definitionId==="SKU-0001").reduce((n,l)=>n+l.reserved,0)).toBe(1);
  });
  it("refuses checkout without campaign stock and leaves payment and orders unchanged", async () => {
    const a=buyer();
    const lot=campaign.value.inventory.lots.find(l=>l.id==="test-stock:SKU-0001")!;
    expect(campaign.runInventory({kind:"consume",id:"test-deplete",campaignId:campaign.value.id,expectedRevision:campaign.value.inventory.revision,lotId:lot.id,quantity:lot.quantity}).ok).toBe(true);
    const before=JSON.stringify(campaign.value.inventory);
    render(MarketView);
    await fireEvent.input(screen.getByTestId("market-search"), { target: { value:"SKU-0001" } });
    await fireEvent.click(screen.getByTestId("add-SKU-0001"));
    await fireEvent.click(screen.getByTestId("cart-confirm"));
    expect(screen.getByTestId("market-notice").textContent).toMatch(/insufficient_campaign_stock/);
    expect(campaign.value.finance.profiles[a].bank).toBe(5_000_000);
    expect(campaign.value.finance.commerce.orders).toHaveLength(0);
    expect(JSON.stringify(campaign.value.inventory)).toBe(before);
  });
  it("a cash purchase never touches the bank, and short cash is refused", async () => {
    const a = buyer(1000, 5_000_000);
    render(MarketView);
    await fireEvent.input(screen.getByTestId("market-search"), { target: { value: "SKU-0001" } });
    await fireEvent.click(screen.getByTestId("add-SKU-0001"));
    await fireEvent.change(screen.getByTestId("cart-method"), { target: { value: "cash" } });
    await fireEvent.click(screen.getByTestId("cart-confirm"));
    expect(screen.getByTestId("market-notice").textContent).toMatch(/not enough cash/);
    expect(campaign.value.finance.profiles[a].bank).toBe(5_000_000);
    expect(campaign.value.finance.commerce.orders).toHaveLength(0);
  });
  it("storefronts are offline outside Core unless the GM opens them", async () => {
    buyer();
    settings.update({ era: "dead-zone" });
    render(MarketView);
    expect(screen.getByTestId("market-state").textContent).toMatch(/offline/);
    await fireEvent.input(screen.getByTestId("market-search"), { target: { value: "SKU-0001" } });
    await fireEvent.click(screen.getByTestId("add-SKU-0001"));
    await fireEvent.click(screen.getByTestId("cart-confirm"));
    expect(screen.getByTestId("market-notice").textContent).toMatch(/offline/);
  });
  it("a financed vehicle needs a GM quote and authorization, then takes only the down payment", async () => {
    const a = buyer(0, 9_000_000, 900_000, 300_000);
    render(MarketView);
    await fireEvent.input(screen.getByTestId("market-search"), { target: { value: "SKU-0445" } });
    await fireEvent.click(screen.getByTestId("add-SKU-0445"));
    await fireEvent.click(screen.getByTestId("fin-on-SKU-0445"));
    await fireEvent.change(screen.getByTestId("fin-term-SKU-0445"), { target: { value: "48" } });
    await fireEvent.click(screen.getByTestId("cart-confirm"));
    expect(screen.getByTestId("market-notice").textContent).toMatch(/quote/);
    await fireEvent.input(screen.getByTestId("gm-quote"), { target: { value: "200" } });
    await fireEvent.click(screen.getByTestId("cart-confirm"));
    expect(screen.getByTestId("market-notice").textContent).toMatch(/GM approval/);
    expect(campaign.value.finance.profiles[a].bank).toBe(9_000_000);
    await fireEvent.click(screen.getByTestId("gm-approve"));
    await fireEvent.click(screen.getByTestId("cart-confirm"));
    expect(screen.getByTestId("market-notice").textContent).toMatch(/Still needed|authorization/);
    await fireEvent.click(screen.getByTestId("gm-fin"));
    await fireEvent.click(screen.getByTestId("cart-confirm"));
    const l = campaign.value.finance;
    expect(l.agreements).toHaveLength(1);
    expect(l.agreements[0].asset.custody).toBe("pending-delivery");
    expect(l.profiles[a].bank).toBe(9_000_000 - 170_000 - 20_000);
    expect(l.commerce.inventory).toEqual([]);
  });
});

describe("orders in the character modal and player requests", () => {
  const order = async () => {
    const a = buyer();
    must(runFinance((l) => { const r = applyRequest(l, product, { id: "co", campaignId: l.campaignId, characterId: a, kind: "checkout", payload: { cart: [{ productId: "SKU-0001", qty: 1 }], method: "debit" } }, { authenticated: a, era: "core" }); return { ok: true, ledger: r.ledger, notes: [] } as Result; }));
    return a;
  };
  it("dispatch and delivery grant the item once; cancel refunds before dispatch", async () => {
    const a = await order();
    render(FinanceView);
    await fireEvent.click(screen.getByTestId(`finance-card-${a}`));
    const m = screen.getByTestId("finance-modal");
    await fireEvent.click(within(m).getByTestId("dispatch-co-1"));
    await fireEvent.click(within(m).getByTestId("deliver-co-1"));
    expect(within(m).getByTestId("order-state-co-1").textContent).toBe("delivered");
    expect(within(m).getByTestId("holdings").textContent).toContain("GMRS");
    expect(campaign.value.finance.commerce.inventory).toHaveLength(1);
    expect(campaign.value.inventory.lots.filter(l=>l.ownerId===a&&l.definitionId==="SKU-0001").reduce((n,l)=>n+l.quantity,0)).toBe(1);
    expect(campaign.value.inventory.lots.reduce((n,l)=>n+l.reserved,0)).toBe(0);
  });
  it("cancelling an undispatched order refunds it", async () => {
    const a = await order();
    render(FinanceView);
    await fireEvent.click(screen.getByTestId(`finance-card-${a}`));
    const m = screen.getByTestId("finance-modal");
    await fireEvent.click(within(m).getByTestId("cancel-co-1"));
    expect(campaign.value.finance.profiles[a].bank).toBe(5_000_000);
    expect(within(m).getByTestId("order-state-co-1").textContent).toBe("cancelled");
    expect(campaign.value.inventory.lots.filter(l=>l.definitionId==="SKU-0001"&&l.ownerId==="CircuitPoint").reduce((n,l)=>n+l.quantity,0)).toBe(product("SKU-0001")!.stock);
    expect(campaign.value.inventory.lots.reduce((n,l)=>n+l.reserved,0)).toBe(0);
  });
  it("a player request that needs the GM waits on the dashboard until approved", async () => {
    const a = buyer(0, 9_000_000, 900_000, 300_000);
    must(runFinance((l) => ({ ok: true, ledger: { ...l, commerce: { ...l.commerce, financeable: { "SKU-0001": "personal-durable" } } }, notes: [] } as Result)));
    must(runFinance((l: FinanceLedger) => { const r = applyRequest(l, product, { id: "req1", campaignId: l.campaignId, characterId: a, kind: "checkout", payload: { cart: [{ productId: "SKU-0001", qty: 1 }], method: "debit", finance: { "SKU-0001": { term: 12, down: 500 } } } }, { authenticated: a, era: "core" }); return { ok: true, ledger: r.ledger, notes: [] } as Result; }));
    render(FinanceView);
    expect(screen.getByTestId("pending-req1")).toBeTruthy();
    expect(campaign.value.finance.commerce.orders).toHaveLength(0);
    await fireEvent.click(screen.getByTestId("pending-approve-req1"));
    expect(campaign.value.finance.commerce.orders).toHaveLength(1);
    expect(campaign.value.finance.commerce.pending).toHaveLength(0);
    expect(campaign.value.finance.agreements).toHaveLength(1);
  });
});
