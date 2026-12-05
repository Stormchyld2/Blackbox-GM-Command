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
