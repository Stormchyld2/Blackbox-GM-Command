import {describe,it,expect} from "vitest";
import {inventoryDirectoryForEra,type InventoryEra} from "./inventoryDirectory";
import {emptyLedger,type Order,type Holding} from "./financeLedger";
import {emptyInventory,validateInventory} from "./inventory";
import {migrateLegacyInventory} from "./inventoryMigration";
import {reconcileAuthorizedMarketplaceTransaction} from "./inventoryMarketplaceStock";

for(const era of ["core","signal-lost","dead-zone"] as const satisfies readonly InventoryEra[]){
 describe("P4.4 "+era,()=>{
  const directory=inventoryDirectoryForEra(era);
  const offers=(directory.kind==="core"?directory.retailers().flatMap(r=>directory.offers(r.id)):directory.settlements().flatMap(s=>directory.branchesForSettlement(s.settlementId).flatMap(b=>directory.offers(b.id)))).filter(o=>!o.local&&o.weightOz!==null&&o.availability!=="U");
  const sample=offers.slice(0,12);
  it("has definitive catalogue samples",()=>expect(sample.length).toBe(12));
  for(const [i,offer] of sample.entries()){
   for(const restock of [0,1,2]){
    it("reconciles "+i+" restock "+restock,()=>{
     const campaignId="campaign-"+era;
     const order:Order={id:"order",checkoutId:"checkout",characterId:"player",seller:offer.sellerId,shippingClass:"parcel",state:"delivered",lines:[{lineId:"line",productId:offer.sku,name:offer.name,qty:2,unitCents:100}],merchandise:200,tax:0,shipping:0,total:200,method:"cash",financed:null,paid:200,refunded:0,createdCycle:0,history:[]};
     const holding:Holding={instanceId:"holding",characterId:"player",productId:offer.sku,name:offer.name,qty:2,orderId:"order",lineId:"line",agreementId:"",custody:"character"};
     const base=emptyLedger(campaignId);
     const before={...base,commerce:{...base.commerce,orders:[order],inventory:[holding]}};
     const after={...before,commerce:{...before.commerce,orders:[{...order,state:"returned" as const}],inventory:[{...holding,custody:"returned" as const}],stock:{...before.commerce.stock,[offer.sellerId+"|"+offer.sku]:restock}}};
     const seed={...emptyInventory(campaignId),revision:1,applied:[{id:"campaign-stock:initialized",fingerprint:JSON.stringify({era})}]};
     const migrated=migrateLegacyInventory(seed,[{source:"commerce",sourceId:"holding",lot:{definitionId:offer.sku,ownerId:"player",custodianId:"player",locationId:"player",unit:"each",quantity:2,condition:"usable",unitWeightOz:offer.weightOz!,carried:true,asset:false}}]);
     if(!migrated.ok)throw Error(migrated.reason);
     const inventory=migrated.ledger,snapshot=JSON.stringify(inventory);
     const dispositions=[{orderId:"order",lineId:"line",restockQuantity:restock}];
     const result=reconcileAuthorizedMarketplaceTransaction(inventory,before,after,inventory.revision,dispositions);
     expect(result.ok).toBe(true);
     if(!result.ok)throw Error(result.reason);
     expect(validateInventory(result.inventory)).toBe(true);
     expect(result.inventory.lots.filter(l=>l.ownerId===offer.sellerId).reduce((n,l)=>n+l.quantity,0)).toBe(restock);
     expect(result.inventory.lots.filter(l=>l.ownerId==="player").reduce((n,l)=>n+l.quantity,0)).toBe(0);
     expect(JSON.stringify(inventory)).toBe(snapshot);
     const reloaded=JSON.parse(JSON.stringify(result.inventory));
     expect(reconcileAuthorizedMarketplaceTransaction(reloaded,before,after,reloaded.revision,dispositions).ok).toBe(false);
     for(const patch of [{ownerId:"other"},{custodianId:"other"},{quantity:1},{reserved:1}]){
      const invalid={...inventory,lots:inventory.lots.map(l=>({...l,...patch}))};
      const original=JSON.stringify(invalid);
      expect(reconcileAuthorizedMarketplaceTransaction(invalid,before,after,invalid.revision,dispositions).ok).toBe(false);
      expect(JSON.stringify(invalid)).toBe(original);
     }
    });
   }
  }
 });
}
