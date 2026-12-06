import {canonicalDeadZoneSku,resolveDeadZoneSaleUnit,deadZoneLocalAliases} from "./deadZoneSaleUnits";
import {describe,it,expect} from "vitest";
import {buildCoreDirectory,buildDeadZoneDirectory,inventoryDirectoryForEra,type CoreCatalogue,type DeadZoneCatalogue} from "./inventoryDirectory";
import {coreInventory,deadZoneInventory,inventoryCatalogueForEra,market} from "@blackbox/rules";
const fixture=()=>{
 const product={id:"P",name:"Hammer",price_cents:1000,weight_oz:16,package:"each",availability:"C/R/Ra"};
 const listing=(id:string,stock:number)=>({retailer_id:id,product_id:"P",stock_default:stock,reference_stock:stock,live_stock:null,public_checkout:false,era_availability:"C/R/Ra",listing_status:"reference_only"});
 const core:CoreCatalogue={schema_version:1,status:"unreleased",products:[product],retailers:[{id:"R1",name:"One"},{id:"R2",name:"Two"}],listings:[listing("R1",5),listing("R2",7)]};
 const dz:DeadZoneCatalogue={schemaVersion:1,era:"dead-zone",status:"reference",products:[{...product,id:"D",name:"Salvaged hammer",price_cents:null,availability:null}],localItems:[{id:"L",name:"Grain",unit:null}],inventories:[{chainId:"C",inventoryId:"M",items:[{sku:"D",availability:"Ra",category:"Tools",limitedSalvage:true}],localItemIds:["L"]}],chains:[{id:"C",name:"Co-op",masterInventoryId:"M"}],settlements:[{regionId:"RG",settlementId:"S",name:"Town",branches:[{id:"B1",chainId:"C",masterInventoryId:"M",status:"approved"},{id:"B2",chainId:"C",masterInventoryId:"M",status:"approved"}]}]};
 return {core,dz};
};
describe("two definitive inventory catalogues",()=>{
 it("shares SKU identity across retailers with separate offers and no invented stock",()=>{const {core}=fixture();const d=buildCoreDirectory(core,"core");expect(d.productCount).toBe(1);expect(d.listingCount).toBe(2);expect(d.offer("R1","P")).toMatchObject({sku:"P",availability:"C",referenceStock:5,stock:null,checkoutEnabled:false});expect(d.offer("R2","P")).toMatchObject({sku:"P",referenceStock:7,stock:null,checkoutEnabled:false});});
 it("uses the same Core catalogue for Signal Lost with its own availability",()=>{const {core}=fixture();expect(buildCoreDirectory(core,"signal-lost").offer("R1","P")?.availability).toBe("R");});
 it("resolves Dead Zone independently with no Core prices or stock",()=>{const {dz}=fixture();const d=buildDeadZoneDirectory(dz);expect(d.branchCount).toBe(2);expect(d.product("P")).toBeUndefined();expect(d.offers("B1")[0]).toMatchObject({sku:"D",sellerId:"B1",stock:null,referencePriceCents:null,limitedSalvage:true});expect(d.offers("B2")[0].sellerId).toBe("B2");expect(d.offers("B1")[1]).toMatchObject({sku:"L",unit:null,weightOz:null,local:true});expect(d.branchesForSettlement("S")).toHaveLength(2);});
 it("rejects duplicates, missing mappings and unexpected checkout flags",()=>{const {core,dz}=fixture();core.products.push({...core.products[0]});expect(()=>buildCoreDirectory(core,"core")).toThrow();core.products.pop();core.listings[0].public_checkout=true;expect(()=>buildCoreDirectory(core,"core")).toThrow();dz.inventories[0].items[0].sku="P";expect(()=>buildDeadZoneDirectory(dz)).toThrow();});
 it("rejects incorrect branch mappings",()=>{const {dz}=fixture();dz.settlements[0].branches[0].masterInventoryId="wrong";expect(()=>buildDeadZoneDirectory(dz)).toThrow();});
 it("does not mutate source offers",()=>{const {core}=fixture();const d=buildCoreDirectory(core,"core");d.offers("R1")[0].name="changed";expect(d.offers("R1")[0].name).toBe("Hammer");});
 it("routes the actual offline catalogues by era",()=>{
  expect(inventoryCatalogueForEra("core")).toBe(coreInventory);expect(inventoryCatalogueForEra("signal-lost")).toBe(coreInventory);expect(inventoryCatalogueForEra("dead-zone")).toBe(deadZoneInventory);
  expect(inventoryDirectoryForEra("core")).toMatchObject({kind:"core",productCount:2274,listingCount:2360,retailerCount:16});
  expect(inventoryDirectoryForEra("signal-lost")).toMatchObject({kind:"core",era:"signal-lost",productCount:2274});
  expect(inventoryDirectoryForEra("dead-zone")).toMatchObject({kind:"dead-zone",productCount:631,localItemCount:176,settlementCount:78,branchCount:283});
  expect(market.source).toBe(coreInventory.source);
  expect(market.products.every(p=>coreInventory.products.some(c=>c.id===p.id&&c.weight_oz===p.weightOz))).toBe(true);
  expect(deadZoneInventory).not.toHaveProperty("proprietorIdentities");expect(deadZoneInventory).not.toHaveProperty("supplierOperations");
 });
});

import {merchandiseEligibilityForOffer,classifyMerchandiseAvailability} from "./inventoryDirectory";
describe("P3.1 definitive eligibility",()=>{
 it("preserves every Core and Signal Lost listing access and approval flag",()=>{
  const products=new Map(coreInventory.products.map(p=>[p.id,p]));
  for(const era of ["core","signal-lost"] as const){
   const directory=buildCoreDirectory(coreInventory as unknown as CoreCatalogue,era);
   for(const l of coreInventory.listings){
    const o=directory.offer(l.retailer_id,l.product_id)!;
    const p=products.get(l.product_id)!;
    expect(o.requiresGmApproval).toBe(p.requires_gm_approval);
    expect(o.accessCondition).toBe(era==="core"?l.core_access:l.signal_lost_access);
    const status=classifyMerchandiseAvailability(o.availability);
    expect(merchandiseEligibilityForOffer(o)).toBe(status==="unavailable"||status==="unresolved"?status:p.requires_gm_approval?"restricted":status);
    expect(o.checkoutEnabled).toBe(false);
   }
  }
 });
 it("preserves Dead Zone approval flags and classifies every distribution channel",()=>{
  const directory=buildDeadZoneDirectory(deadZoneInventory as unknown as DeadZoneCatalogue);
  const products=new Map(deadZoneInventory.products.map(p=>[p.id,p]));
  for(const s of deadZoneInventory.settlements)for(const b of s.branches)for(const o of directory.offers(b.id)){
   const eligibility=merchandiseEligibilityForOffer(o);
   if(o.local)expect(eligibility).toBe(o.channel==="local_trade"?"ordinary":o.channel==="specialist_trade"||o.channel==="repair_salvage"?"restricted":"unresolved");
   else{
    expect(o.requiresGmApproval).toBe(products.get(o.sku)?.requires_gm_approval);
    expect(eligibility).toBe(o.availability==="U"?"unavailable":"restricted");
   }
   expect(o.checkoutEnabled).toBe(false);
  }
 });
 it("fails closed on unknown codes and prioritizes unavailable",()=>{
  expect(classifyMerchandiseAvailability("unexpected")).toBe("unresolved");
  expect(merchandiseEligibilityForOffer(undefined)).toBe("unresolved");
  const o=buildCoreDirectory(fixture().core,"core").offer("R1","P")!;
  expect(merchandiseEligibilityForOffer({...o,availability:"U",requiresGmApproval:true})).toBe("unavailable");
  expect(merchandiseEligibilityForOffer({...o,channel:"unexpected"})).toBe("unresolved");
 });
});

describe("A2 canonical directory audit",()=>{
 it("preserves all Core and Signal Lost source offer metadata",()=>{
  const products=new Map(coreInventory.products.map(p=>[p.id,p]));
  for(const era of ["core","signal-lost"] as const){
   const d=buildCoreDirectory(coreInventory as unknown as CoreCatalogue,era);
   for(const l of coreInventory.listings){
    const p=products.get(l.product_id)!;
    expect(d.offer(l.retailer_id,p.id)).toMatchObject({sku:p.id,name:p.name,weightOz:p.weight_oz,unit:p.package,referencePriceCents:p.price_cents,referenceStock:l.reference_stock,availability:l.era_availability?.split("/")[era==="core"?0:1]??null,stock:null,checkoutEnabled:false});
   }
  }
 });
 it("preserves every Dead Zone branch distribution and local sale unit",()=>{
  const d=buildDeadZoneDirectory(deadZoneInventory as unknown as DeadZoneCatalogue);
  const masters=new Map(deadZoneInventory.inventories.map(m=>[m.inventoryId,m]));
  const products=new Map(deadZoneInventory.products.map(p=>[p.id,p]));
  const locals=new Map(deadZoneInventory.localItems.map(p=>[p.id,p]));
  for(const s of deadZoneInventory.settlements)for(const b of s.branches){
   const m=masters.get(b.masterInventoryId)!;
   const offers=d.offers(b.id);
   expect(offers.map(o=>o.sku).sort()).toEqual([...m.items.map(i=>i.sku),...new Set(m.localItemIds.map(canonicalDeadZoneSku))].sort());
   for(const o of offers){
    if(o.local){const p=locals.get(o.sku)!;expect(o.unit).toBe(p.saleUnit??p.unit);expect(o.channel).toBe(p.channel);expect(o.weightOz).toBe(p.saleUnit?resolveDeadZoneSaleUnit(p.saleUnit).weightOz:null);}
    else{const p=products.get(o.sku)!,i=m.items.find(i=>i.sku===o.sku)!;expect(o).toMatchObject({weightOz:p.weight_oz,unit:p.package,availability:i.availability,limitedSalvage:i.limitedSalvage,channel:p.channel,requiresGmApproval:p.requires_gm_approval});}
    expect(o.referencePriceCents).toBeNull();expect(o.stock).toBeNull();expect(o.checkoutEnabled).toBe(false);
   }
  }
 });
});

it("A3 resolves historical aliases without duplicate physical offers",()=>{
 const d=buildDeadZoneDirectory(deadZoneInventory as unknown as DeadZoneCatalogue);
 const masters=new Map(deadZoneInventory.inventories.map(m=>[m.inventoryId,m]));
 for(const s of deadZoneInventory.settlements)for(const b of s.branches){
  const m=masters.get(b.masterInventoryId)!;
  for(const [alias,canonical] of deadZoneLocalAliases){
   if(!m.localItemIds.some(id=>canonicalDeadZoneSku(id)===canonical))continue;
   expect(d.offer(b.id,alias)).toEqual(d.offer(b.id,canonical));
   expect(d.offers(b.id).filter(o=>o.sku===canonical)).toHaveLength(1);
   expect(d.offers(b.id).some(o=>o.sku===alias)).toBe(false);
  }
 }
});
