import {describe,it,expect} from "vitest";
import {inventoryDirectoryForEra,merchandiseEligibilityForOffer,type InventoryEra} from "./inventoryDirectory";
import {emptyLedger,type Order,type Holding} from "./financeLedger";
import {emptyInventory,validateInventory,applyInventoryCommand} from "./inventory";
import {migrateLegacyInventory} from "./inventoryMigration";
import {reconcileAuthorizedMarketplaceTransaction} from "./inventoryMarketplaceStock";

import {persistMerchandiseDecision} from "./merchandiseAuthorization";

for(const era of ["core","signal-lost","dead-zone"] as const satisfies readonly InventoryEra[]){
 describe("P4.4 "+era,()=>{
  const directory=inventoryDirectoryForEra(era);
  const offers=(directory.kind==="core"?directory.retailers().flatMap(r=>directory.offers(r.id)):directory.settlements().flatMap(s=>directory.branchesForSettlement(s.settlementId).flatMap(b=>directory.offers(b.id)))).filter(o=>!o.local&&o.weightOz!==null&&o.availability!=="U");
  const finite=offers.find(o=>o.limitedSalvage);
  const sample=finite?[finite,...offers.filter(o=>o!==finite).slice(0,11)]:offers.slice(0,12);
  it("completes authorized reservation, delivery and return without creating stock",()=>{
   const offer=offers.find(o=>["ordinary","restricted"].includes(merchandiseEligibilityForOffer(o)));
   if(!offer)throw Error("No eligible catalogue offer");
   const campaignId="lifecycle-"+era, seller=offer.sellerId, sku=offer.sku;
   const base=emptyLedger(campaignId);
   const order:Order={id:"order",checkoutId:"checkout",characterId:"player",seller,shippingClass:"parcel",state:"reserved",lines:[{lineId:"line",productId:sku,name:offer.name,qty:2,unitCents:100}],merchandise:200,tax:0,shipping:0,total:200,method:"cash",financed:null,paid:0,refunded:0,createdCycle:0,history:[]};
   const holding:Holding={instanceId:"holding",characterId:"player",productId:sku,name:offer.name,qty:2,orderId:"order",lineId:"line",agreementId:"",custody:"character"};
   const seed={...emptyInventory(campaignId),revision:1,applied:[{id:"campaign-stock:initialized",fingerprint:JSON.stringify({era})}]};
   const received=applyInventoryCommand(seed,{kind:"receive",id:"initial",campaignId,expectedRevision:1,lot:{id:"stock",definitionId:sku,ownerId:seller,custodianId:seller,locationId:seller,unit:"each",quantity:2,reserved:0,condition:"usable",unitWeightOz:offer.weightOz!,carried:false,asset:false}});
   if(!received.ok)throw Error(received.reason);
   let inventory=received.ledger;
   if(merchandiseEligibilityForOffer(offer)==="restricted"){
    const decision=persistMerchandiseDecision(inventory,{campaignId,era,characterId:"player",sellerId:seller,sku,quantity:2,orderId:"order",lineId:"line"},"approved","gm",inventory.revision);
    if(!decision.ok)throw Error(decision.reason);
    inventory=decision.ledger;
   }
   const reserved={...base,commerce:{...base.commerce,orders:[order]}};
   const purchase=reconcileAuthorizedMarketplaceTransaction(inventory,base,reserved,inventory.revision);
   if(!purchase.ok)throw Error(purchase.reason);
   const delivered={...reserved,commerce:{...reserved.commerce,orders:[{...order,state:"delivered" as const}],inventory:[holding]}};
   const delivery=reconcileAuthorizedMarketplaceTransaction(purchase.inventory,reserved,delivered,purchase.inventory.revision);
   if(!delivery.ok)throw Error(delivery.reason);
   expect(delivery.inventory.lots.reduce((n,l)=>n+l.quantity,0)).toBe(2);
   expect(delivery.inventory.lots.filter(l=>l.ownerId==="player").reduce((n,l)=>n+l.quantity,0)).toBe(2);
   const returned={...delivered,commerce:{...delivered.commerce,orders:[{...order,state:"returned" as const}],inventory:[{...holding,custody:"returned" as const}],stock:{[seller+"|"+sku]:2}}};
   const result=reconcileAuthorizedMarketplaceTransaction(delivery.inventory,delivered,returned,delivery.inventory.revision);
   if(!result.ok)throw Error(result.reason);
   expect(result.inventory.lots.reduce((n,l)=>n+l.quantity,0)).toBe(2);
   expect(result.inventory.lots.filter(l=>l.ownerId===seller).reduce((n,l)=>n+l.quantity,0)).toBe(2);
  });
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
     for(const condition of ["degraded","unusable"] as const){
      const damaged={...inventory,lots:inventory.lots.map(l=>({...l,condition}))};
      expect(reconcileAuthorizedMarketplaceTransaction(damaged,before,after,damaged.revision,dispositions).ok).toBe(restock===0);
     }
     for(const l of result.inventory.lots.filter(l=>l.ownerId===offer.sellerId&&l.quantity>0)){
      expect(l.unitWeightOz).toBe(offer.weightOz);
      expect(l.unit).toBe("each");
      expect(l.custodianId).toBe(offer.sellerId);
      expect(l.carried).toBe(false);
     }
     expect(result.inventory.lots.reduce((n,l)=>n+l.quantity,0)).toBe(restock);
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
