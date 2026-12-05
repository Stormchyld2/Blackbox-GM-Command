import {describe,it,expect} from "vitest";
import {emptyInventory,applyInventoryCommand} from "./inventory";
import {initializeCampaignStock} from "./inventoryInitialization";
describe("campaign stock initialization",()=>{
 it("seeds established Core offers only, once per campaign",()=>{
  const first=initializeCampaignStock(emptyInventory("a"),"core",1);
  expect(first.ok).toBe(true);if(!first.ok)return;
  expect(first.summary.initialized).toBe(942);
  expect(first.summary.unresolved).toBe(1415);
  expect(first.ledger.lots.find(l=>l.definitionId==="SKU-0001")).toMatchObject({ownerId:"CircuitPoint",quantity:12});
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
 it("does not invent disrupted-era stock",()=>{
  for(const era of ["signal-lost","dead-zone"] as const){
   const result=initializeCampaignStock(emptyInventory("a"),era,1);
   expect(result.ok).toBe(true);if(!result.ok)continue;
   expect(result.ledger.lots).toEqual([]);
   expect(result.summary.unresolved).toBeGreaterThan(0);
   expect(initializeCampaignStock(result.ledger,era,8)).toEqual({ok:false,reason:"already_initialized"});
  }
 });
});
