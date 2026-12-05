import {applyInventoryCommand,validateInventory,type InventoryLedger,type InventoryLot} from "./inventory";

/** Explicitly resolved legacy holdings. Never guess SKU, mass, ownership or custody. */
export interface LegacyInventoryRow {
  source: "character"|"commerce";
  sourceId: string;
  lot: Omit<InventoryLot,"id"|"reserved">;
}
export type MigrationResult = {ok:true;ledger:InventoryLedger;imported:number}|{ok:false;reason:string};
/** All-or-nothing, stable receipts survive later consumption and transfers. */
export function migrateLegacyInventory(ledger:InventoryLedger,rows:readonly LegacyInventoryRow[]):MigrationResult {
  const fail=(reason:string):MigrationResult=>({ok:false,reason});
  if(!validateInventory(ledger))return fail("invalid_ledger");
  let next=ledger, imported=0;
  const seen=new Set<string>();
  for(const row of rows){
    if(!row || !["character","commerce"].includes(row.source) || typeof row.sourceId!=="string" || !row.sourceId.trim())return fail("invalid_source");
    const key="legacy:"+row.source+":"+encodeURIComponent(row.sourceId);
    if(seen.has(key))return fail("duplicate_source");
    seen.add(key);
    const lot:InventoryLot={...row.lot,id:key,reserved:0};
    const result=applyInventoryCommand(next,{kind:"receive",id:key,campaignId:ledger.campaignId,expectedRevision:next.revision,lot});
    if(!result.ok)return fail(result.reason);
    next=result.ledger;
    if(!result.replay)imported++;
  }
  return {ok:true,ledger:next,imported};
}
