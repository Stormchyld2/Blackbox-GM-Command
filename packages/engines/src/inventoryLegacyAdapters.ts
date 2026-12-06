import {equipmentById,kitItems,type Tier} from "./equipment";
import {marketProduct} from "@blackbox/rules";
import type {InventoryLedger} from "./inventory";
import {inventoryDirectoryForEra,type InventoryEra} from "./inventoryDirectory";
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
export function commerceMigrationRows(finance:FinanceLedger,inventory?:InventoryLedger):LegacyInventoryRow[]{
 const rows:LegacyInventoryRow[]=[];const seen=new Set<string>();
 for(const h of finance.commerce.inventory){
  if(!h.instanceId||seen.has(h.instanceId))throw Error("Duplicate or missing holding identity");
  seen.add(h.instanceId);
  const a=h.agreementId?finance.agreements.find(x=>x.id===h.agreementId):undefined;
  if(h.agreementId&&(!a||a.characterId!==h.characterId||a.asset.sku!==h.productId||a.asset.instanceId!==h.instanceId))throw Error("Unresolved financing holding: "+h.instanceId);
  if(h.custody==="returned")continue;
  if(a&&a.asset.custody!==h.custody)throw Error("Conflicting financed custody: "+h.instanceId);
  if(h.custody==="lender"&&!a)throw Error("Missing lender: "+h.instanceId);
  const holder=h.custody==="lender"?"lender:"+a!.lender:h.characterId;
  const key="legacy:commerce:"+encodeURIComponent(h.instanceId);
  const receipt=inventory?.applied.find(x=>x.id===key);
  const physical=inventory?.lots.find(x=>x.id===key);
  if(receipt&&physical){
   const original=JSON.parse(receipt.fingerprint);
   if(original[0]!=="receive"||original[1]!==key||original[2]!==h.productId||physical.definitionId!==h.productId||original[6]!==physical.unit||original[10]!==physical.unitWeightOz||original[12]!==physical.asset)throw Error("Invalid physical holding provenance: "+h.instanceId);
   rows.push({source:"commerce",sourceId:h.instanceId,lot:{definitionId:h.productId,ownerId:holder,custodianId:holder,locationId:holder,unit:physical.unit,quantity:h.qty,condition:"usable",unitWeightOz:physical.unitWeightOz,carried:!physical.asset&&h.custody==="character",asset:physical.asset}});
   continue;
  }
  const marker=inventory?.applied.find(x=>x.id==="campaign-stock:initialized");
  if(marker){
   const era=JSON.parse(marker.fingerprint).era as InventoryEra;
   const order=finance.commerce.orders.find(o=>o.id===h.orderId);
   const line=order?.lines.find(l=>l.lineId===h.lineId&&l.productId===h.productId);
   if(!order||!line||order.characterId!==h.characterId)throw Error("Unresolved canonical holding: "+h.instanceId);
   const offer=inventoryDirectoryForEra(era).offer(order.seller,h.productId);
   const prefix="market-reservation:"+encodeURIComponent(order.id)+":"+encodeURIComponent(line.lineId)+":";
   const lots=inventory!.lots.filter(l=>l.id.startsWith(prefix)&&l.definitionId===h.productId);
   if(!offer||!lots.length||lots.some(l=>l.unit!==lots[0].unit||l.unitWeightOz!==lots[0].unitWeightOz||l.asset!==lots[0].asset))throw Error("Unresolved canonical physical holding: "+h.instanceId);
   const physical=lots[0];
   rows.push({source:"commerce",sourceId:h.instanceId,lot:{definitionId:h.productId,ownerId:holder,custodianId:holder,locationId:holder,unit:physical.unit,quantity:h.qty,condition:physical.condition,unitWeightOz:physical.unitWeightOz,carried:!physical.asset&&h.custody==="character",asset:physical.asset}});
   continue;
  }
  const p=marketProduct(h.productId);if(!p)throw Error("Unknown market item: "+h.productId);
  const asset=p.kind!=="equipment";
  rows.push({source:"commerce",sourceId:h.instanceId,lot:{definitionId:h.productId,ownerId:holder,custodianId:holder,locationId:holder,unit:"each",quantity:h.qty,condition:"usable",unitWeightOz:p.weightOz,carried:!asset&&h.custody==="character",asset}});
 }
 for(const a of finance.agreements)if(a.asset.custody!=="pending-delivery"&&a.status!=="cancelled"&&!seen.has(a.asset.instanceId))throw Error("Financed asset has no holding: "+a.id);
 return rows;
}
