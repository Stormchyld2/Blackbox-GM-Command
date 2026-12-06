import {applyInventoryCommand,validateInventory,type InventoryLedger,type InventoryResult,type InventoryLot} from "./inventory";
import {canonicalDeadZoneSku,resolveDeadZoneSaleUnit} from "./deadZoneSaleUnits";
import {inventoryDirectoryForEra} from "./inventoryDirectory";

function isDeadZone(ledger:InventoryLedger):boolean{
 try{return JSON.parse(ledger.applied.find(a=>a.id==="campaign-stock:initialized")?.fingerprint??"null")?.era==="dead-zone";}catch{return false;}
}
/** Host-only receipt of actual measured local merchandise. No automatic supply creation. */
export function receiveMeasuredLocalLot(ledger:InventoryLedger,expectedRevision:number,receiptId:string,lot:InventoryLot):InventoryResult{
 const fail=(reason:string):InventoryResult=>({ok:false,reason});
 if(!validateInventory(ledger)||!isDeadZone(ledger))return fail("wrong_scope");
 try{
  const offer=inventoryDirectoryForEra("dead-zone").offer(lot.ownerId,lot.definitionId);
  if(!offer?.local||offer.sku!==lot.definitionId||!offer.unit||lot.unit!==offer.unit||lot.asset||lot.carried||lot.ownerId!==lot.custodianId||lot.ownerId!==lot.locationId||lot.condition!=="usable")return fail("invalid_local_lot");
  const unit=resolveDeadZoneSaleUnit(offer.unit);
  if(!Number.isFinite(lot.unitWeightOz)||lot.unitWeightOz<=0||lot.unitWeightOz*lot.quantity>Number.MAX_SAFE_INTEGER||unit.weightOz!==null&&unit.weightOz!==lot.unitWeightOz)return fail("invalid_measured_mass");
  // Variable mass is measured per individual sale lot, never inferred across a batch.
  if(unit.weightOz===null&&lot.quantity!==1)return fail("individual_measurement_required");
  return applyInventoryCommand(ledger,{kind:"receive",id:receiptId,campaignId:ledger.campaignId,expectedRevision,lot});
 }catch{return fail("invalid_local_lot");}
}
/** Report historical alias lots without rewriting immutable receipt or order provenance. */
export function auditLegacyPhysicalStock(ledger:InventoryLedger){
 if(!validateInventory(ledger)||!isDeadZone(ledger))throw Error("wrong_scope");
 return ledger.lots.filter(l=>l.quantity>0&&canonicalDeadZoneSku(l.definitionId)!==l.definitionId).map(l=>({lotId:l.id,sourceSku:l.definitionId,canonicalSku:canonicalDeadZoneSku(l.definitionId),quantity:l.quantity,reserved:l.reserved,unit:l.unit,unitWeightOz:l.unitWeightOz,ownerId:l.ownerId,custodianId:l.custodianId,locationId:l.locationId}));
}
/** Reconcile unreserved seller stock only; historical character/order custody stays intact. */
export function reconcileLegacySellerLot(ledger:InventoryLedger,expectedRevision:number,receiptId:string,lotId:string):InventoryResult{
 const fail=(reason:string):InventoryResult=>({ok:false,reason});
 if(!validateInventory(ledger)||!isDeadZone(ledger)||!receiptId.trim())return fail("wrong_scope");
 const id="physical-alias:"+receiptId;
 const prior=ledger.applied.find(a=>a.id===id);
 if(prior)return prior.fingerprint===JSON.stringify([lotId])?{ok:true,ledger,replay:true}:fail("id_conflict");
 if(expectedRevision!==ledger.revision||!Number.isSafeInteger(ledger.revision+1))return fail("revision");
 const lot=ledger.lots.find(l=>l.id===lotId);
 if(!lot||lot.quantity<1||lot.reserved||lot.carried||lot.asset||lot.ownerId!==lot.custodianId||lot.ownerId!==lot.locationId||lot.id.startsWith("market-")||lot.id.startsWith("legacy:commerce:"))return fail("protected_custody");
 const sku=canonicalDeadZoneSku(lot.definitionId);
 if(sku===lot.definitionId)return fail("not_alias");
 try{
  const offer=inventoryDirectoryForEra("dead-zone").offer(lot.ownerId,sku);
  if(!offer?.local||offer.unit!==lot.unit||lot.unitWeightOz<=0||offer.weightOz!==null&&offer.weightOz!==lot.unitWeightOz)return fail("unresolved_physical_metadata");
  const newId="physical-canonical:"+encodeURIComponent(lot.id);
  if(ledger.lots.some(l=>l.id===newId))return fail("duplicate_lot");
  const next={...ledger,revision:ledger.revision+1,lots:[...ledger.lots.map(l=>l.id===lotId?{...l,quantity:0}:l),{...lot,id:newId,definitionId:sku}],applied:[...ledger.applied,{id,fingerprint:JSON.stringify([lotId])}]};
  return validateInventory(next)?{ok:true,ledger:next,replay:false}:fail("invalid_result");
 }catch{return fail("unresolved_physical_metadata");}
}
