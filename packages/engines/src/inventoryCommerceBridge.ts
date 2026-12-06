import {reconcileReturnQuantities,type ReturnDisposition} from "./returnQuantities";
import {resolveReturnProvenance} from "./returnProvenance";
import {applyInventoryCommand,validateInventory,type InventoryLedger} from "./inventory";
import {migrateLegacyInventory,type MigrationResult} from "./inventoryMigration";
import {commerceMigrationRows} from "./inventoryLegacyAdapters";
import type {FinanceLedger} from "./financeLedger";

/** Bridge legacy commerce events into F17 in the same host commit.
 * Refuse recovery/returns when the original lot is no longer available.
 * Never silently recreate a sold, transferred or consumed lot.
 */
export function reconcileCommerceInventory(inventory:InventoryLedger,before:FinanceLedger,after:FinanceLedger,dispositions?:readonly ReturnDisposition[]):MigrationResult {
 const fail=(reason:string):MigrationResult=>({ok:false,reason});
 if(!validateInventory(inventory)||before.campaignId!==inventory.campaignId||after.campaignId!==inventory.campaignId)return fail("scope");
 for(const order of after.commerce.orders){
  if(order.state!=="returned"||before.commerce.orders.some(o=>o.id===order.id&&o.state==="returned"))continue;
  if(inventory.applied.some(a=>a.id==="return-completed:inventoryCommerceBridge:"+encodeURIComponent(order.id)))return fail("return_already_processed");
  const provenance=resolveReturnProvenance(before,after,order.id);
  if(!provenance.ok)return fail(provenance.reason);
 }
 const quantities=reconcileReturnQuantities(before,after,dispositions);
 if(!quantities.ok)return fail(quantities.reason);
 if(JSON.stringify(before.commerce.inventory)===JSON.stringify(after.commerce.inventory))return {ok:true,ledger:inventory,imported:0};
 try {
  for(const h of before.commerce.inventory){
   const successor=after.commerce.inventory.find(x=>x.instanceId===h.instanceId);
   if(successor?.custody==="returned"&&h.custody!=="returned"&&!inventory.applied.some(a=>a.id==="legacy:commerce:"+encodeURIComponent(h.instanceId)))return fail("return_missing_physical_provenance");
  }
  const oldRows=commerceMigrationRows(before,inventory),newRows=commerceMigrationRows(after,inventory);
  const oldById=new Map(oldRows.map(r=>[r.sourceId,r]));
  const newById=new Map(newRows.map(r=>[r.sourceId,r]));
  const seeded=migrateLegacyInventory(inventory,oldRows.filter(r=>!inventory.applied.some(a=>a.id==="legacy:commerce:"+encodeURIComponent(r.sourceId))));
  if(!seeded.ok)return seeded;
  let next=seeded.ledger,imported=seeded.imported;
  const remainingRestock=new Map(quantities.restock);
  for(const h of before.commerce.inventory){
   const successor=after.commerce.inventory.find(x=>x.instanceId===h.instanceId);
   if(!successor)return fail("holding_removed");
   if(h.productId!==successor.productId||h.characterId!==successor.characterId||h.qty!==successor.qty||h.agreementId!==successor.agreementId)return fail("holding_identity_changed");
   if(h.custody===successor.custody)continue;
   if(h.custody!=="character"||!["lender","returned"].includes(successor.custody))return fail("unsupported_custody_transition");
   const key="legacy:commerce:"+encodeURIComponent(h.instanceId);
   const old=oldById.get(h.instanceId),dest=newById.get(h.instanceId);
   const lot=next.lots.find(l=>l.id===key);
   if(!old||!lot||lot.ownerId!==old.lot.ownerId||lot.custodianId!==old.lot.custodianId||lot.definitionId!==h.productId||lot.quantity!==h.qty||lot.reserved!==0)return fail("holding_unavailable");
   const base={id:"commerce-custody:"+encodeURIComponent(h.instanceId)+":"+successor.custody,campaignId:inventory.campaignId,expectedRevision:next.revision,lotId:key,quantity:h.qty};
   const order=after.commerce.orders.find(o=>o.id===h.orderId);
   const returnKey=JSON.stringify([h.orderId,h.lineId]);
   if(successor.custody==="returned"&&order?.state==="returned"){
    const restored=lot.condition==="usable"?Math.min(h.qty,remainingRestock.get(returnKey)??0):0;
    if(restored){const r=applyInventoryCommand(next,{...base,id:base.id+":restock",quantity:restored,kind:"transfer",newLotId:key+":restock",destination:{ownerId:order.seller,custodianId:order.seller,locationId:order.seller,carried:false}});if(!r.ok)return fail(r.reason);next=r.ledger;remainingRestock.set(returnKey,(remainingRestock.get(returnKey)??0)-restored);}
    if(h.qty>restored){const r=applyInventoryCommand(next,{...base,expectedRevision:next.revision,quantity:h.qty-restored,kind:"consume"});if(!r.ok)return fail(r.reason);next=r.ledger;}
    continue;
   }
   const restock=false;
   const result=successor.custody==="returned"?restock&&order?applyInventoryCommand(next,{...base,kind:"transfer",newLotId:key+":restock",destination:{ownerId:order.seller,custodianId:order.seller,locationId:order.seller,carried:false}}):applyInventoryCommand(next,{...base,kind:"consume"}):dest?applyInventoryCommand(next,{...base,kind:"transfer",newLotId:key+":lender",destination:{ownerId:dest.lot.ownerId,custodianId:dest.lot.custodianId,locationId:dest.lot.locationId,carried:false}}):null;
   if(!result)return fail("missing_custody_destination");
   if(!result.ok)return fail(result.reason);
   next=result.ledger;
  }
  for(const h of before.commerce.inventory)if((remainingRestock.get(JSON.stringify([h.orderId,h.lineId]))??0)>0)return fail("returned_stock_not_usable");
  const received=migrateLegacyInventory(next,newRows.filter(r=>!before.commerce.inventory.some(h=>h.instanceId===r.sourceId)));
  if(!received.ok)return received;
  imported+=received.imported;
  let ledger=received.ledger;
  for(const o of after.commerce.orders.filter(o=>o.state==="returned"&&before.commerce.orders.some(b=>b.id===o.id&&b.state!=="returned")&&before.commerce.inventory.some(h=>h.orderId===o.id))){
   ledger={...ledger,revision:ledger.revision+1,applied:[...ledger.applied,{id:"return-completed:inventoryCommerceBridge:"+encodeURIComponent(o.id),fingerprint:JSON.stringify(o.lines)}]};
  }
  return validateInventory(ledger)?{ok:true,ledger,imported}:fail("invalid_return_ledger");
 }catch(e){return fail(e instanceof Error?e.message:"commerce_reconciliation_failed");}
}
