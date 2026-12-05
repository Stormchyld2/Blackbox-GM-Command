/** Two definitive inventory sources. Generated offline bundles are allow-listed, never independently edited. */
export const MARKET_SOURCE="World/Equipment-and-Commerce/CORE-INVENTORY-CATALOGUE.json";
export const DEAD_ZONE_SOURCE="data/dead-zone/DEAD-ZONE-CATALOGUE.json";
/**
 * @typedef {{id:string,name:string,price_cents:number,weight_oz:number,package?:string|null,availability?:string|null,department?:string,manufacturer?:string|null,archetype?:string|null,inventory_kind:string,shipping_class?:string|null,tax_class?:string|null,condition?:string|null,requires_gm_approval?:boolean,freight_quote_required?:boolean,release_status?:string|null,mechanics_status?:string|null,vehicle_profile_candidate?:string|null,vehicle_profile_status?:string|null,carried_load_policy?:string|null,resource_conversion?:unknown,review?:string[],retailer?:string|null}} CoreProduct
 * @typedef {{id:string,name:string}} Retailer
 * @typedef {{retailer_id:string,product_id:string,stock_default:number|null,reference_stock:number|null,live_stock:null,public_checkout:boolean,listing_status:string,era_availability?:string|null,core_access:string,signal_lost_access:string,brand_review?:boolean}} Listing
 * @typedef {{schema_version:number,status:string,eras:string[],products:CoreProduct[],retailers:Retailer[],listings:Listing[]}} CoreSource
 * @typedef {{saleUnit?:string|null,sourceClass?:string|null,status?:string|null,gmReview?:boolean}} DZEquipment
 * @typedef {{channel?:string|null}} Channel
 * @typedef {{id:string,name:string,weight_oz:number,package?:string|null,archetype?:string|null,inventory_kind:string,requires_gm_approval?:boolean,deadZoneEquipment?:DZEquipment,commerceChannel?:Channel}} DZProduct
 * @typedef {{id:string,name:string,unit?:string|null,status:string,deadZoneEquipment?:DZEquipment,commerceChannel?:Channel}} DZLocal
 * @typedef {{id:string,name:string,masterInventoryId:string,foundingSettlementId:string}} Chain
 * @typedef {{sku:string,availability:string,category:string,limitedSalvage:boolean}} MasterItem
 * @typedef {{chainId:string,inventoryId:string,items:MasterItem[],localItemIds:string[]}} Master
 * @typedef {{id:string,chainId:string,masterInventoryId:string,status:string}} Branch
 * @typedef {{regionId:string,settlementId:string,name:string,branches:Branch[]}} Settlement
 * @typedef {{schemaVersion:number,era:string,status:string,baselineYear:number,products:DZProduct[],localItems:DZLocal[],chains:Chain[],inventories:Master[],settlements:Settlement[]}} DZSource
 * @typedef {{id:string,name:string,legacy_retailer:string|null,price_cents:number,weight_oz:number,shipping_class:string|null,tax_class:string|null,condition:string|null,inventory_kind:string,availability:string|null,archetype:string|null,department:string,requires_gm_approval:boolean,freight_quote_required:boolean}} CompatibilityProduct
 * @typedef {{products:CompatibilityProduct[],retailers:Retailer[],listings:{retailer_id:string,product_id:string,reference_stock:number|null}[]}} CompatibilityCore
 */
/** @param {string} jsonText */
export function buildCoreInventory(jsonText){
 /** @type {CoreSource} */
 const d=JSON.parse(jsonText);
 if(d.schema_version!==1||!Array.isArray(d.eras)||d.eras.join(",")!=="core,signal-lost")throw Error("Invalid Core inventory catalogue");
 const ids=new Set(),sellers=new Set(),pairs=new Set();
 const products=d.products.map(p=>{
  if(!p.id||!p.name||ids.has(p.id)||!Number.isSafeInteger(p.price_cents)||p.price_cents<0||!Number.isFinite(p.weight_oz)||p.weight_oz<0)throw Error("Invalid Core product: "+p.id);
  ids.add(p.id);
  return {id:p.id,name:p.name,price_cents:p.price_cents,weight_oz:p.weight_oz,package:p.package??null,availability:p.availability??null,department:p.department??"",manufacturer:p.manufacturer??null,archetype:p.archetype??null,inventory_kind:p.inventory_kind,shipping_class:p.shipping_class??null,tax_class:p.tax_class??null,condition:p.condition??null,requires_gm_approval:p.requires_gm_approval===true,freight_quote_required:p.freight_quote_required===true,release_status:p.release_status??null,mechanics_status:p.mechanics_status??null,vehicle_profile_candidate:p.vehicle_profile_candidate??null,vehicle_profile_status:p.vehicle_profile_status??null,carried_load_policy:p.carried_load_policy??null,resource_conversion:p.resource_conversion??null,review:p.review??[],legacy_retailer:p.retailer??null};
 });
 const retailers=d.retailers.map(r=>{if(!r.id||!r.name||sellers.has(r.id))throw Error("Invalid retailer "+r.id);sellers.add(r.id);return {id:r.id,name:r.name};});
 const listings=d.listings.map(l=>{
  const key=JSON.stringify([l.retailer_id,l.product_id]);
  if(pairs.has(key)||!sellers.has(l.retailer_id)||!ids.has(l.product_id)||l.live_stock!==null||l.public_checkout!==false||l.reference_stock!==l.stock_default)throw Error("Invalid Core offer "+key);
  if(l.reference_stock!==null&&(!Number.isSafeInteger(l.reference_stock)||l.reference_stock<0))throw Error("Invalid reference stock "+key);
  pairs.add(key);
  return {retailer_id:l.retailer_id,product_id:l.product_id,stock_default:l.stock_default,reference_stock:l.reference_stock,live_stock:null,public_checkout:false,listing_status:l.listing_status,era_availability:l.era_availability??null,core_access:l.core_access,signal_lost_access:l.signal_lost_access,brand_review:l.brand_review===true};
 });
 if(new Set(listings.map(l=>l.product_id)).size!==products.length)throw Error("Unlisted Core product");
 return {schema_version:1,status:d.status,eras:d.eras,products,retailers,listings};
}
/** @param {string} jsonText */
export function buildDeadZoneInventory(jsonText){
 /** @type {DZSource} */
 const d=JSON.parse(jsonText);if(d.schemaVersion!==1||d.era!=="dead-zone")throw Error("Invalid Dead Zone catalogue");
 const ids=new Set(),localIds=new Set(),masterIds=new Set(),chainIds=new Set(),branchIds=new Set(),settlementIds=new Set();
 // Explicit allow-list: the shared package is also bundled in the player app.
 const products=d.products.map(p=>{
  if(!p.id||!p.name||ids.has(p.id)||!Number.isFinite(p.weight_oz)||p.weight_oz<0)throw Error("Invalid Dead Zone product "+p.id);
  ids.add(p.id);
  return {id:p.id,name:p.name,price_cents:null,weight_oz:p.weight_oz,package:p.package??null,availability:null,archetype:p.archetype??null,inventory_kind:p.inventory_kind,requires_gm_approval:p.requires_gm_approval===true||p.deadZoneEquipment?.gmReview===true,saleUnit:p.deadZoneEquipment?.saleUnit??null,sourceClass:p.deadZoneEquipment?.sourceClass??null,reviewStatus:p.deadZoneEquipment?.status??null,channel:p.commerceChannel?.channel??null};
 });
 const localItems=d.localItems.map(p=>{if(!p.id||!p.name||ids.has(p.id)||localIds.has(p.id))throw Error("Invalid local item "+p.id);localIds.add(p.id);return {id:p.id,name:p.name,unit:p.unit??null,saleUnit:p.deadZoneEquipment?.saleUnit??null,status:p.status,reviewStatus:p.deadZoneEquipment?.status??null,channel:p.commerceChannel?.channel??null};});
 const chains=d.chains.map(c=>{if(!c.id||chainIds.has(c.id))throw Error("Duplicate chain "+c.id);chainIds.add(c.id);return {id:c.id,name:c.name,masterInventoryId:c.masterInventoryId,foundingSettlementId:c.foundingSettlementId};});
 const inventories=d.inventories.map(m=>{if(!m.inventoryId||masterIds.has(m.inventoryId)||!chainIds.has(m.chainId))throw Error("Invalid master "+m.inventoryId);masterIds.add(m.inventoryId);const seen=new Set();const items=m.items.map(x=>{if(!ids.has(x.sku)||seen.has(x.sku))throw Error("Invalid master SKU "+x.sku);seen.add(x.sku);return {sku:x.sku,availability:x.availability,category:x.category,limitedSalvage:x.limitedSalvage};});if(new Set(m.localItemIds).size!==m.localItemIds.length||m.localItemIds.some(id=>!localIds.has(id)))throw Error("Invalid local inventory "+m.inventoryId);return {chainId:m.chainId,inventoryId:m.inventoryId,items,localItemIds:m.localItemIds};});
 const byMaster=new Map(inventories.map(m=>[m.inventoryId,m]));for(const c of chains)if(byMaster.get(c.masterInventoryId)?.chainId!==c.id)throw Error("Chain/master mismatch "+c.id);
 const settlements=d.settlements.map(s=>{if(!s.settlementId||settlementIds.has(s.settlementId))throw Error("Duplicate settlement "+s.settlementId);settlementIds.add(s.settlementId);return {regionId:s.regionId,settlementId:s.settlementId,name:s.name,branches:s.branches.map(b=>{if(!b.id||branchIds.has(b.id)||byMaster.get(b.masterInventoryId)?.chainId!==b.chainId)throw Error("Invalid branch "+b.id);branchIds.add(b.id);return {id:b.id,chainId:b.chainId,masterInventoryId:b.masterInventoryId,status:b.status};})};});
 return {schemaVersion:1,era:"dead-zone",status:d.status,baselineYear:d.baselineYear,products,localItems,chains,inventories,settlements};
}
/** @param {CompatibilityCore} core */
export function marketCompatibility(core){
 // Existing single-seller checkout API is a derived view, not another catalogue.
 // Expansion entries lack approved tax/access data and are directory-only until checkout integration.
 const retailerNames=new Map(core.retailers.map(r=>[r.id,r.name]));
 const listings=new Map(core.listings.map(l=>[JSON.stringify([retailerNames.get(l.retailer_id),l.product_id]),l]));
 const products=core.products.filter(p=>p.legacy_retailer!==null).map(p=>{
  const l=listings.get(JSON.stringify([p.legacy_retailer,p.id]));
  if(!l||l.reference_stock===null||!Number.isSafeInteger(l.reference_stock)||p.shipping_class===null||p.tax_class===null||!["parcel","heavy_parcel","freight","local_collection","controlled_collection"].includes(p.shipping_class)||!["general","medical","grocery"].includes(p.tax_class))throw Error("Unresolved existing marketplace product "+p.id);
  const kind=p.inventory_kind==="vehicle_asset"?"vehicle":p.inventory_kind;
  if(!["equipment","vehicle","animal"].includes(kind))throw Error("Unsupported existing marketplace kind "+p.id);
  return {id:p.id,name:p.name,retailer:p.legacy_retailer,priceCents:p.price_cents,weightOz:p.weight_oz,shippingClass:p.shipping_class,taxClass:p.tax_class,stock:l.reference_stock,condition:p.condition??"new",kind,availability:p.availability??"",archetype:p.archetype,department:p.department,gmApproval:p.requires_gm_approval,freightQuote:p.freight_quote_required};
 });
 return {source:"World/Equipment-and-Commerce/CORE-INVENTORY-CATALOGUE.json",schema:1,count:products.length,retailers:[...new Set(products.map(p=>p.retailer))].sort(),products};
}
/** @param {string} jsonText */
export function buildMarket(jsonText){return marketCompatibility(buildCoreInventory(jsonText));}
