import {describe,it,expect} from "vitest";
import {coreInventory,deadZoneInventory} from "@blackbox/rules";
import {buildCoreDirectory,buildDeadZoneDirectory,type CoreCatalogue,type DeadZoneCatalogue,type InventoryEra} from "./inventoryDirectory";
import {emptyInventory,applyInventoryCommand,type InventoryLedger,type InventoryLot} from "./inventory";
import {emptyLedger,type Order} from "./financeLedger";
import {reconcileAuthorizedMarketplaceTransaction} from "./inventoryMarketplaceStock";

const eras:InventoryEra[]=["core","signal-lost","dead-zone"];
for(const era of eras)describe("P4.4 reservation returns "+era,()=>{
 const offers=era==="dead-zone"?(()=>{const d=buildDeadZoneDirectory(deadZoneInventory as unknown as DeadZoneCatalogue);return d.settlements().flatMap(s=>d.branchesForSettlement(s.settlementId).flatMap(b=>d.offers(b.id)));})():(()=>{const d=buildCoreDirectory(coreInventory as unknown as CoreCatalogue,era);return d.retailers().flatMap(r=>d.offers(r.id));})();
 const samples=offers.filter(o=>!o.local&&o.weightOz!==null&&o.availability!=="U").slice(0,12);
 function scenario(index:number,condition:InventoryLot["condition"]="usable"){
  const offer=samples[index%samples.length];
  if(!offer)throw Error("No catalogue samples");
  const campaignId=era+"-"+index;
  const order:Order={id:"order",checkoutId:"checkout",characterId:"player",seller:offer.sellerId,shippingClass:"parcel",state:"paid",lines:[{lineId:"line",productId:offer.sku,name:offer.name,qty:3,unitCents:100}],merchandise:300,tax:0,shipping:0,total:300,method:"cash",financed:null,paid:300,refunded:0,createdCycle:0,history:[]};
  const base=emptyLedger(campaignId),key=order.seller+"|"+offer.sku;
  const before={...base,commerce:{...base.commerce,orders:[order],stock:{[key]:0}}};
  const lot:InventoryLot={id:"market-reservation:order:line:0",definitionId:offer.sku,ownerId:order.seller,custodianId:order.seller,locationId:order.seller,unit:offer.unit||"each",quantity:3,reserved:3,condition,unitWeightOz:offer.weightOz!,carried:false,asset:false};
  const inventory:InventoryLedger={...emptyInventory(campaignId),revision:1,lots:[lot],applied:[{id:"campaign-stock:initialized",fingerprint:JSON.stringify({era})}]};
  const after=(q:number)=>({...before,commerce:{...before.commerce,orders:[{...order,state:"returned" as const}],stock:{[key]:q}}});
  return {inventory,before,after,lot};
 }
 it("conserves quantity and mass across repeated full, partial and zero restocks",()=>{
  expect(samples.length).toBeGreaterThan(0);
  for(let i=0;i<36;i++){
   const {inventory,before,after,lot}=scenario(i),q=i%4;
   const snapshot=JSON.stringify(inventory);
   const r=reconcileAuthorizedMarketplaceTransaction(inventory,before,after(q),inventory.revision,[{orderId:"order",lineId:"line",restockQuantity:q}]);
   expect(r.ok).toBe(true);if(!r.ok)throw Error(r.reason);
   expect(r.inventory.lots.reduce((n,l)=>n+l.quantity,0)).toBe(q);
   expect(r.inventory.lots.reduce((n,l)=>n+l.quantity*l.unitWeightOz,0)).toBe(q*lot.unitWeightOz);
   expect(r.inventory.lots.every(l=>l.reserved===0&&l.ownerId===lot.ownerId)).toBe(true);
   expect(JSON.stringify(inventory)).toBe(snapshot);
   const reloaded=JSON.parse(JSON.stringify(r.inventory)) as InventoryLedger;
   expect(reconcileAuthorizedMarketplaceTransaction(reloaded,before,after(q),reloaded.revision,[{orderId:"order",lineId:"line",restockQuantity:q}])).toMatchObject({ok:false,reason:"return_already_processed"});
  }
 });
 it("rejects damaged restocking, wrong custody, missing reservations, stale revisions and foreign campaigns",()=>{
  const {inventory,before,after,lot}=scenario(0,"degraded");
  const snap=JSON.stringify(inventory);
  expect(reconcileAuthorizedMarketplaceTransaction(inventory,before,after(3),1)).toMatchObject({ok:false,reason:"returned_stock_not_usable"});
  expect(reconcileAuthorizedMarketplaceTransaction({...inventory,lots:[{...lot,custodianId:"other"}]},before,after(3),1)).toMatchObject({ok:false,reason:"return_reservation_custody"});
  expect(reconcileAuthorizedMarketplaceTransaction({...inventory,lots:[]},before,after(3),1)).toMatchObject({ok:false,reason:"return_missing_reservation"});
  expect(reconcileAuthorizedMarketplaceTransaction(inventory,before,after(3),0)).toMatchObject({ok:false,reason:"revision"});
  expect(reconcileAuthorizedMarketplaceTransaction(inventory,before,{...after(3),campaignId:"foreign"},1)).toMatchObject({ok:false,reason:"scope"});
  expect(JSON.stringify(inventory)).toBe(snap);
  const discarded=reconcileAuthorizedMarketplaceTransaction(inventory,before,after(0),1);
  expect(discarded.ok).toBe(true);
 });
 it("rejects a reservation whose physical quantity has been reduced",()=>{
  const {inventory,before,after,lot}=scenario(1);
  const released=applyInventoryCommand(inventory,{kind:"release",id:"release-one",campaignId:inventory.campaignId,expectedRevision:1,lotId:lot.id,quantity:1});
  if(!released.ok)throw Error(released.reason);
  const consumed=applyInventoryCommand(released.ledger,{kind:"consume",id:"consume-one",campaignId:inventory.campaignId,expectedRevision:released.ledger.revision,lotId:lot.id,quantity:1});
  if(!consumed.ok)throw Error(consumed.reason);
  expect(reconcileAuthorizedMarketplaceTransaction(consumed.ledger,before,after(3),consumed.ledger.revision)).toMatchObject({ok:false,reason:"return_reservation_quantity"});
 });
});
