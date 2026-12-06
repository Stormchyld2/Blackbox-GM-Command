import {describe,it,expect} from "vitest";
import {emptyInventory,applyInventoryCommand,carriedWeightOz,validateInventory,type InventoryLot} from "./inventory";
import {receiveMeasuredLocalLot,reconcileLegacySellerLot,auditLegacyPhysicalStock} from "./inventoryPhysicalIntegrity";
import {reconcileDeadZoneStockCatalogue,initializeCampaignStock,replenishDeadZoneWeek} from "./inventoryInitialization";
import {deadZoneLocalAliases} from "./deadZoneSaleUnits";
const rows=reconcileDeadZoneStockCatalogue();
const base=()=>({...emptyInventory("audit"),revision:1,applied:[{id:"campaign-stock:initialized",fingerprint:JSON.stringify({era:"dead-zone"})}]});
const make=(seller:string,sku:string,unit:string,weight:number):InventoryLot=>({id:"lot",definitionId:sku,ownerId:seller,custodianId:seller,locationId:seller,unit,unitWeightOz:weight,quantity:1,reserved:0,condition:"usable",carried:false,asset:false});
describe("A3.4 physical integrity",()=>{
 it("accepts measured local lots and rejects invented or inconsistent mass",()=>{
  const row=rows.find(r=>r.sku.startsWith("DZ-LOCAL-")&&r.requiresMeasurement&&r.saleUnit)!;
  const ledger=base(),lot=make(row.sellerId,row.sku,row.saleUnit!,12.5);
  const r=receiveMeasuredLocalLot(ledger,1,"receipt",lot);
  expect(r.ok).toBe(true);
  if(!r.ok)throw Error(r.reason);
  expect(receiveMeasuredLocalLot(r.ledger,1,"receipt",lot)).toMatchObject({ok:true,replay:true});
  for(const patch of [{unitWeightOz:0},{unitWeightOz:NaN},{quantity:2},{asset:true},{unit:"wrong"},{ownerId:"unknown"}])expect(receiveMeasuredLocalLot(ledger,1,"bad",{...lot,...patch}).ok).toBe(false);
  const fixed=rows.find(r=>r.sku.startsWith("DZ-LOCAL-")&&r.weightOz!==null)!;
  const exact=make(fixed.sellerId,fixed.sku,fixed.saleUnit!,fixed.weightOz!);
  expect(receiveMeasuredLocalLot(ledger,1,"exact",exact).ok).toBe(true);
  expect(receiveMeasuredLocalLot(ledger,1,"bad",{...exact,unitWeightOz:exact.unitWeightOz+1}).ok).toBe(false);
  expect(ledger.lots).toHaveLength(0);
 });
 it("reconciles each historical identity without creating quantity or mass",()=>{
  for(const [alias,sku] of deadZoneLocalAliases){
   const row=rows.find(r=>r.sku===sku&&r.saleUnit)!;
   const lot=make(row.sellerId,alias,row.saleUnit!,row.weightOz??7);
   const ledger={...base(),lots:[lot]};
   expect(auditLegacyPhysicalStock(ledger)).toHaveLength(1);
   const r=reconcileLegacySellerLot(ledger,1,"fix",lot.id);
   if(!r.ok)throw Error(r.reason);
   expect(validateInventory(r.ledger)).toBe(true);
   expect(r.ledger.lots.reduce((n,l)=>n+l.quantity,0)).toBe(1);
   expect(r.ledger.lots.reduce((n,l)=>n+l.quantity*l.unitWeightOz,0)).toBe(lot.unitWeightOz);
   expect(r.ledger.lots.find(l=>l.quantity>0)?.definitionId).toBe(sku);
   expect(auditLegacyPhysicalStock(r.ledger)).toHaveLength(0);
   expect(reconcileLegacySellerLot(r.ledger,1,"fix",lot.id)).toMatchObject({ok:true,replay:true});
   expect(reconcileLegacySellerLot({...ledger,lots:[{...lot,reserved:1}]},1,"fix",lot.id).ok).toBe(false);
   expect(ledger.lots[0]).toEqual(lot);
  }
 });
 it("preserves mass through transfers and excludes assets from carried weight",()=>{
  const lot={...make("seller","equipment","each",16),quantity:3};
  const asset={...lot,id:"asset",definitionId:"asset",asset:true,quantity:1,unitWeightOz:10000};
  const ledger={...base(),lots:[lot,asset]};
  const destination={ownerId:"player",custodianId:"player",locationId:"player",carried:true};
  const transfer=(lotId:string)=>applyInventoryCommand(ledger,{kind:"transfer",id:"move",campaignId:"audit",expectedRevision:1,lotId,quantity:1,newLotId:"player-lot",destination});
  expect(transfer("asset").ok).toBe(false);
  const r=transfer("lot");if(!r.ok)throw Error(r.reason);
  expect(carriedWeightOz(r.ledger,"player","player")).toBe(16);
  expect(r.ledger.lots.reduce((n,l)=>n+l.quantity*l.unitWeightOz,0)).toBe(10048);
 });
 it("never replenishes depleted finite salvage across successive weeks",()=>{
  const r=initializeCampaignStock(emptyInventory("finite"),"dead-zone",1);if(!r.ok)throw Error(r.reason);
  const finite=new Set(rows.filter(r=>r.classification==="finite").map(r=>JSON.stringify([r.sellerId,r.sku])));
  const isFinite=(l:InventoryLot)=>finite.has(JSON.stringify([l.ownerId,l.definitionId]));
  expect(r.ledger.lots.some(l=>isFinite(l)&&l.quantity>0)).toBe(true);
  let ledger={...r.ledger,lots:r.ledger.lots.map(l=>isFinite(l)?{...l,quantity:0}:l)};
  for(let week=1;week<=3;week++){
   const next=replenishDeadZoneWeek(ledger,week);if(!next.ok)throw Error(next.reason);
   ledger=next.ledger;
   expect(ledger.lots.filter(isFinite).every(l=>l.quantity===0)).toBe(true);
  }
 });
});
