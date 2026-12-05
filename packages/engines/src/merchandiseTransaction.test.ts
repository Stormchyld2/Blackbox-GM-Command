import {describe,it,expect} from "vitest";
import {emptyInventory,type InventoryLedger} from "./inventory";
import {emptyLedger,type Order} from "./financeLedger";
import {inventoryDirectoryForEra,merchandiseEligibilityForOffer,type InventoryEra,type DirectoryOffer} from "./inventoryDirectory";
import {persistMerchandiseDecision,persistedMerchandiseDecisions,recordMerchandiseDecision,type MerchandiseRequest} from "./merchandiseAuthorization";
import {reconcileAuthorizedMarketplaceTransaction,reconcileMarketplaceStock} from "./inventoryMarketplaceStock";
function fixture(kind:"ordinary"|"restricted"="restricted",era:InventoryEra="core",offer?:DirectoryOffer){
 const dir=inventoryDirectoryForEra(era);
 const offers=dir.kind==="core"?dir.retailers().flatMap(x=>dir.offers(x.id)):dir.settlements().flatMap(s=>dir.branchesForSettlement(s.settlementId).flatMap(b=>dir.offers(b.id)));
 const l=offer??offers.find(x=>merchandiseEligibilityForOffer(x)===kind)!;
 const r:MerchandiseRequest={campaignId:"campaign",era,characterId:"player",sellerId:l.sellerId,sku:l.sku,quantity:2,orderId:"order",lineId:"line"};
 const inventory:InventoryLedger={...emptyInventory(r.campaignId),applied:[{id:"campaign-stock:initialized",fingerprint:JSON.stringify({era:r.era})}],lots:[{id:"stock",definitionId:r.sku,ownerId:r.sellerId,custodianId:r.sellerId,locationId:r.sellerId,unit:"each",quantity:5,reserved:0,condition:"usable",unitWeightOz:1,carried:false,asset:false}]};
 const before=emptyLedger(r.campaignId);
 const order:Order={id:r.orderId,checkoutId:"checkout",characterId:r.characterId,seller:r.sellerId,shippingClass:"parcel",state:"reserved",lines:[{lineId:r.lineId,productId:r.sku,name:"item",qty:r.quantity,unitCents:100}],merchandise:200,tax:0,shipping:0,total:200,method:"cash",financed:null,paid:0,refunded:0,createdCycle:0,history:[]};
 const candidate={...before,commerce:{...before.commerce,orders:[order]}};
 return {r,inventory,before,candidate,order};
}
function approved(f:ReturnType<typeof fixture>){
 const result=persistMerchandiseDecision(f.inventory,f.r,"approved","gm",f.inventory.revision);
 if(!result.ok)throw Error(result.reason);
 return result.ledger;
}
describe("P3.3c authorized transaction boundary",()=>{
 it("rejects missing approval, transient approval and missing campaign era",()=>{
  const f=fixture();
  expect(reconcileAuthorizedMarketplaceTransaction(f.inventory,f.before,f.candidate,0)).toMatchObject({ok:false,reason:"merchandise_approval_required:"+f.r.sku});
  expect(reconcileMarketplaceStock(f.inventory,f.before,f.candidate,{era:"core",decisions:[recordMerchandiseDecision(f.r,"approved","gm")]})).toMatchObject({ok:false});
  expect(reconcileAuthorizedMarketplaceTransaction({...f.inventory,applied:[]},f.before,f.candidate,0)).toMatchObject({ok:false,reason:"campaign_era_required"});
 });
 it("persists across reload and consumes once without duplicate stock",()=>{
  const f=fixture(),a=approved(f),loaded=JSON.parse(JSON.stringify(a)) as InventoryLedger;
  expect(persistedMerchandiseDecisions(loaded)).toHaveLength(1);
  const result=reconcileAuthorizedMarketplaceTransaction(loaded,f.before,f.candidate,loaded.revision);
  if(!result.ok)throw Error(result.reason);
  expect(result.inventory.lots.reduce((n,l)=>n+l.quantity,0)).toBe(5);
  expect(result.inventory.lots.reduce((n,l)=>n+l.reserved,0)).toBe(2);
  expect(result.inventory.applied.filter(x=>x.id.startsWith("merchandise-authorization:"))).toHaveLength(1);
  expect(reconcileAuthorizedMarketplaceTransaction(result.inventory,f.before,f.candidate,result.inventory.revision)).toMatchObject({ok:false,reason:"authorization_already_consumed"});
  const replay=reconcileAuthorizedMarketplaceTransaction(result.inventory,result.finance,result.finance,result.inventory.revision);
  expect(replay).toMatchObject({ok:true,inventory:result.inventory});
 });
 it("rolls back a multi-line order when later stock validation fails",()=>{
  const f=fixture("ordinary"),snapshot=JSON.stringify(f.inventory),financial=JSON.stringify(f.before);
  const candidate={...f.candidate,commerce:{...f.candidate.commerce,orders:[{...f.order,lines:[...f.order.lines,{...f.order.lines[0],lineId:"second",qty:4}]}]}};
  expect(reconcileAuthorizedMarketplaceTransaction(f.inventory,f.before,candidate,0)).toMatchObject({ok:false,reason:"insufficient_campaign_stock:"+f.r.sku});
  expect(JSON.stringify(f.inventory)).toBe(snapshot);
  expect(JSON.stringify(f.before)).toBe(financial);
 });
 it("rejects stale revisions, changed quantities, conflicting decisions and wrong campaign",()=>{
  const f=fixture(),a=approved(f);
  expect(persistMerchandiseDecision(a,f.r,"approved","gm",0)).toMatchObject({ok:true,replay:true});
  expect(persistMerchandiseDecision(a,f.r,"denied","gm",a.revision)).toMatchObject({ok:false,reason:"decision_conflict"});
  expect(persistMerchandiseDecision(a,{...f.r,campaignId:"other"},"approved","gm",a.revision)).toMatchObject({ok:false,reason:"scope"});
  expect(reconcileAuthorizedMarketplaceTransaction(a,f.before,f.candidate,0)).toMatchObject({ok:false,reason:"revision"});
  const candidate={...f.candidate,commerce:{...f.candidate.commerce,orders:[{...f.order,lines:[{...f.order.lines[0],qty:3}]}]}};
  expect(reconcileAuthorizedMarketplaceTransaction(a,f.before,candidate,a.revision)).toMatchObject({ok:false,reason:"merchandise_approval_required:"+f.r.sku});
 });
 it("rejects a persisted denial and malformed persisted decision",()=>{
  const f=fixture(),d=persistMerchandiseDecision(f.inventory,f.r,"denied","gm",0);
  if(!d.ok)throw Error(d.reason);
  expect(reconcileAuthorizedMarketplaceTransaction(d.ledger,f.before,f.candidate,d.ledger.revision)).toMatchObject({ok:false,reason:"merchandise_denied:"+f.r.sku});
  const broken={...d.ledger,applied:d.ledger.applied.map(x=>x.id.startsWith("merchandise-decision:")?{...x,fingerprint:"{}"}:x)};
  expect(reconcileAuthorizedMarketplaceTransaction(broken,f.before,f.candidate,broken.revision)).toMatchObject({ok:false});
 });
});

describe("P3.4 cross-era transaction stress",()=>{
 for(const era of ["core","signal-lost","dead-zone"] as const){
  it(era+" reconciles all catalogue offers and exercises each available eligibility class",()=>{
   const dir=inventoryDirectoryForEra(era);
   const offers=dir.kind==="core"?dir.retailers().flatMap(x=>dir.offers(x.id)):dir.settlements().flatMap(s=>dir.branchesForSettlement(s.settlementId).flatMap(b=>dir.offers(b.id)));
   expect(offers.length).toBeGreaterThan(0);
   const groups=new Map<string,DirectoryOffer[]>();
   for(const o of offers){
    const kind=merchandiseEligibilityForOffer(o);
    expect(o.checkoutEnabled).toBe(false);
    expect(o.stock).toBeNull();
    const expected=o.availability==="U"?"unavailable":o.local?(o.channel==="local_trade"?"ordinary":["specialist_trade","repair_salvage"].includes(o.channel??"")?"restricted":"unresolved"):!["C","R","Ra"].includes(o.availability??"")?"unresolved":o.requiresGmApproval||o.channel==="exceptional_acquisition"||o.availability==="R"?"restricted":"ordinary";
    expect(kind).toBe(expected);
    const rows=groups.get(kind)??[];rows.push(o);groups.set(kind,rows);
   }
   for(const [kind,rows] of groups){
    const stride=Math.max(1,Math.floor(rows.length/12));
    for(const o of rows.filter((_,i)=>i%stride===0).slice(0,13)){
     const f=fixture("restricted",era,o);
     const initial=JSON.stringify(f.inventory);
     const first=reconcileAuthorizedMarketplaceTransaction(f.inventory,f.before,f.candidate,0);
     if(kind==="ordinary"){expect(first.ok).toBe(true);}
     else{
      expect(first).toMatchObject({ok:false,reason:"merchandise_"+(kind==="restricted"?"approval_required":kind)+":"+o.sku});
      expect(JSON.stringify(f.inventory)).toBe(initial);
      if(kind==="restricted"){
       const a=approved(f);
       const result=reconcileAuthorizedMarketplaceTransaction(a,f.before,f.candidate,a.revision);
       expect(result.ok).toBe(true);
       const wrongEra=era==="core"?"signal-lost":"core";
       expect(persistMerchandiseDecision(f.inventory,{...f.r,era:wrongEra},"approved","gm",0)).toMatchObject({ok:false,reason:"campaign_era_mismatch"});
      }
     }
    }
   }
  });
  it(era+" rejects unknown merchandise even with physical stock",()=>{
   const f=fixture("restricted",era);
   const inventory={...f.inventory,lots:f.inventory.lots.map(l=>({...l,definitionId:"unknown-sku"}))};
   const candidate={...f.candidate,commerce:{...f.candidate.commerce,orders:[{...f.order,lines:[{...f.order.lines[0],productId:"unknown-sku"}]}]}};
   expect(reconcileAuthorizedMarketplaceTransaction(inventory,f.before,candidate,0)).toMatchObject({ok:false,reason:"merchandise_unresolved:unknown-sku"});
  });
 }
});
