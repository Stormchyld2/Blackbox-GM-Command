import {describe,it,expect} from "vitest";
import {emptyInventory} from "./inventory";
import {emptyLedger,blankProfile} from "./financeLedger";
import {checkoutInventory,changeInventoryOrder,type MarketplaceCheckout,type MarketplaceInventoryResult} from "./inventoryMarketplace";
import type {Product} from "./marketplace";
const product:Product={id:"SKU",name:"Test item",retailer:"shop",priceCents:100,weightOz:16,shippingClass:"local_collection",taxClass:"general",stock:99,kind:"equipment",gmApproval:false,freightQuote:false};
const cat=(id:string)=>id===product.id?product:undefined;
function setup(){
 const i=emptyInventory("c"),f=emptyLedger("c");f.profiles.pc=blankProfile("pc",{cash:1000});
 i.lots=[{id:"stock",definitionId:"SKU",ownerId:"shop",custodianId:"shop",locationId:"shop",unit:"each",quantity:3,reserved:0,condition:"usable",unitWeightOz:16,carried:false,asset:false}];
 const cmd:MarketplaceCheckout={campaignId:"c",expectedRevision:0,gmApproved:true,releasedCatalogue:true,sourceLots:{SKU:"stock"},request:{checkoutId:"buy",characterId:"pc",cart:[{productId:"SKU",qty:2}],method:"cash",actor:"gm",era:"core"}};
 return {i,f,cmd};
}
function ok(r:MarketplaceInventoryResult){if(!r.ok)throw Error(r.reason);return r;}
const scope=(revision:number)=>({campaignId:"c",expectedRevision:revision,gmApproved:true,orderId:"buy-1",actor:"gm"});
describe("authoritative marketplace inventory",()=>{
 it("uses real stock not catalogue defaults, charges once and reserves physical goods",()=>{const {i,f,cmd}=setup();const a=ok(checkoutInventory(i,f,cat,cmd));expect(a.finance.profiles.pc.cash).toBe(800);expect(a.inventory.lots.map(l=>l.quantity)).toEqual([1,2]);expect(a.inventory.lots[1].custodianId).toBe("order:buy-1");expect(a.finance.commerce.stock).toEqual({});expect(checkoutInventory(a.inventory,a.finance,cat,cmd)).toMatchObject({ok:true,replay:true});expect(i.lots[0].quantity).toBe(3);});
 it("rejects unpublished catalogue, insufficient real stock and insufficient cash",()=>{const {i,f,cmd}=setup();expect(checkoutInventory(i,f,cat,{...cmd,releasedCatalogue:false}).ok).toBe(false);expect(checkoutInventory(i,f,cat,{...cmd,request:{...cmd.request,cart:[{productId:"SKU",qty:4}]}}).ok).toBe(false);f.profiles.pc.cash=0;expect(checkoutInventory(i,f,cat,cmd).ok).toBe(false);expect(i.revision).toBe(0);});
 it("collects exactly once, then returns intact goods with refund",()=>{const {i,f,cmd}=setup();const a=ok(checkoutInventory(i,f,cat,cmd));const collect={...scope(a.inventory.revision),kind:"advance" as const,to:"collected" as const,locationId:"home"};const b=ok(changeInventoryOrder(a.inventory,a.finance,collect));expect(b.inventory.lots.at(-1)).toMatchObject({ownerId:"pc",quantity:2,locationId:"home"});expect(changeInventoryOrder(b.inventory,b.finance,collect)).toMatchObject({ok:true,replay:true});const c=ok(changeInventoryOrder(b.inventory,b.finance,{...scope(b.inventory.revision),kind:"return",refundCents:200,restock:false,note:"damaged packaging"}));expect(c.finance.profiles.pc.cash).toBe(1000);expect(c.inventory.lots.at(-1)).toMatchObject({custodianId:"returns:shop",quantity:2});});
 it("cancels and restores stock without granting character holdings",()=>{const {i,f,cmd}=setup();const a=ok(checkoutInventory(i,f,cat,cmd));const b=ok(changeInventoryOrder(a.inventory,a.finance,{...scope(a.inventory.revision),kind:"cancel"}));expect(b.finance.profiles.pc.cash).toBe(1000);expect(b.inventory.lots.filter(l=>l.custodianId==="shop").reduce((n,l)=>n+l.quantity,0)).toBe(3);expect(b.finance.commerce.inventory).toHaveLength(0);});
});
