/** Read-only inventory directory; the two definitive era bundles are the only inputs. */
import {canonicalDeadZoneSku,resolveDeadZoneSaleUnit} from "./deadZoneSaleUnits";
import {coreInventory,deadZoneInventory} from "@blackbox/rules";

export interface CanonicalProduct {id:string;name:string;price_cents:number|null;weight_oz:number|null;package:string|null;availability:string|null;channel?:string|null;requires_gm_approval?:boolean}
export interface CoreCatalogue {
 schema_version:number;status:string;products:CanonicalProduct[];retailers:{id:string;name:string}[];
 listings:{retailer_id:string;product_id:string;stock_default:number|null;reference_stock:number|null;live_stock:null;public_checkout:boolean;era_availability:string|null;listing_status:string;core_access?:string;signal_lost_access?:string}[];
}
export interface DeadZoneCatalogue {
 schemaVersion:number;era:string;status:string;products:CanonicalProduct[];
 localItems:{id:string;name:string;unit:string|null;saleUnit?:string|null;channel?:string|null}[];
 inventories:{chainId:string;inventoryId:string;items:{sku:string;availability:string;category:string;limitedSalvage:boolean}[];localItemIds:string[]}[];
 chains:{id:string;name:string;masterInventoryId:string}[];
 settlements:{regionId:string;settlementId:string;name:string;branches:{id:string;chainId:string;masterInventoryId:string;status:string}[]}[];
}
export type InventoryEra="core"|"signal-lost"|"dead-zone";
export interface DirectoryOffer {
 sellerId:string;sku:string;name:string;category:string|null;availability:string|null;referencePriceCents:number|null;
 referenceStock:number|null;weightOz:number|null;unit:string|null;limitedSalvage:boolean;local:boolean;
 stock:null;checkoutEnabled:false;channel:string|null;requiresGmApproval?:boolean;accessCondition?:string|null;
}
function unique<T>(rows:readonly T[],key:(row:T)=>string):Map<string,T>{
 const m=new Map<string,T>();
 for(const row of rows){const id=key(row);if(!id||m.has(id))throw Error("Invalid or duplicate identity: "+id);m.set(id,row);}
 return m;
}
function required<T>(m:Map<string,T>,id:string):T{const v=m.get(id);if(v===undefined)throw Error("Unresolved identity: "+id);return v;}
const offerKey=(sellerId:string,sku:string)=>JSON.stringify([sellerId,sku]);
export function buildCoreDirectory(core:CoreCatalogue,era:"core"|"signal-lost"){
 if(core.schema_version!==1)throw Error("Unsupported Core inventory schema");
 const products=unique(core.products,p=>p.id),retailers=unique(core.retailers,r=>r.id);
 const listings=unique(core.listings,l=>offerKey(l.retailer_id,l.product_id));
 const bySeller=new Map<string,DirectoryOffer[]>();
 const availabilityIndex=era==="core"?0:1;
 for(const l of listings.values()){
  required(retailers,l.retailer_id);const p=required(products,l.product_id);
  if(l.live_stock!==null||l.public_checkout!==false||l.reference_stock!==l.stock_default)throw Error("Unexpected reference stock or checkout authorization");
  const availability=l.era_availability===null?null:l.era_availability.split("/")[availabilityIndex]??null;
  const rows=bySeller.get(l.retailer_id)??[];
  rows.push({sellerId:l.retailer_id,sku:p.id,name:p.name,category:null,availability,referencePriceCents:p.price_cents,referenceStock:l.reference_stock,weightOz:p.weight_oz,unit:p.package,limitedSalvage:false,local:false,stock:null,checkoutEnabled:false,channel:null,requiresGmApproval:p.requires_gm_approval,accessCondition:era==="core"?l.core_access??null:l.signal_lost_access??null});
  bySeller.set(l.retailer_id,rows);
 }
 return {
  kind:"core" as const,era,status:core.status,productCount:products.size,listingCount:listings.size,retailerCount:retailers.size,
  retailers:()=>Array.from(retailers.values(),r=>({...r})),
  product(sku:string){const p=products.get(sku);return p?{...p}:undefined;},
  offers(sellerId:string):DirectoryOffer[]{required(retailers,sellerId);return (bySeller.get(sellerId)??[]).map(o=>({...o}));},
  offer(sellerId:string,sku:string):DirectoryOffer|undefined{const o=(bySeller.get(sellerId)??[]).find(x=>x.sku===sku);return o?{...o}:undefined;}
 };
}
export function buildDeadZoneDirectory(dz:DeadZoneCatalogue){
 if(dz.schemaVersion!==1||dz.era!=="dead-zone")throw Error("Unsupported Dead Zone inventory schema");
 const products=unique(dz.products,p=>p.id),locals=unique(dz.localItems,p=>p.id),inventories=unique(dz.inventories,p=>p.inventoryId),chains=unique(dz.chains,p=>p.id);
 for(const id of locals.keys())if(products.has(id))throw Error("Conflicting item identity: "+id);
 for(const m of inventories.values()){
  if(required(chains,m.chainId).masterInventoryId!==m.inventoryId)throw Error("Master chain mismatch");
  unique(m.items,x=>x.sku);unique(m.localItemIds,x=>x);
  for(const x of m.items)required(products,x.sku);
  for(const id of m.localItemIds)required(locals,id);
 }
 for(const c of chains.values())if(required(inventories,c.masterInventoryId).chainId!==c.id)throw Error("Chain master mismatch");
 const settlements=unique(dz.settlements,s=>s.settlementId);
 const branches=unique(dz.settlements.flatMap(s=>s.branches.map(b=>({...b,settlementId:s.settlementId,regionId:s.regionId}))),b=>b.id);
 for(const b of branches.values())if(required(chains,b.chainId).masterInventoryId!==b.masterInventoryId)throw Error("Branch master mismatch");
 function offers(branchId:string):DirectoryOffer[]{
  const b=required(branches,branchId),m=required(inventories,b.masterInventoryId);
  return [...m.items.map(x=>{const p=required(products,x.sku);return {sellerId:b.id,sku:p.id,name:p.name,category:x.category,availability:x.availability,referencePriceCents:null,referenceStock:null,weightOz:p.weight_oz,unit:p.package,limitedSalvage:x.limitedSalvage,local:false,stock:null,checkoutEnabled:false as const,channel:p.channel??null,requiresGmApproval:p.requires_gm_approval};}),
   ...Array.from(new Set(m.localItemIds.map(canonicalDeadZoneSku))).map(id=>{const p=required(locals,id);return {sellerId:b.id,sku:id,name:p.name,category:"Local trade goods",availability:null,referencePriceCents:null,referenceStock:null,weightOz:p.saleUnit?resolveDeadZoneSaleUnit(p.saleUnit).weightOz:null,unit:p.saleUnit??p.unit,limitedSalvage:false,local:true,stock:null,checkoutEnabled:false as const,channel:p.channel??null};})];
 }
 return {
  kind:"dead-zone" as const,era:"dead-zone" as const,status:dz.status,productCount:products.size,localItemCount:locals.size,branchCount:branches.size,settlementCount:settlements.size,
  settlements:()=>Array.from(settlements.values(),s=>({settlementId:s.settlementId,regionId:s.regionId,name:s.name})),
  product(sku:string){const p=products.get(sku)??locals.get(canonicalDeadZoneSku(sku));return p?{...p}:undefined;},
  offers,
  offer(branchId:string,sku:string):DirectoryOffer|undefined{return offers(branchId).find(x=>x.sku===canonicalDeadZoneSku(sku));},
  branchesForSettlement(settlementId:string){required(settlements,settlementId);return [...branches.values()].filter(b=>b.settlementId===settlementId).map(b=>({...b,name:required(chains,b.chainId).name}));}
 };
}
/** Select using the existing campaign/character era. No fallback and no cross-catalogue lookups. */
export function inventoryDirectoryForEra(era:InventoryEra){
 switch(era){
  case "core":case "signal-lost":return buildCoreDirectory(coreInventory as unknown as CoreCatalogue,era);
  case "dead-zone":return buildDeadZoneDirectory(deadZoneInventory as unknown as DeadZoneCatalogue);
  default:throw Error("Unknown inventory era");
 }
}

/** Catalogue eligibility is not stock, pricing, or authorization. Unknown codes fail closed. */
export type MerchandiseEligibility="ordinary"|"restricted"|"unavailable"|"unresolved";
export function classifyMerchandiseAvailability(availability:string|null):MerchandiseEligibility{
 switch(availability){
  case "C":case "Ra":return "ordinary";
  case "R":return "restricted";
  case "U":return "unavailable";
  default:return "unresolved";
 }
}
/** Read-only classification; local trade channels remain unresolved until explicit policy mapping. */
export function merchandiseEligibilityForOffer(offer:DirectoryOffer|undefined):MerchandiseEligibility{
 if(!offer)return "unresolved";
 const status=classifyMerchandiseAvailability(offer.availability);
 if(status==="unavailable")return status;
 if(offer.channel!==null&&!["exceptional_acquisition","practical_equipment","local_trade","specialist_trade","repair_salvage"].includes(offer.channel))return "unresolved";
 if(offer.local){
  if(offer.channel==="local_trade")return "ordinary";
  if(offer.channel==="specialist_trade"||offer.channel==="repair_salvage")return "restricted";
  return "unresolved";
 }
 if(status==="unresolved")return status;
 if(offer.requiresGmApproval||offer.channel==="exceptional_acquisition")return "restricted";
 return status;
}
