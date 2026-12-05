import {describe,it,expect} from "vitest";
import {bindCanonicalCatalogue,buildInventoryDirectory,type CoreCatalogue,type SupplierMasters,type SupplierBranches} from "./inventoryDirectory";
const fixture=()=>{
 const core:CoreCatalogue={schema_version:1,status:"unreleased",products:[{id:"P",name:"Hammer",price_cents:1000,weight_oz:16,package:"each",availability:"C"}],retailers:[{id:"R1",name:"One"},{id:"R2",name:"Two"}],listings:[{retailer_id:"R1",product_id:"P",stock_default:5},{retailer_id:"R2",product_id:"P",stock_default:7}]};
 const masters:SupplierMasters={schemaVersion:1,localItems:[{id:"L",name:"Grain",unit:null}],inventories:[{chainId:"C",inventoryId:"M",items:[{sku:"P",availability:"Ra",category:"Tools",limitedSalvage:true}],localItemIds:["L"]}]};
 const branches:SupplierBranches={schemaVersion:1,chains:[{id:"C",name:"Co-op",masterInventoryId:"M"}],settlements:[{regionId:"RG",settlementId:"S",name:"Town",branches:[{id:"B1",chainId:"C",masterInventoryId:"M",status:"approved"},{id:"B2",chainId:"C",masterInventoryId:"M",status:"approved"}]}]};
 return {core,masters,branches};
};
describe("canonical inventory directory",()=>{
 it("shares SKU identity across retailers without inventing stock",()=>{const {core,masters,branches}=fixture();const d=buildInventoryDirectory(core,masters,branches);expect(d.productCount).toBe(1);expect(d.coreOffers("R1")[0].sku).toBe(d.coreOffers("R2")[0].sku);expect(d.coreOffers("R1")[0].stock).toBeNull();});
 it("uses master mappings without assigning shared branch stock or Core prices",()=>{const {core,masters,branches}=fixture();const d=buildInventoryDirectory(core,masters,branches);expect(d.branchCount).toBe(2);expect(d.deadZoneOffers("B1")[0]).toMatchObject({sku:"P",sellerId:"B1",stock:null,referencePriceCents:null,limitedSalvage:true});expect(d.deadZoneOffers("B2")[0].sellerId).toBe("B2");expect(d.deadZoneOffers("B1")[1]).toMatchObject({sku:"L",unit:null,weightOz:null,local:true});expect(d.branchesForSettlement("S")).toHaveLength(2);});
 it("rejects duplicate identities and missing mappings",()=>{const {core,masters,branches}=fixture();core.products.push({...core.products[0]});expect(()=>buildInventoryDirectory(core,masters,branches)).toThrow();core.products.pop();masters.inventories[0].items[0].sku="missing";expect(()=>buildInventoryDirectory(core,masters,branches)).toThrow();});
 it("rejects incorrect chain mapping",()=>{const {core,masters,branches}=fixture();branches.settlements[0].branches[0].masterInventoryId="wrong";expect(()=>buildInventoryDirectory(core,masters,branches)).toThrow();});
 it("does not mutate source offers when returned rows are edited",()=>{const {core,masters,branches}=fixture();const d=buildInventoryDirectory(core,masters,branches);d.coreOffers("R1")[0].name="changed";expect(d.coreOffers("R1")[0].name).toBe("Hammer");});
});

describe("canonical authoring catalogue binding",()=>{
 const access={schema_version:1 as const,status:"authoring",records:[
 {retailer_id:"R1",product_id:"P",reference_stock:5,live_stock:null,public_checkout:false,listing_status:"reference_only"},
 {retailer_id:"R2",product_id:"P",reference_stock:7,live_stock:null,public_checkout:false,listing_status:"reference_only"}]};
 it("binds multiple seller offers without authorizing checkout or creating stock",()=>{
  const d=bindCanonicalCatalogue(fixture().core,access);
  expect(d.productCount).toBe(1);expect(d.listingCount).toBe(2);
  expect(d.offer("R1","P")).toMatchObject({sku:"P",referenceStock:5,stock:null,checkoutEnabled:false});
  expect(d.offer("R2","P")).toMatchObject({sku:"P",referenceStock:7,stock:null,checkoutEnabled:false});
 });
 it("rejects missing access records and unexpected checkout authorization",()=>{
  expect(()=>bindCanonicalCatalogue(fixture().core,{...access,records:access.records.slice(0,1)})).toThrow();
  expect(()=>bindCanonicalCatalogue(fixture().core,{...access,records:access.records.map(r=>({...r,public_checkout:true}))})).toThrow();
 });
});
