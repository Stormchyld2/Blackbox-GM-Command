import {buildCoreDirectory,type CoreCatalogue} from "./inventoryDirectory";
import {coreInventory,marketProduct} from "@blackbox/rules";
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

import {reconcileReturnQuantities} from "./returnQuantities";
describe("P4.2 exact return quantities",()=>{
 it("requires explicit disposition for partial restocking",()=>{
  const {before,after}=fixture();
  const partial={...after,commerce:{...after.commerce,stock:{"seller|sku":1}}};
  expect(reconcileReturnQuantities(before,partial)).toMatchObject({ok:false,reason:"return_stock_delta_ambiguous"});
  const result=reconcileReturnQuantities(before,partial,[{orderId:"order",lineId:"line",restockQuantity:1}]);
  expect(result).toEqual({ok:true,restock:new Map([[JSON.stringify(["order","line"]),1]])});
  expect(reconcileReturnQuantities(before,partial,[{orderId:"order",lineId:"line",restockQuantity:2}])).toMatchObject({ok:false,reason:"return_disposition_stock_mismatch"});
 });
 it("rejects excess, duplicate and unknown dispositions",()=>{
  const {before,after}=fixture(),d={orderId:"order",lineId:"line",restockQuantity:0};
  expect(reconcileReturnQuantities(before,after,[{...d,restockQuantity:3}]).ok).toBe(false);
  expect(reconcileReturnQuantities(before,after,[d,d]).ok).toBe(false);
  expect(reconcileReturnQuantities(before,after,[d,{...d,lineId:"unknown"}]).ok).toBe(false);
 });
 it("rejects excessive aggregate stock and accepts zero restock",()=>{
  const {before,after}=fixture();
  expect(reconcileReturnQuantities(before,after)).toEqual({ok:true,restock:new Map([[JSON.stringify(["order","line"]),0]])});
  expect(reconcileReturnQuantities(before,{...after,commerce:{...after.commerce,stock:{"seller|sku":3}}}).ok).toBe(false);
 });
});

import {reconcileAuthorizedMarketplaceTransaction} from "./inventoryMarketplaceStock";
function catalogueFixture(){
 const directory=buildCoreDirectory(coreInventory as unknown as CoreCatalogue,"core");
 const offer=directory.retailers().flatMap(r=>directory.offers(r.id)).find(o=>marketProduct(o.sku));
 if(!offer)throw Error("No compatible catalogue fixture");
 const {before,after,order,holding}=fixture();
 const realOrder={...order,seller:offer.sellerId,lines:order.lines.map(l=>({...l,productId:offer.sku}))};
 const realHolding={...holding,productId:offer.sku};
 return {before:{...before,commerce:{...before.commerce,orders:[realOrder],inventory:[realHolding]}},after:{...after,commerce:{...after.commerce,orders:[{...realOrder,state:"returned" as const}],inventory:[{...realHolding,custody:"returned" as const}]}}};
}
describe("P4.3 custody and replay",()=>{
 it("rejects repossessed or unchanged custody",()=>{
  const {before,after,holding}=fixture();
  expect(resolveReturnProvenance({...before,commerce:{...before.commerce,inventory:[{...holding,custody:"lender"}]}},after,"order")).toMatchObject({ok:false,reason:"return_custody_transition"});
  expect(resolveReturnProvenance(before,{...after,commerce:{...after.commerce,inventory:[holding]}},"order")).toMatchObject({ok:false,reason:"return_custody_transition"});
 });
 it("rejects missing physical provenance instead of migrating a return",()=>{
  const {before,after}=catalogueFixture(),inventory=emptyInventory("campaign");
  expect(reconcileCommerceInventory(inventory,before,after)).toMatchObject({ok:false,reason:"return_missing_physical_provenance"});
 });
 it("rejects replay after serialization in each bridge",()=>{
  const {before,after,order}=fixture();
  for(const bridge of ["inventoryMarketplaceStock","inventoryCommerceBridge"]){
   const inventory=JSON.parse(JSON.stringify({...emptyInventory("campaign"),revision:1,applied:[{id:"return-completed:"+bridge+":order",fingerprint:JSON.stringify(order.lines)}]}));
   const result=bridge==="inventoryMarketplaceStock"?reconcileMarketplaceStock(inventory,before,after):reconcileCommerceInventory(inventory,before,after);
   expect(result).toMatchObject({ok:false,reason:"return_already_processed"});
  }
 });
 it("combined boundary rejects missing custody without modifying input",()=>{
  const {before,after}=catalogueFixture();
  const inventory={...emptyInventory("campaign"),revision:1,applied:[{id:"campaign-stock:initialized",fingerprint:JSON.stringify({era:"core"})}]};
  const snapshot=JSON.stringify(inventory);
  expect(reconcileAuthorizedMarketplaceTransaction(inventory,before,after,1)).toMatchObject({ok:false,reason:"return_missing_physical_provenance"});
  expect(JSON.stringify(inventory)).toBe(snapshot);
 });
});
