import {describe,it,expect} from "vitest";
import {market} from "@blackbox/rules";
import {EQUIPMENT} from "./equipment";
import {emptyLedger,type Holding} from "./financeLedger";
import {emptyInventory,applyInventoryCommand} from "./inventory";
import {characterMigrationRows,commerceMigrationRows} from "./inventoryLegacyAdapters";
import {reconcileCommerceInventory} from "./inventoryCommerceBridge";
import {migrateLegacyInventory} from "./inventoryMigration";
const product=market.products.find(p=>p.kind==="equipment")!;
const holding:Holding={instanceId:"inst:1",characterId:"pc",productId:product.id,name:product.name,qty:2,orderId:"o",lineId:"l",agreementId:"",custody:"character"};
function fixture(){const before=emptyLedger("c"),after=emptyLedger("c");after.commerce.inventory=[{...holding}];return {before,after};}
describe("legacy adapters and commerce bridge",()=>{
 it("maps linked starting gear and rejects conflicting sheet links",()=>{
  const id=EQUIPMENT[0].id,s={id:"sheet",partyId:"pc",campaignId:"c",occupationId:"",tier:"ordinary" as const,omitted:[],extraItems:[id,id]};
  expect(characterMigrationRows("c",["pc"],[s])).toMatchObject([{lot:{definitionId:id,quantity:2,ownerId:"pc"}}]);
  expect(characterMigrationRows("c",[],[s])).toEqual([]);
  expect(()=>characterMigrationRows("c",["pc"],[s,{...s,id:"other"}])).toThrow();
  expect(()=>characterMigrationRows("other",["pc"],[s])).toThrow();
 });
 it("imports delivery once and leaves finance input intact",()=>{
  const {before,after}=fixture();const r=reconcileCommerceInventory(emptyInventory("c"),before,after);if(!r.ok)throw Error(r.reason);
  expect(r.ledger.lots).toMatchObject([{quantity:2,ownerId:"pc",definitionId:product.id}]);
  expect(reconcileCommerceInventory(r.ledger,after,after)).toMatchObject({ok:true,ledger:r.ledger,imported:0});
  expect(before.commerce.inventory).toEqual([]);
 });
 it("removes returned inventory without regranting it",()=>{
  const {before,after}=fixture();const r=reconcileCommerceInventory(emptyInventory("c"),before,after);if(!r.ok)throw Error(r.reason);
  const returned={...after,commerce:{...after.commerce,inventory:[{...holding,custody:"returned" as const}]}};
  const t=reconcileCommerceInventory(r.ledger,after,returned);if(!t.ok)throw Error(t.reason);
  expect(t.ledger.lots[0].quantity).toBe(0);expect(commerceMigrationRows(returned)).toEqual([]);
 });
 it("blocks return of reserved or consumed stock",()=>{
  const {before,after}=fixture();const r=reconcileCommerceInventory(emptyInventory("c"),before,after);if(!r.ok)throw Error(r.reason);
  const returned={...after,commerce:{...after.commerce,inventory:[{...holding,custody:"returned" as const}]}};
  for(const kind of ["reserve","consume"] as const){
   const changed=applyInventoryCommand(r.ledger,{kind,id:kind,campaignId:"c",expectedRevision:r.ledger.revision,lotId:r.ledger.lots[0].id,quantity:1});if(!changed.ok)throw Error(changed.reason);
   expect(reconcileCommerceInventory(changed.ledger,after,returned)).toEqual({ok:false,reason:"holding_unavailable"});
  }
 });
 it("rejects unresolved financed holdings and unknown products",()=>{
  const {after}=fixture();after.commerce.inventory[0].agreementId="missing";expect(()=>commerceMigrationRows(after)).toThrow();
  after.commerce.inventory[0].agreementId="";after.commerce.inventory[0].productId="missing";expect(()=>commerceMigrationRows(after)).toThrow();
 });
 it("does not duplicate existing migrated holdings",()=>{
  const {before,after}=fixture();const r=migrateLegacyInventory(emptyInventory("c"),commerceMigrationRows(after));if(!r.ok)throw Error(r.reason);
  expect(reconcileCommerceInventory(r.ledger,before,after)).toMatchObject({ok:true,ledger:r.ledger,imported:0});
 });
});
