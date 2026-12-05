import {describe,it,expect} from "vitest";
import {emptyInventory,applyInventoryCommand} from "./inventory";
import {deadZoneInventory} from "@blackbox/rules";
import {resolveDeadZoneSaleUnit} from "./deadZoneSaleUnits";
import {initializeCampaignStock,signalLostRestockQuantity} from "./inventoryInitialization";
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
