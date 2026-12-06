import {describe,it,expect} from "vitest";
import {emptyLedger,type Order,type Holding} from "./financeLedger";
import {emptyInventory} from "./inventory";
import {resolveReturnProvenance} from "./returnProvenance";
import {reconcileMarketplaceStock} from "./inventoryMarketplaceStock";
import {reconcileCommerceInventory} from "./inventoryCommerceBridge";
function fixture(){
 const order:Order={id:"order",checkoutId:"checkout",characterId:"player",seller:"seller",shippingClass:"parcel",state:"delivered",lines:[{lineId:"line",productId:"sku",name:"item",qty:2,unitCents:100}],merchandise:200,tax:0,shipping:0,total:200,method:"cash",financed:null,paid:200,refunded:0,createdCycle:0,history:[]};
 const holding:Holding={instanceId:"holding",characterId:"player",productId:"sku",name:"item",qty:2,orderId:"order",lineId:"line",agreementId:"",custody:"character"};
 const base=emptyLedger("campaign");
 const before={...base,commerce:{...base.commerce,orders:[order],inventory:[holding]}};
 const after={...before,commerce:{...before.commerce,orders:[{...order,state:"returned" as const}],inventory:[{...holding,custody:"returned" as const}]}};
 return {before,after,order,holding};
}
describe("P4.1 return provenance",()=>{
 it("resolves original holding independently of aggregate stock",()=>{
  const {before,after}=fixture();
  expect(resolveReturnProvenance(before,after,"order")).toEqual({ok:true,lines:[{campaignId:"campaign",orderId:"order",lineId:"line",characterId:"player",sellerId:"seller",sku:"sku",quantity:2,holdingId:"holding"}]});
  expect(resolveReturnProvenance(before,{...after,commerce:{...after.commerce,stock:{"seller|sku":999}}},"order")).toEqual(resolveReturnProvenance(before,after,"order"));
 });
 it("rejects altered order and holding identity in both bridges without mutation",()=>{
  const {before,after}=fixture(),inventory=emptyInventory("campaign"),snapshot=JSON.stringify(inventory);
  const changed={...after,commerce:{...after.commerce,orders:after.commerce.orders.map(o=>({...o,seller:"other"}))}};
  expect(resolveReturnProvenance(before,changed,"order")).toMatchObject({ok:false,reason:"return_order_changed"});
  expect(reconcileMarketplaceStock(inventory,before,changed)).toMatchObject({ok:false,reason:"return_order_changed"});
  expect(reconcileCommerceInventory(inventory,before,changed)).toMatchObject({ok:false,reason:"return_order_changed"});
  const badHolding={...after,commerce:{...after.commerce,inventory:after.commerce.inventory.map(h=>({...h,lineId:"other"}))}};
  expect(resolveReturnProvenance(before,badHolding,"order")).toMatchObject({ok:false,reason:"return_holding_changed"});
  expect(JSON.stringify(inventory)).toBe(snapshot);
 });
 it("rejects duplicate holdings, excess quantities and missing delivered holdings",()=>{
  const {before,after,holding}=fixture();
  const duplicate={...before,commerce:{...before.commerce,inventory:[holding,holding]}};
  expect(resolveReturnProvenance(duplicate,after,"order")).toMatchObject({ok:false,reason:"return_holding_identity"});
  const excess={...before,commerce:{...before.commerce,inventory:[{...holding,qty:3}]}};
  const excessAfter={...after,commerce:{...after.commerce,inventory:[{...holding,qty:3,custody:"returned" as const}]}};
  expect(resolveReturnProvenance(excess,excessAfter,"order")).toMatchObject({ok:false,reason:"return_holding_quantity"});
  expect(resolveReturnProvenance({...before,commerce:{...before.commerce,inventory:[]}},{...after,commerce:{...after.commerce,inventory:[]}},"order")).toMatchObject({ok:false,reason:"return_missing_holding"});
 });
 it("rejects cross-campaign returns and already-returned orders",()=>{
  const {before,after}=fixture();
  expect(resolveReturnProvenance(before,{...after,campaignId:"other"},"order")).toMatchObject({ok:false,reason:"scope"});
  expect(resolveReturnProvenance(after,after,"order")).toMatchObject({ok:false,reason:"return_state"});
 });
});
