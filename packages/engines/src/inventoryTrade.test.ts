import {describe,it,expect} from "vitest";
import {applyInventoryTrade,type InventoryTrade} from "./inventoryTrade";
import {emptyInventory,type InventoryLot} from "./inventory";
import {emptyLedger,blankProfile} from "./financeLedger";
function fixture(){
 const inventory=emptyInventory("c"),finance=emptyLedger("c");
 finance.profiles.pc=blankProfile("pc",{cash:1000});
 const lot:InventoryLot={id:"a",definitionId:"SKU",ownerId:"shop",custodianId:"shop",locationId:"town",unit:"each",quantity:5,reserved:0,condition:"usable",unitWeightOz:8,carried:false,asset:false};
 inventory.lots=[lot,{...lot,id:"b",ownerId:"pc",custodianId:"pc",definitionId:"OTHER"}];
 const trade:InventoryTrade={kind:"purchase",id:"t",campaignId:"c",expectedRevision:0,actor:"gm",gmApproved:true,characterId:"pc",era:"core",amountCents:300,method:"cash",move:{lotId:"a",quantity:2,newLotId:"c1",destination:{ownerId:"pc",custodianId:"pc",locationId:"town",carried:true}}};
 return {inventory,finance,trade};
}
describe("atomic inventory trades",()=>{
 it("purchases and replays exactly once",()=>{const {inventory,finance,trade}=fixture();const r=applyInventoryTrade(inventory,finance,trade);expect(r.ok).toBe(true);if(!r.ok)return;expect(r.finance.profiles.pc.cash).toBe(700);expect(r.inventory.lots.map(l=>l.quantity)).toEqual([3,5,2]);expect(inventory.lots[0].quantity).toBe(5);expect(finance.profiles.pc.cash).toBe(1000);expect(applyInventoryTrade(r.inventory,r.finance,trade)).toMatchObject({ok:true,replay:true});expect(applyInventoryTrade(r.inventory,r.finance,{...trade,amountCents:301})).toMatchObject({ok:false});});
 it("rolls back insufficient funds and stock",()=>{const {inventory,finance,trade}=fixture();expect(applyInventoryTrade(inventory,finance,{...trade,amountCents:2000}).ok).toBe(false);expect(applyInventoryTrade(inventory,finance,{...trade,move:{...trade.move,quantity:6}}).ok).toBe(false);expect(inventory.revision).toBe(0);expect(finance.journal).toHaveLength(0);});
 it("requires approval and respects banking availability",()=>{const {inventory,finance,trade}=fixture();expect(applyInventoryTrade(inventory,finance,{...trade,gmApproved:false}).ok).toBe(false);expect(applyInventoryTrade(inventory,finance,{...trade,era:"dead-zone",method:"debit"}).ok).toBe(false);});
 it("credits a sale and transfers physical goods",()=>{const {inventory,finance,trade}=fixture();const r=applyInventoryTrade(inventory,finance,{...trade,kind:"sale",move:{...trade.move,lotId:"b",destination:{ownerId:"shop",custodianId:"shop",locationId:"town",carried:false}}});expect(r.ok).toBe(true);if(r.ok){expect(r.finance.profiles.pc.cash).toBe(1300);expect(r.inventory.lots[2].ownerId).toBe("shop");}});
 it("rejects inventory and finance ledgers from different campaigns without mutation",()=>{
  const {inventory,finance,trade}=fixture(),foreign=emptyLedger("other-campaign");
  foreign.profiles.pc=blankProfile("pc",{cash:1000});
  expect(applyInventoryTrade(inventory,foreign,trade)).toMatchObject({ok:false,reason:"scope"});
  expect(inventory.revision).toBe(0);expect(finance.profiles.pc.cash).toBe(1000);expect(foreign.profiles.pc.cash).toBe(1000);
  const foreignInventory=emptyInventory("other-campaign");
  expect(applyInventoryTrade(foreignInventory,finance,{...trade,campaignId:"other-campaign"})).toMatchObject({ok:false,reason:"scope"});
 });
 it("does not let barter move goods for a different counterparty or partially commit",()=>{
  const {inventory,finance,trade}=fixture();
  const barter:InventoryTrade={...trade,kind:"barter",move:{...trade.move,lotId:"b",destination:{ownerId:"shop",custodianId:"shop",locationId:"town",carried:false}},exchange:{...trade.move,newLotId:"c2"}};
  const wrongCounterparty={...barter,exchange:{...barter.exchange,destination:{...barter.exchange.destination,ownerId:"stranger"}}};
  expect(applyInventoryTrade(inventory,finance,wrongCounterparty)).toMatchObject({ok:false,reason:"barter_counterparty"});
  const insufficient={...barter,exchange:{...barter.exchange,quantity:6}};
  expect(applyInventoryTrade(inventory,finance,insufficient)).toMatchObject({ok:false});
  expect(inventory.lots.map(x=>x.quantity)).toEqual([5,5]);expect(inventory.revision).toBe(0);expect(finance.profiles.pc.cash).toBe(1000);
 });
 it("isolates identical trade IDs across separate campaigns",()=>{
  const {inventory,finance,trade}=fixture(),first=applyInventoryTrade(inventory,finance,trade);
  expect(first.ok).toBe(true);
  const otherInventory=emptyInventory("other"),otherFinance=emptyLedger("other");
  otherFinance.profiles.pc=blankProfile("pc",{cash:1000});
  otherInventory.lots=[{...inventory.lots[0],id:"a",ownerId:"shop"}];
  const otherTrade={...trade,campaignId:"other",move:{...trade.move,lotId:"a",newLotId:"other-c1"}};
  const second=applyInventoryTrade(otherInventory,otherFinance,otherTrade);
  expect(second.ok).toBe(true);
  if(second.ok)expect(second.finance.profiles.pc.cash).toBe(700);
 });
 it("barters two lots atomically without creating money",()=>{const {inventory,finance,trade}=fixture();const b:InventoryTrade={...trade,kind:"barter",move:{...trade.move,lotId:"b",destination:{ownerId:"shop",custodianId:"shop",locationId:"town",carried:false}},exchange:{...trade.move,newLotId:"c2"}};const r=applyInventoryTrade(inventory,finance,b);expect(r.ok).toBe(true);if(r.ok){expect(r.finance).toBe(finance);expect(r.inventory.lots.map(l=>l.quantity)).toEqual([3,3,2,2]);}expect(applyInventoryTrade(inventory,finance,{...b,exchange:{...b.exchange,quantity:6}}).ok).toBe(false);expect(inventory.lots[1].quantity).toBe(5);});
});
