import {beforeEach,describe,it,expect,vi} from "vitest";
import {CampaignStore,CAMPAIGN_KEY,SCHEMA_VERSION,parseCampaign,emptyCampaign} from "../lib/campaign.svelte";
import type {InventoryCommand} from "@blackbox/engines";
beforeEach(()=>localStorage.clear());
function receipt(c:CampaignStore):Extract<InventoryCommand,{kind:"receive"}>{return {kind:"receive",id:"receipt-1",campaignId:c.value.id,expectedRevision:0,lot:{id:"lot-1",definitionId:"SKU-1",ownerId:"branch",custodianId:"branch",locationId:"town",unit:"each",quantity:4,reserved:0,condition:"usable",unitWeightOz:16,carried:false,asset:false}};}
describe("campaign inventory persistence",()=>{
 it("persists receipt and reservation through reload and export",()=>{const c=new CampaignStore();const cmd=receipt(c);expect(c.runInventory(cmd)).toEqual({ok:true,replay:false});expect(c.runInventory({kind:"reserve",id:"r",campaignId:c.value.id,expectedRevision:1,lotId:"lot-1",quantity:2}).ok).toBe(true);const reopened=new CampaignStore();expect(reopened.value.inventory.lots[0]).toMatchObject({quantity:4,reserved:2});expect(parseCampaign(c.toJson()).inventory).toEqual(reopened.value.inventory);expect(reopened.runInventory(cmd)).toEqual({ok:true,replay:true});});
 it("does not publish receipt when storage fails",()=>{const c=new CampaignStore();const spy=vi.spyOn(Storage.prototype,"setItem").mockImplementation(()=>{throw Error("quota");});try{expect(c.runInventory(receipt(c))).toEqual({ok:false,reason:"save_failed"});expect(c.value.inventory.lots).toHaveLength(0);}finally{spy.mockRestore();}});
 it("blocks stale writers",()=>{const a=new CampaignStore();a.save();const b=new CampaignStore();expect(a.runInventory(receipt(a)).ok).toBe(true);expect(b.runInventory(receipt(b)).ok).toBe(false);expect(b.value.inventory.lots).toHaveLength(0);});
 it("migrates old campaign without discarding existing records and rejects damaged current inventory",()=>{const c=emptyCampaign();const {inventory,...legacy}=c;const old={app:"blackbox-gm-command",version:3,campaign:legacy};expect(parseCampaign(JSON.stringify(old)).inventory.campaignId).toBe(c.id);expect(()=>parseCampaign(JSON.stringify({...old,version:SCHEMA_VERSION}))).toThrow();expect(()=>parseCampaign(JSON.stringify({...old,campaign:{...c,inventory:{...inventory,campaignId:"other"}}}))).toThrow();});
 it("protects a damaged persisted record",()=>{const c=emptyCampaign();const raw=JSON.stringify({schemaVersion:SCHEMA_VERSION,revision:1,campaign:{...c,inventory:{...c.inventory,lots:[null]}}});localStorage.setItem(CAMPAIGN_KEY,raw);const store=new CampaignStore();expect(store.save()).toBe(false);expect(localStorage.getItem(CAMPAIGN_KEY)).toBe(raw);});
});

describe("legacy migration persistence",()=>{
 it("persists migration once and retains the receipt after reload",()=>{
  const c=new CampaignStore(),{id,reserved,...lot}=receipt(c).lot;
  const rows=[{source:"character" as const,sourceId:"sheet:gear",lot}];
  expect(c.migrateInventory(rows)).toEqual({ok:true,imported:1});
  const reopened=new CampaignStore();
  expect(reopened.migrateInventory(rows)).toEqual({ok:true,imported:0});
  expect(reopened.value.inventory.lots).toHaveLength(1);
  expect(reopened.value.inventory.lots[0].quantity).toBe(4);
 });
 it("does not publish migration on failed persistence",()=>{
  const c=new CampaignStore(),{id,reserved,...lot}=receipt(c).lot;
  const spy=vi.spyOn(Storage.prototype,"setItem").mockImplementation(()=>{throw Error("quota");});
  try{expect(c.migrateInventory([{source:"character",sourceId:"sheet:gear",lot}])).toEqual({ok:false,reason:"save_failed"});expect(c.value.inventory.lots).toEqual([]);}
  finally{spy.mockRestore();}
 });
});
