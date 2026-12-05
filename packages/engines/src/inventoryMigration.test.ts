import {describe,it,expect} from "vitest";
import {emptyInventory,applyInventoryCommand} from "./inventory";
import {migrateLegacyInventory,type LegacyInventoryRow} from "./inventoryMigration";
const row:LegacyInventoryRow={source:"character",sourceId:"pc:gear:1",lot:{definitionId:"sku",ownerId:"pc",custodianId:"pc",locationId:"pc",unit:"each",quantity:2,condition:"usable",unitWeightOz:4,carried:true,asset:false}};
describe("legacy inventory migration",()=>{
 it("imports once and retains source receipt",()=>{
  const first=migrateLegacyInventory(emptyInventory("c"),[row]);expect(first.ok).toBe(true);if(!first.ok)return;
  const again=migrateLegacyInventory(first.ledger,[row]);expect(again).toEqual({ok:true,ledger:first.ledger,imported:0});
 });
 it("rejects duplicate rows atomically",()=>{const l=emptyInventory("c");expect(migrateLegacyInventory(l,[row,row])).toEqual({ok:false,reason:"duplicate_source"});expect(l.lots).toEqual([]);});
 it("rejects invalid metadata atomically",()=>{const l=emptyInventory("c");expect(migrateLegacyInventory(l,[row,{...row,sourceId:"other",lot:{...row.lot,unitWeightOz:-1}}]).ok).toBe(false);expect(l.lots).toEqual([]);});
 it("does not restore consumed stock",()=>{const a=migrateLegacyInventory(emptyInventory("c"),[row]);if(!a.ok)throw Error(a.reason);const b=applyInventoryCommand(a.ledger,{id:"consume",campaignId:"c",expectedRevision:a.ledger.revision,kind:"consume",lotId:a.ledger.lots[0].id,quantity:2});if(!b.ok)throw Error(b.reason);expect(migrateLegacyInventory(b.ledger,[row])).toEqual({ok:true,ledger:b.ledger,imported:0});});
 it("rejects changed source identity payload",()=>{const a=migrateLegacyInventory(emptyInventory("c"),[row]);if(!a.ok)throw Error(a.reason);expect(migrateLegacyInventory(a.ledger,[{...row,lot:{...row.lot,quantity:3}}])).toEqual({ok:false,reason:"id_conflict"});});
});
