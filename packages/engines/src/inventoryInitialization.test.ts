import {describe,it,expect} from "vitest";
import {emptyInventory,applyInventoryCommand} from "./inventory";
import {deadZoneInventory} from "@blackbox/rules";
import {resolveDeadZoneSaleUnit} from "./deadZoneSaleUnits";
import {initializeCampaignStock,signalLostRestockQuantity,replenishSignalLostWeek} from "./inventoryInitialization";
describe("campaign stock initialization",()=>{
 it("seeds all definitive Core offers, once per campaign",()=>{
  const first=initializeCampaignStock(emptyInventory("a"),"core",1);
  expect(first.ok).toBe(true);if(!first.ok)return;
  expect(first.summary.initialized).toBe(2360);
  expect(first.summary.unresolved).toBe(0);
  expect(first.ledger.lots.find(l=>l.definitionId==="SKU-0001")).toMatchObject({ownerId:"circuitpoint",quantity:12});
  expect(initializeCampaignStock(first.ledger,"core",8)).toEqual({ok:false,reason:"already_initialized"});
  expect(initializeCampaignStock(emptyInventory("b"),"core",1).ok).toBe(true);
 });
 it("preserves existing depleted or reserved stock",()=>{
  const original=emptyInventory("a");
  const seeded=applyInventoryCommand(original,{id:"existing",campaignId:"a",expectedRevision:0,kind:"receive",lot:{id:"existing",definitionId:"SKU-0001",ownerId:"CircuitPoint",custodianId:"CircuitPoint",locationId:"CircuitPoint",unit:"each",quantity:2,reserved:0,condition:"usable",unitWeightOz:12,carried:false,asset:false}});
  if(!seeded.ok)throw Error(seeded.reason);
  const reserved=applyInventoryCommand(seeded.ledger,{id:"reserve",campaignId:"a",expectedRevision:1,kind:"reserve",lotId:"existing",quantity:2});
  if(!reserved.ok)throw Error(reserved.reason);
  const result=initializeCampaignStock(reserved.ledger,"core",3);
  expect(result.ok).toBe(true);if(!result.ok)return;
  expect(result.ledger.lots.filter(l=>l.definitionId==="SKU-0001")).toEqual(reserved.ledger.lots);
 });
 it("seeds disrupted-era stock without inventing unknown mass",()=>{
  for(const era of ["signal-lost","dead-zone"] as const){
   const result=initializeCampaignStock(emptyInventory("a"),era,1);
   expect(result.ok).toBe(true);if(!result.ok)continue;
   expect(result.ledger.lots.length).toBeGreaterThan(0);
   if(era==="dead-zone")expect(result.summary.unresolved).toBeGreaterThan(0);
   expect(new Set(result.ledger.lots.map(l=>JSON.stringify([l.ownerId,l.definitionId]))).size).toBe(result.ledger.lots.length);
   expect(initializeCampaignStock(result.ledger,era,8)).toEqual({ok:false,reason:"already_initialized"});
  }
 });
 it("resolves every canonical local sale unit and never equates volume with mass",()=>{
  for(const p of deadZoneInventory.localItems){expect(p.saleUnit).toBeTruthy();expect(resolveDeadZoneSaleUnit(p.saleUnit!).count).toBeGreaterThan(0);}
  expect(resolveDeadZoneSaleUnit("lb").weightOz).toBe(16);
  expect(resolveDeadZoneSaleUnit("lot of 1 oz").weightOz).toBe(1);
  expect(resolveDeadZoneSaleUnit("lot of 10 each")).toMatchObject({count:10,weightOz:null});
  expect(resolveDeadZoneSaleUnit("US qt").weightOz).toBeNull();
  expect(resolveDeadZoneSaleUnit("lot of 1 fl oz").weightOz).toBeNull();
 });
});

describe("Signal Lost incoming supply",()=>{
 it("fills only the deficit under normal supply and recovery",()=>{
  expect(signalLostRestockQuantity(12,4,"normal",50)).toBe(8);
  expect(signalLostRestockQuantity(12,15,"normal",50)).toBe(0);
 });
 it("reduces incoming supply without removing existing stock",()=>{
  expect(signalLostRestockQuantity(12,4,"shortage",50)).toBe(4);
  expect(signalLostRestockQuantity(12,4,"outage",50)).toBe(0);
  expect(signalLostRestockQuantity(12,0,"outage",50)).toBe(0);
 });
 it("rejects invalid policy inputs",()=>{
  expect(()=>signalLostRestockQuantity(12,4,"shortage",101)).toThrow();
  expect(()=>signalLostRestockQuantity(12,-1,"normal",50)).toThrow();
 });
});

describe("Signal Lost weekly replenishment",()=>{
 it("preserves shelf stock and reservations during outage, then recovers once",()=>{
  const init=initializeCampaignStock(emptyInventory("weekly"),"signal-lost",1);
  if(!init.ok)throw Error(init.reason);
  const lot=init.ledger.lots.find(l=>l.quantity>=4)!;
  const reserved=applyInventoryCommand(init.ledger,{id:"hold",campaignId:"weekly",expectedRevision:init.ledger.revision,kind:"reserve",lotId:lot.id,quantity:1});
  if(!reserved.ok)throw Error(reserved.reason);
  const spent=applyInventoryCommand(reserved.ledger,{id:"sale",campaignId:"weekly",expectedRevision:reserved.ledger.revision,kind:"consume",lotId:lot.id,quantity:2});
  if(!spent.ok)throw Error(spent.reason);
  const outage=replenishSignalLostWeek(spent.ledger,2,[{sellerId:lot.ownerId,sku:lot.definitionId,condition:"outage",shortagePercent:0}]);
  if(!outage.ok)throw Error(outage.reason);
  expect(outage.ledger.lots.find(l=>l.id===lot.id)).toMatchObject({quantity:lot.quantity-2,reserved:1});
  expect(outage.report).toContainEqual({sellerId:lot.ownerId,sku:lot.definitionId,condition:"outage",target:lot.quantity,onHand:lot.quantity-2,received:0});
  const recovery=replenishSignalLostWeek(outage.ledger,3);
  if(!recovery.ok)throw Error(recovery.reason);
  expect(recovery.ledger.lots.filter(l=>l.ownerId===lot.ownerId&&l.definitionId===lot.definitionId).reduce((n,l)=>n+l.quantity,0)).toBe(lot.quantity);
  const replay=replenishSignalLostWeek(recovery.ledger,3);
  expect(replay).toEqual({ok:true,ledger:recovery.ledger,replay:true,report:recovery.report});
 });
 it("rejects uninitialized and wrong-era campaigns",()=>{
  expect(replenishSignalLostWeek(emptyInventory("other"),1)).toEqual({ok:false,reason:"not_initialized"});
  const core=initializeCampaignStock(emptyInventory("core"),"core",1);
  if(!core.ok)throw Error(core.reason);
  expect(replenishSignalLostWeek(core.ledger,1)).toEqual({ok:false,reason:"wrong_era"});
 });
});

import {generateSignalLostDisruptions,replenishAutomatedSignalLostWeek} from "./inventoryInitialization";
describe("P1.3 automated supply disruptions",()=>{
 const policy={seed:"test",shortageBasisPoints:2500,outageBasisPoints:2500,shortagePercent:40};
 it("is deterministic, varies by campaign and week, and supports zero disruption",()=>{
  const a=generateSignalLostDisruptions("a",1,policy);
  expect(a.length).toBeGreaterThan(0);
  expect(generateSignalLostDisruptions("a",1,policy)).toEqual(a);
  expect(generateSignalLostDisruptions("a",2,policy)).not.toEqual(a);
  expect(generateSignalLostDisruptions("b",1,policy)).not.toEqual(a);
  expect(generateSignalLostDisruptions("a",1,{...policy,shortageBasisPoints:0,outageBasisPoints:0})).toEqual([]);
 });
 it("rejects invalid probability and severity",()=>{
  expect(()=>generateSignalLostDisruptions("a",1,{...policy,outageBasisPoints:9000})).toThrow();
  expect(()=>generateSignalLostDisruptions("a",1,{...policy,shortagePercent:101})).toThrow();
 });
 it("honors explicit normal GM override and preserves weekly replay",()=>{
  const init=initializeCampaignStock(emptyInventory("auto"),"signal-lost",1);
  if(!init.ok)throw Error(init.reason);
  const all={...policy,shortageBasisPoints:0,outageBasisPoints:10000};
  const generated=generateSignalLostDisruptions("auto",2,all);
  const chosen=generated.find(o=>init.ledger.lots.some(l=>l.ownerId===o.sellerId&&l.definitionId===o.sku&&l.quantity>=1))!;
  const result=replenishAutomatedSignalLostWeek(init.ledger,2,all,[{...chosen,condition:"normal",shortagePercent:100}]);
  if(!result.ok)throw Error(result.reason);
  expect(result.report.some(o=>o.sellerId===chosen.sellerId&&o.sku===chosen.sku)).toBe(false);
  expect(result.report.length).toBeGreaterThan(0);
  expect(result.ledger.lots).toEqual(init.ledger.lots);
  expect(replenishAutomatedSignalLostWeek(result.ledger,2,all)).toEqual({...result,replay:true});
 });
});

describe("P1.4 multiweek integration stress",()=>{
 it("maintains stock bounds, reservations, campaign isolation and replay across twelve weeks",()=>{
  const init=initializeCampaignStock(emptyInventory("stress"),"signal-lost",1);
  if(!init.ok)throw Error(init.reason);
  const targets=new Map(init.ledger.lots.map(l=>[JSON.stringify([l.ownerId,l.definitionId]),l.quantity]));
  const selected=init.ledger.lots.find(l=>l.quantity>=4)!;
  let ledger=init.ledger;
  const hold=applyInventoryCommand(ledger,{id:"stress-hold",campaignId:ledger.campaignId,expectedRevision:ledger.revision,kind:"reserve",lotId:selected.id,quantity:1});
  if(!hold.ok)throw Error(hold.reason);ledger=hold.ledger;
  const policy={seed:"stress",shortageBasisPoints:3000,outageBasisPoints:2000,shortagePercent:50};
  for(let week=1;week<=12;week++){
   const available=ledger.lots.find(l=>l.definitionId===selected.definitionId&&l.ownerId===selected.ownerId&&l.quantity>l.reserved);
   if(available){
    const sale=applyInventoryCommand(ledger,{id:"stress-sale:"+week,campaignId:ledger.campaignId,expectedRevision:ledger.revision,kind:"consume",lotId:available.id,quantity:1});
    if(!sale.ok)throw Error(sale.reason);ledger=sale.ledger;
   }
   const before=ledger;
   const result=replenishAutomatedSignalLostWeek(ledger,week,policy);
   if(!result.ok)throw Error(result.reason);ledger=result.ledger;
   expect(ledger.campaignId).toBe("stress");
   expect(ledger.lots.find(l=>l.id===selected.id)?.reserved).toBe(1);
   expect(ledger.lots.slice(0,before.lots.length)).toEqual(before.lots);
   const totals=new Map<string,number>();
   for(const l of ledger.lots){const k=JSON.stringify([l.ownerId,l.definitionId]);totals.set(k,(totals.get(k)??0)+l.quantity);}
   for(const [k,q] of totals)expect(q).toBeLessThanOrEqual(targets.get(k)!);
   expect(replenishAutomatedSignalLostWeek(ledger,week,policy)).toEqual({...result,replay:true});
  }
  expect(init.ledger.lots.find(l=>l.id===selected.id)?.reserved).toBe(0);
 });
 it("rejects duplicate and unknown overrides without modifying ledger",()=>{
  const init=initializeCampaignStock(emptyInventory("invalid"),"signal-lost",1);
  if(!init.ok)throw Error(init.reason);
  const policy={seed:"test",shortageBasisPoints:0,outageBasisPoints:0,shortagePercent:50};
  const l=init.ledger.lots[0],o={sellerId:l.ownerId,sku:l.definitionId,condition:"outage" as const,shortagePercent:0};
  const before=JSON.stringify(init.ledger);
  expect(replenishAutomatedSignalLostWeek(init.ledger,1,policy,[o,o])).toEqual({ok:false,reason:"invalid_override"});
  expect(replenishAutomatedSignalLostWeek(init.ledger,1,policy,[{...o,sku:"missing"}])).toEqual({ok:false,reason:"invalid_override"});
  expect(JSON.stringify(init.ledger)).toBe(before);
 });
});

describe("P1.5 persistent disruption windows",()=>{
 it("retains outage starts for three weeks and expires them absent new starts",()=>{
  const p={seed:"duration",shortageBasisPoints:0,outageBasisPoints:1000,shortagePercent:50};
  const key=(o:{sellerId:string;sku:string})=>JSON.stringify([o.sellerId,o.sku]);
  const starts=[1,2,3,4].map(w=>new Set(generateSignalLostDisruptions("duration",w,p).map(key)));
  const active=(w:number)=>new Set(generateSignalLostDisruptions("duration",w,{...p,outageWeeks:3}).map(key));
  expect(active(3)).toEqual(new Set([...starts[0],...starts[1],...starts[2]]));
  expect(active(4)).toEqual(new Set([...starts[1],...starts[2],...starts[3]]));
  expect([...starts[0]].some(k=>!active(4).has(k))).toBe(true);
 });
 it("retains shortages and gives overlapping outages precedence",()=>{
  const p={seed:"overlap",shortageBasisPoints:2500,outageBasisPoints:2500,shortagePercent:40};
  const key=(o:{sellerId:string;sku:string})=>JSON.stringify([o.sellerId,o.sku]);
  const starts=[1,2].flatMap(w=>generateSignalLostDisruptions("overlap",w,p));
  const expected=new Map<string,string>();
  for(const o of starts){const k=key(o);if(expected.get(k)!=="outage")expected.set(k,o.condition);}
  const actual=generateSignalLostDisruptions("overlap",2,{...p,shortageWeeks:2,outageWeeks:2});
  expect(new Map(actual.map(o=>[key(o),o.condition]))).toEqual(expected);
 });
 it("rejects invalid durations",()=>{
  const p={seed:"invalid",shortageBasisPoints:0,outageBasisPoints:0,shortagePercent:50};
  expect(()=>generateSignalLostDisruptions("a",1,{...p,outageWeeks:0})).toThrow();
  expect(()=>generateSignalLostDisruptions("a",1,{...p,shortageWeeks:53})).toThrow();
 });
});

import {deadZoneReplenishmentClass} from "./inventoryInitialization";
describe("P2.1 definitive Dead Zone replenishment classification",()=>{
 it("classifies every branch product according to authoritative availability and salvage flags",()=>{
  const products=new Map(deadZoneInventory.products.map(p=>[p.id,p]));
  const masters=new Map(deadZoneInventory.inventories.map(m=>[m.inventoryId,m]));
  let finite=0,renewable=0;
  for(const settlement of deadZoneInventory.settlements)for(const branch of settlement.branches){
   const master=masters.get(branch.masterInventoryId)!;
   for(const item of master.items){
    const p=products.get(item.sku)!;
    const expected=item.availability==="U"?"unavailable":item.limitedSalvage||p.sourceClass==="finite_salvage_or_exceptional"?"finite":p.weight_oz===null?"unknown":"renewable";
    expect(deadZoneReplenishmentClass(branch.id,item.sku)).toBe(expected);
    if(expected==="finite")finite++;
    if(expected==="renewable")renewable++;
   }
  }
  expect(finite).toBeGreaterThan(0);expect(renewable).toBeGreaterThan(0);
 });
 it("rejects unknown branch and SKU identities",()=>{
  expect(deadZoneReplenishmentClass("missing","missing")).toBe("unknown");
  const branch=deadZoneInventory.settlements.flatMap(s=>s.branches)[0];
  expect(deadZoneReplenishmentClass(branch.id,"missing")).toBe("unknown");
 });
});

import {replenishDeadZoneWeek} from "./inventoryInitialization";
describe("P2.2 branch weekly replenishment",()=>{
 it("refills renewable stock independently and never recreates finite salvage",()=>{
  const init=initializeCampaignStock(emptyInventory("dz-week"),"dead-zone",1);
  if(!init.ok)throw Error(init.reason);
  const renewable=init.ledger.lots.find(l=>l.quantity>=2&&deadZoneReplenishmentClass(l.ownerId,l.definitionId)==="renewable")!;
  const finite=init.ledger.lots.find(l=>l.quantity>=1&&deadZoneReplenishmentClass(l.ownerId,l.definitionId)==="finite")!;
  expect(renewable).toBeDefined();expect(finite).toBeDefined();
  let ledger=init.ledger;
  for(const l of [renewable,finite]){
   const spent=applyInventoryCommand(ledger,{id:"spent:"+l.id,campaignId:ledger.campaignId,expectedRevision:ledger.revision,kind:"consume",lotId:l.id,quantity:1});
   if(!spent.ok)throw Error(spent.reason);ledger=spent.ledger;
  }
  const result=replenishDeadZoneWeek(ledger,2);
  if(!result.ok)throw Error(result.reason);
  expect(result.ledger.lots.slice(0,ledger.lots.length)).toEqual(ledger.lots);
  const added=result.ledger.lots.slice(ledger.lots.length);
  expect(added).toHaveLength(1);
  expect(added[0]).toMatchObject({ownerId:renewable.ownerId,definitionId:renewable.definitionId,quantity:1});
  expect(replenishDeadZoneWeek(result.ledger,2)).toEqual({...result,replay:true});
  expect(replenishDeadZoneWeek(result.ledger,1)).toEqual({ok:false,reason:"stale_week"});
 });
 it("preserves stock and reservations under a branch outage",()=>{
  const init=initializeCampaignStock(emptyInventory("dz-outage"),"dead-zone",1);
  if(!init.ok)throw Error(init.reason);
  const l=init.ledger.lots.find(l=>l.quantity>=2&&deadZoneReplenishmentClass(l.ownerId,l.definitionId)==="renewable")!;
  const hold=applyInventoryCommand(init.ledger,{id:"hold",campaignId:"dz-outage",expectedRevision:init.ledger.revision,kind:"reserve",lotId:l.id,quantity:1});
  if(!hold.ok)throw Error(hold.reason);
  const sale=applyInventoryCommand(hold.ledger,{id:"sale",campaignId:"dz-outage",expectedRevision:hold.ledger.revision,kind:"consume",lotId:l.id,quantity:1});
  if(!sale.ok)throw Error(sale.reason);
  const outage=replenishDeadZoneWeek(sale.ledger,2,[{sellerId:l.ownerId,sku:l.definitionId,condition:"outage",shortagePercent:0}]);
  if(!outage.ok)throw Error(outage.reason);
  expect(outage.ledger.lots).toEqual(sale.ledger.lots);
  expect(outage.report).toContainEqual({sellerId:l.ownerId,sku:l.definitionId,condition:"outage",target:l.quantity,onHand:l.quantity-1,received:0});
 });
});

import {generateDeadZoneDisruptions,replenishAutomatedDeadZoneWeek} from "./inventoryInitialization";
describe("P2.3 automated Dead Zone disruptions",()=>{
 const policy={seed:"dz-regression",shortageBasisPoints:2000,outageBasisPoints:1000,shortagePercent:50,shortageWeeks:2,outageWeeks:3};
 it("generates deterministic canonical renewable-only branch events",()=>{
  const events=generateDeadZoneDisruptions("dz-auto",4,policy);
  expect(events.length).toBeGreaterThan(0);
  expect(generateDeadZoneDisruptions("dz-auto",4,policy)).toEqual(events);
  expect(new Set(events.map(e=>JSON.stringify([e.sellerId,e.sku]))).size).toBe(events.length);
  expect(events.every(e=>deadZoneReplenishmentClass(e.sellerId,e.sku)==="renewable")).toBe(true);
  expect(generateDeadZoneDisruptions("dz-auto",4,{...policy,shortageBasisPoints:0,outageBasisPoints:0})).toEqual([]);
  expect(()=>generateDeadZoneDisruptions("dz-auto",4,{...policy,outageWeeks:53})).toThrow();
 });
 it("preserves multiweek outage windows and gives outages precedence",()=>{
  const first=generateDeadZoneDisruptions("dz-persist",1,policy).filter(e=>e.condition==="outage");
  expect(first.length).toBeGreaterThan(0);
  const third=new Map(generateDeadZoneDisruptions("dz-persist",3,policy).map(e=>[JSON.stringify([e.sellerId,e.sku]),e.condition]));
  expect(first.every(e=>third.get(JSON.stringify([e.sellerId,e.sku]))==="outage")).toBe(true);
 });
 it("honors GM recovery overrides without altering existing stock or replaying receipts",()=>{
  const init=initializeCampaignStock(emptyInventory("dz-auto-week"),"dead-zone",1);
  if(!init.ok)throw Error(init.reason);
  const l=init.ledger.lots.find(l=>l.quantity>=2&&deadZoneReplenishmentClass(l.ownerId,l.definitionId)==="renewable")!;
  const spent=applyInventoryCommand(init.ledger,{id:"spent",campaignId:init.ledger.campaignId,expectedRevision:init.ledger.revision,kind:"consume",lotId:l.id,quantity:1});
  if(!spent.ok)throw Error(spent.reason);
  const outage={...policy,shortageBasisPoints:0,outageBasisPoints:10000};
  const result=replenishAutomatedDeadZoneWeek(spent.ledger,2,outage);
  if(!result.ok)throw Error(result.reason);
  expect(result.ledger.lots).toEqual(spent.ledger.lots);
  const override={sellerId:l.ownerId,sku:l.definitionId,condition:"normal" as const,shortagePercent:100};
  const recovered=replenishAutomatedDeadZoneWeek(result.ledger,3,outage,[override]);
  if(!recovered.ok)throw Error(recovered.reason);
  expect(recovered.ledger.lots.slice(result.ledger.lots.length)).toEqual([expect.objectContaining({ownerId:l.ownerId,definitionId:l.definitionId,quantity:1})]);
  expect(replenishAutomatedDeadZoneWeek(recovered.ledger,3,outage)).toEqual({...recovered,replay:true});
 });
});

import {reconcileDeadZoneStockCatalogue} from "./inventoryInitialization";
describe("P2.4 definitive branch reconciliation",()=>{
 it("covers every source offer without duplicate canonical identities or invented mass",()=>{
  const rows=reconcileDeadZoneStockCatalogue();
  const keys=new Set(rows.map(r=>JSON.stringify([r.sellerId,r.sku])));
  expect(keys.size).toBe(rows.length);
  for(const settlement of deadZoneInventory.settlements)for(const branch of settlement.branches){
   const master=deadZoneInventory.inventories.find(m=>m.inventoryId===branch.masterInventoryId)!;
   const actual=new Set(rows.filter(r=>r.sellerId===branch.id).flatMap(r=>r.sourceIds));
   expect(actual).toEqual(new Set([...master.items.map(i=>i.sku),...master.localItemIds]));
  }
  for(const row of rows){
   expect(row.requiresMeasurement).toBe(row.weightOz===null);
   if(row.sku.startsWith("DZ-LOCAL-")&&row.saleUnit)expect(row.weightOz).toBe(resolveDeadZoneSaleUnit(row.saleUnit).weightOz);
  }
 });
 it("never initializes unresolved mass or automatically restores depleted finite salvage",()=>{
  const rows=reconcileDeadZoneStockCatalogue();
  const init=initializeCampaignStock(emptyInventory("dz-reconcile"),"dead-zone",1);
  if(!init.ok)throw Error(init.reason);
  const unresolved=new Set(rows.filter(r=>r.requiresMeasurement).map(r=>JSON.stringify([r.sellerId,r.sku])));
  expect(unresolved.size).toBeGreaterThan(0);
  expect(init.ledger.lots.every(l=>!unresolved.has(JSON.stringify([l.ownerId,l.definitionId])))).toBe(true);
  const finite=new Set(rows.filter(r=>r.classification==="finite").map(r=>JSON.stringify([r.sellerId,r.sku])));
  expect(finite.size).toBeGreaterThan(0);
  const depleted={...init.ledger,lots:init.ledger.lots.map(l=>finite.has(JSON.stringify([l.ownerId,l.definitionId]))?{...l,quantity:0}:l)};
  const result=replenishDeadZoneWeek(depleted,2);
  if(!result.ok)throw Error(result.reason);
  expect(result.ledger.lots.filter(l=>finite.has(JSON.stringify([l.ownerId,l.definitionId]))).every(l=>l.quantity===0)).toBe(true);
 });
});

import {validateInventory} from "./inventory";
describe("P2.5 twelve-week Dead Zone campaign integration",()=>{
 it("conserves branch stock across consumption, disruption, recovery and serialized replay",()=>{
  const init=initializeCampaignStock(emptyInventory("dz-stress"),"dead-zone",1);
  if(!init.ok)throw Error(init.reason);
  const rows=reconcileDeadZoneStockCatalogue();
  const key=(seller:string,sku:string)=>JSON.stringify([seller,sku]);
  const classes=new Map(rows.map(r=>[key(r.sellerId,r.sku),r.classification]));
  const targets=new Map(init.ledger.lots.map(l=>[key(l.ownerId,l.definitionId),l.quantity]));
  const selected=init.ledger.lots.filter(l=>l.quantity>=2&&classes.get(key(l.ownerId,l.definitionId))==="renewable");
  const sample=[...new Map(selected.map(l=>[l.ownerId,l])).values()].slice(0,8);
  expect(sample.length).toBe(8);
  const finite=init.ledger.lots.find(l=>l.quantity>0&&classes.get(key(l.ownerId,l.definitionId))==="finite")!;
  expect(finite).toBeDefined();
  let ledger=init.ledger;
  const consume=(lotId:string,id:string)=>{
   const result=applyInventoryCommand(ledger,{id,campaignId:ledger.campaignId,expectedRevision:ledger.revision,kind:"consume",lotId,quantity:1});
   if(!result.ok)throw Error(result.reason);ledger=result.ledger;
  };
  consume(finite.id,"finite-depletion");
  const policy={seed:"twelve-week",shortageBasisPoints:2000,outageBasisPoints:1000,shortagePercent:50,shortageWeeks:2,outageWeeks:3};
  for(let week=1;week<=12;week++){
   for(const s of sample){
    const lot=ledger.lots.find(l=>l.ownerId===s.ownerId&&l.definitionId===s.definitionId&&l.quantity>l.reserved);
    if(lot)consume(lot.id,"purchase:"+week+":"+s.ownerId);
   }
   const before=ledger;
   const overrides=week===12?sample.map(s=>({sellerId:s.ownerId,sku:s.definitionId,condition:"normal" as const,shortagePercent:100})):[];
   const result=replenishAutomatedDeadZoneWeek(ledger,week,policy,overrides);
   if(!result.ok)throw Error(result.reason);
   ledger=result.ledger;
   expect(validateInventory(ledger)).toBe(true);
   expect(ledger.lots.slice(0,before.lots.length)).toEqual(before.lots);
   const reports=new Map(result.report.map(r=>[key(r.sellerId,r.sku),r]));
   const totals=new Map<string,number>();
   for(const l of before.lots){const k=key(l.ownerId,l.definitionId);totals.set(k,(totals.get(k)??0)+l.quantity);}
   const added=new Map<string,number>();
   for(const l of ledger.lots.slice(before.lots.length)){
    const k=key(l.ownerId,l.definitionId);
    expect(classes.get(k)).toBe("renewable");
    added.set(k,(added.get(k)??0)+l.quantity);
   }
   for(const [k,target] of targets){
    const onHand=totals.get(k)??0,report=reports.get(k);
    const expected=classes.get(k)==="renewable"?signalLostRestockQuantity(target,onHand,report?.condition??"normal",report?.condition==="shortage"?policy.shortagePercent:100):0;
    if((added.get(k)??0)!==expected)throw Error("stock conservation failed: "+k);
   }
   expect(ledger.lots.find(l=>l.id===finite.id)?.quantity).toBe(finite.quantity-1);
   ledger=JSON.parse(JSON.stringify(ledger));
   expect(replenishAutomatedDeadZoneWeek(ledger,week,policy,overrides)).toEqual({ok:true,ledger,replay:true,report:result.report});
  }
  for(const s of sample)expect(ledger.lots.filter(l=>l.ownerId===s.ownerId&&l.definitionId===s.definitionId).reduce((n,l)=>n+l.quantity,0)).toBe(s.quantity);
 },120000);
});
