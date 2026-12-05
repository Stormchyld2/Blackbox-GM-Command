import {coreInventory, market} from "@blackbox/rules";
import {applyInventoryCommand,validateInventory,type InventoryLedger} from "./inventory";
import {inventoryDirectoryForEra,type InventoryEra} from "./inventoryDirectory";

export interface StockInitialization {era:InventoryEra; initialized:number; preserved:number; unresolved:number; day:number}
export type StockInitializationResult={ok:true;ledger:InventoryLedger;summary:StockInitialization}|{ok:false;reason:string};
const marker="campaign-stock:initialized";
export const stockInitialized=(ledger:InventoryLedger)=>ledger.applied.some(a=>a.id===marker);
/** Seed only established legacy playtest checkout offers with known reference quantities.
 * The consolidated authoring catalogues are not released. Unknown and unreleased offers
 * remain unresolved, not unlimited stock. Seller names are the existing checkout custody
 * keys; map canonical retailer IDs explicitly, never create parallel ID-owned stock.
 * A zero-quantity lot or historical reservation counts as existing stock.
 */
export function initializeCampaignStock(ledger:InventoryLedger,era:InventoryEra,day:number):StockInitializationResult {
 if(!validateInventory(ledger)||!Number.isSafeInteger(day)||day<1)return {ok:false,reason:"invalid_initialization"};
 if(stockInitialized(ledger))return {ok:false,reason:"already_initialized"};

 let next=ledger,initialized=0,preserved=0,unresolved=0;
 const retailers=new Map(coreInventory.retailers.map(r=>[r.id,r.name]));
 const products=new Map(market.products.map(p=>[p.id,p]));
 const directory=inventoryDirectoryForEra(era);
 if(directory.kind==="dead-zone"){
  for(const settlement of directory.settlements())for(const branch of directory.branchesForSettlement(settlement.settlementId))for(const offer of directory.offers(branch.id)){
   if(next.lots.some(l=>l.ownerId===branch.id&&l.definitionId===offer.sku))preserved++;else unresolved++;
  }
 }else for(const offer of coreInventory.listings){
  const p=products.get(offer.product_id),seller=retailers.get(offer.retailer_id);
  if(!p||seller!==p.retailer||offer.reference_stock===null){unresolved++;continue;}
  if(next.lots.some(l=>l.definitionId===p.id&&(l.ownerId===seller||l.ownerId===offer.retailer_id))){preserved++;continue;}
  if(era==="signal-lost"){unresolved++;continue;} // surviving access and quantities are not established
  const id="campaign-stock:"+encodeURIComponent(offer.retailer_id)+":"+encodeURIComponent(p.id);
  if(offer.reference_stock===0){preserved++;continue;}
  const result=applyInventoryCommand(next,{kind:"receive",id,campaignId:next.campaignId,expectedRevision:next.revision,lot:{id,definitionId:p.id,ownerId:seller,custodianId:seller,locationId:seller,unit:"each",quantity:offer.reference_stock,reserved:0,condition:"usable",unitWeightOz:p.weightOz,carried:false,asset:p.kind!=="equipment"}});
  if(!result.ok)return result;
  next=result.ledger;initialized++;
 }
 // Durable campaign-wide receipt, even if all offers already existed. No synthetic item.
 const summary={era,initialized,preserved,unresolved,day};
 next={...next,revision:next.revision+1,applied:[...next.applied,{id:marker,fingerprint:JSON.stringify(summary)}]};
 return validateInventory(next)?{ok:true,ledger:next,summary}:{ok:false,reason:"invalid_result"};
}
