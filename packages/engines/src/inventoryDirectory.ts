/** Read-only canonical catalogue index. Directory membership is not campaign stock. */
export interface CanonicalProduct { id:string; name:string; price_cents:number|null; weight_oz:number|null; package:string|null; availability:string|null }
export interface CoreCatalogue { schema_version:1; status:string; products:CanonicalProduct[]; retailers:{id:string;name:string}[]; listings:{retailer_id:string;product_id:string;stock_default:number|null}[] }
export interface SupplierMasters { schemaVersion:1; localItems:{id:string;name:string;unit:string|null}[]; inventories:{chainId:string;inventoryId:string;items:{sku:string;availability:string;category:string;limitedSalvage:boolean}[];localItemIds:string[]}[] }
export interface SupplierBranches { schemaVersion:1; chains:{id:string;name:string;masterInventoryId:string}[]; settlements:{regionId:string;settlementId:string;name:string;branches:{id:string;chainId:string;masterInventoryId:string;status:string}[]}[] }
export interface DirectoryOffer { sellerId:string; sku:string; name:string; category:string|null; availability:string|null; referencePriceCents:number|null; weightOz:number|null; unit:string|null; limitedSalvage:boolean; local:boolean; stock:number|null }
function unique<T>(rows:readonly T[], key:(row:T)=>string):Map<string,T> {
  const m=new Map<string,T>();
  for(const row of rows){const id=key(row);if(!id || m.has(id))throw Error("Invalid or duplicate identity: "+id);m.set(id,row);}
  return m;
}
function required<T>(m:Map<string,T>,id:string):T {const v=m.get(id);if(v===undefined)throw Error("Unresolved identity: "+id);return v;}
export function buildInventoryDirectory(core:CoreCatalogue, masters:SupplierMasters, branches:SupplierBranches) {
  if(core.schema_version!==1 || masters.schemaVersion!==1 || branches.schemaVersion!==1)throw Error("Unsupported catalogue schema");
  const products=unique(core.products,p=>p.id), retailers=unique(core.retailers,p=>p.id), locals=unique(masters.localItems,p=>p.id), inventories=unique(masters.inventories,p=>p.inventoryId), chains=unique(branches.chains,p=>p.id);
  for(const id of locals.keys())if(products.has(id))throw Error("Conflicting item identity: "+id);
  const coreOffers=new Map<string,DirectoryOffer[]>();
  for(const l of core.listings){
    required(retailers,l.retailer_id);const p=required(products,l.product_id);
    const offers=coreOffers.get(l.retailer_id)??[];
    if(offers.some(o=>o.sku===p.id))throw Error("Duplicate retailer listing: "+p.id);
    offers.push({sellerId:l.retailer_id,sku:p.id,name:p.name,category:null,availability:p.availability,referencePriceCents:p.price_cents,weightOz:p.weight_oz,unit:p.package,limitedSalvage:false,local:false,stock:null});
    coreOffers.set(l.retailer_id,offers);
  }
  for(const m of inventories.values()){
    const chain=required(chains,m.chainId);if(chain.masterInventoryId!==m.inventoryId)throw Error("Master chain mismatch");
    unique(m.items,x=>x.sku);unique(m.localItemIds,x=>x);
    for(const x of m.items)required(products,x.sku);
    for(const id of m.localItemIds)required(locals,id);
  }
  for(const c of chains.values())if(required(inventories,c.masterInventoryId).chainId!==c.id)throw Error("Chain master mismatch");
  unique(branches.settlements,s=>s.settlementId);
  const branchIndex=unique(branches.settlements.flatMap(s=>s.branches.map(b=>({...b,settlementId:s.settlementId,regionId:s.regionId}))),b=>b.id);
  for(const b of branchIndex.values())if(required(chains,b.chainId).masterInventoryId!==b.masterInventoryId)throw Error("Branch master mismatch");
  return {
    productCount:products.size,branchCount:branchIndex.size,
    coreOffers(sellerId:string):DirectoryOffer[]{required(retailers,sellerId);return (coreOffers.get(sellerId)??[]).map(o=>({...o}));},
    deadZoneOffers(branchId:string):DirectoryOffer[]{
      const b=required(branchIndex,branchId),m=required(inventories,b.masterInventoryId);
      return [...m.items.map(x=>{const p=required(products,x.sku);return {sellerId:b.id,sku:p.id,name:p.name,category:x.category,availability:x.availability,referencePriceCents:null,weightOz:p.weight_oz,unit:p.package,limitedSalvage:x.limitedSalvage,local:false,stock:null};}),
      ...m.localItemIds.map(id=>{const p=required(locals,id);return {sellerId:b.id,sku:id,name:p.name,category:"Local trade goods",availability:null,referencePriceCents:null,weightOz:null,unit:p.unit,limitedSalvage:false,local:true,stock:null};})];
    },
    branchesForSettlement(settlementId:string){return [...branchIndex.values()].filter(b=>b.settlementId===settlementId).map(b=>({...b,name:required(chains,b.chainId).name}));}
  };
}

/** R10 access metadata is separate from reference stock and product identity. */
export interface RetailAccessRecord {
 retailer_id:string; product_id:string; reference_stock:number|null; live_stock:null;
 public_checkout:boolean; listing_status:string;
}
export interface RetailAccessCatalogue {schema_version:1;status:string;records:RetailAccessRecord[]}
/** Bind the canonical authoring catalogue without treating it as released commerce.
 * A seller offer is keyed by both retailer and SKU; product definitions remain unique.
 */
export function bindCanonicalCatalogue(core:CoreCatalogue, access:RetailAccessCatalogue) {
 if(core.schema_version!==1||access.schema_version!==1)throw Error("Unsupported catalogue schema");
 const products=unique(core.products,p=>p.id),retailers=unique(core.retailers,r=>r.id);
 const key=(r:string,p:string)=>JSON.stringify([r,p]);
 const listings=unique(core.listings,l=>key(l.retailer_id,l.product_id));
 const records=unique(access.records,r=>key(r.retailer_id,r.product_id));
 if(listings.size!==records.size)throw Error("Retail access coverage mismatch");
 for(const l of listings.values()){
  required(products,l.product_id);required(retailers,l.retailer_id);
  const a=required(records,key(l.retailer_id,l.product_id));
  if(a.live_stock!==null||a.public_checkout!==false||a.reference_stock!==l.stock_default)throw Error("Unexpected retail access or stock");
 }
 return {
  productCount:products.size,listingCount:listings.size,retailerCount:retailers.size,
  status:core.status,
  product(sku:string){const p=products.get(sku);return p?{...p}:undefined;},
  offer(sellerId:string,sku:string){
   const l=listings.get(key(sellerId,sku));if(!l)return undefined;
   const p=required(products,sku),a=required(records,key(sellerId,sku));
   return {sellerId,sku,name:p.name,referencePriceCents:p.price_cents,referenceStock:a.reference_stock,stock:null,checkoutEnabled:false};
  }
 };
}
