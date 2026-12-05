import {equipmentById,kitItems,type Tier} from "./equipment";
import {marketProduct} from "@blackbox/rules";
import type {FinanceLedger} from "./financeLedger";
import type {LegacyInventoryRow} from "./inventoryMigration";

export interface LegacyCharacterEquipment {
 id:string; partyId:string; campaignId:string; occupationId:string; tier:Tier; omitted:string[]; extraItems:string[];
}
/** Only linked sheets; never grant shared access or interpret free-text tables as ownership. */
export function characterMigrationRows(campaignId:string,partyIds:readonly string[],sheets:readonly LegacyCharacterEquipment[]):LegacyInventoryRow[]{
 const rows:LegacyInventoryRow[]=[];const linked=new Set<string>();
 for(const s of sheets){
  if(!s.partyId||!partyIds.includes(s.partyId))continue;
  if(s.campaignId&&s.campaignId!==campaignId)throw Error("Character campaign mismatch: "+s.id);
  if(linked.has(s.partyId))throw Error("Multiple sheets linked to "+s.partyId);
  linked.add(s.partyId);
  const quantities=new Map<string,number>();
  for(const id of [...kitItems(s.occupationId,{tier:s.tier,omitted:s.omitted}),...s.extraItems])quantities.set(id,(quantities.get(id)??0)+1);
  for(const [id,quantity] of quantities){
   const item=equipmentById(id);if(!item)throw Error("Unknown equipment: "+id);
   rows.push({source:"character",sourceId:JSON.stringify([s.partyId,id]),lot:{definitionId:id,ownerId:s.partyId,custodianId:s.partyId,locationId:s.partyId,unit:"each",quantity,condition:"usable",unitWeightOz:item.weightOz,carried:true,asset:false}});
  }
 }
 return rows;
}
/** Resolve existing commerce holdings, preserving instance identity in the source receipt. Returned items are not granted. */
export function commerceMigrationRows(finance:FinanceLedger):LegacyInventoryRow[]{
 const rows:LegacyInventoryRow[]=[];const seen=new Set<string>();
 for(const h of finance.commerce.inventory){
  if(!h.instanceId||seen.has(h.instanceId))throw Error("Duplicate or missing holding identity");
  seen.add(h.instanceId);
  const a=h.agreementId?finance.agreements.find(x=>x.id===h.agreementId):undefined;
  if(h.agreementId&&(!a||a.characterId!==h.characterId||a.asset.sku!==h.productId||a.asset.instanceId!==h.instanceId))throw Error("Unresolved financing holding: "+h.instanceId);
  if(h.custody==="returned")continue;
  if(a&&a.asset.custody!==h.custody)throw Error("Conflicting financed custody: "+h.instanceId);
  if(h.custody==="lender"&&!a)throw Error("Missing lender: "+h.instanceId);
  const p=marketProduct(h.productId);if(!p)throw Error("Unknown market item: "+h.productId);
  const holder=h.custody==="lender"?"lender:"+a!.lender:h.characterId;
  const asset=p.kind!=="equipment";
  rows.push({source:"commerce",sourceId:h.instanceId,lot:{definitionId:h.productId,ownerId:holder,custodianId:holder,locationId:holder,unit:"each",quantity:h.qty,condition:"usable",unitWeightOz:p.weightOz,carried:!asset&&h.custody==="character",asset}});
 }
 for(const a of finance.agreements)if(a.asset.custody!=="pending-delivery"&&a.status!=="cancelled"&&!seen.has(a.asset.instanceId))throw Error("Financed asset has no holding: "+a.id);
 return rows;
}
