import {reconcileCommerceInventory} from "./inventoryCommerceBridge";
import {reconcileReturnQuantities,type ReturnDisposition} from "./returnQuantities";
import {resolveReturnProvenance} from "./returnProvenance";
import {applyInventoryCommand,availableQuantity,validateInventory,type InventoryLedger,type InventoryCommand} from "./inventory";
import {evaluateMerchandiseAuthorization,persistedMerchandiseDecisions,type MerchandiseDecision} from "./merchandiseAuthorization";
import type {InventoryEra} from "./inventoryDirectory";
import type {FinanceLedger,Order} from "./financeLedger";

type Result={ok:true;ledger:InventoryLedger}|{ok:false;reason:string};
const prefix=(o:Order)=>"market-reservation:"+encodeURIComponent(o.id)+":";
const openStates=new Set(["reserved","paid","processing","dispatched"]);
/** Only explicit seller-owned usable stock is eligible; catalogue defaults are not stock.
 * Each reservation is isolated in a dedicated lot so cancellation cannot release another order's goods.
 * Legacy orders predating this bridge remain on their original fulfilment path.
 */
export function reconcileMarketplaceStock(inventory:InventoryLedger,before:FinanceLedger,after:FinanceLedger,authorization?:{era:InventoryEra;decisions:readonly MerchandiseDecision[]},dispositions?:readonly ReturnDisposition[]):Result{
 const fail=(reason:string):Result=>({ok:false,reason});
 if(!validateInventory(inventory)||inventory.campaignId!==before.campaignId||inventory.campaignId!==after.campaignId)return fail("scope");
 const marker=inventory.applied.find(a=>a.id==="campaign-stock:initialized");
 let era:InventoryEra|undefined;
 if(marker){
  try{const value=JSON.parse(marker.fingerprint).era;if(!["core","signal-lost","dead-zone"].includes(value))return fail("invalid_campaign_era");era=value;}
  catch{return fail("invalid_campaign_era");}
 }
 if(authorization&&era&&authorization.era!==era)return fail("campaign_era_mismatch");
 era=era??authorization?.era;
 for(const order of after.commerce.orders){
  if(order.state!=="returned"||before.commerce.orders.some(o=>o.id===order.id&&o.state==="returned"))continue;
  if(inventory.applied.some(a=>a.id==="return-completed:inventoryMarketplaceStock:"+encodeURIComponent(order.id)))return fail("return_already_processed");
  const provenance=resolveReturnProvenance(before,after,order.id);
  if(!provenance.ok)return fail(provenance.reason);
 }
 const quantities=reconcileReturnQuantities(before,after,dispositions);
 if(!quantities.ok)return fail(quantities.reason);
 let next=inventory;
 const apply=(cmd:InventoryCommand)=>{const r=applyInventoryCommand(next,cmd);if(!r.ok)throw Error(r.reason);next=r.ledger;};
 const base=(id:string)=>({id,campaignId:next.campaignId,expectedRevision:next.revision});
 try{
  const decisions=persistedMerchandiseDecisions(inventory);
  if(authorization?.decisions.length)return fail("transient_authorization_not_supported");
  const priorIds=new Set(before.commerce.orders.map(o=>o.id));
  if(new Set(after.commerce.orders.map(o=>o.id)).size!==after.commerce.orders.length)return fail("duplicate_order");
  for(const o of after.commerce.orders){
   const p=prefix(o);
   if(!priorIds.has(o.id)){
    if(!openStates.has(o.state)||!o.lines.length)return fail("invalid_new_order");
    if(new Set(o.lines.map(l=>l.lineId)).size!==o.lines.length)return fail("duplicate_order_line");
    for(const line of o.lines){
     if(!Number.isSafeInteger(line.qty)||line.qty<1)return fail("invalid_order_quantity");
     if(era){
      const request={campaignId:inventory.campaignId,era,characterId:o.characterId,sellerId:o.seller,sku:line.productId,quantity:line.qty,orderId:o.id,lineId:line.lineId};
      const gate=evaluateMerchandiseAuthorization(request,decisions);
      if(gate!=="eligible")return fail("merchandise_"+gate+":"+line.productId);
      const receiptId="merchandise-authorization:"+encodeURIComponent(o.id)+":"+encodeURIComponent(line.lineId);
      if(next.applied.some(a=>a.id===receiptId))return fail("authorization_already_consumed");
      next={...next,revision:next.revision+1,applied:[...next.applied,{id:receiptId,fingerprint:JSON.stringify({request,decision:decisions.find(d=>d.orderId===o.id&&d.lineId===line.lineId)??null})}]};
     }
     let remaining=line.qty, index=0;
     const candidates=next.lots.filter(l=>l.definitionId===line.productId&&l.ownerId===o.seller&&l.custodianId===o.seller&&!l.carried&&l.condition==="usable"&&!l.id.startsWith("market-reservation:")&&availableQuantity(l)>0).sort((a,b)=>a.id.localeCompare(b.id));
     for(const stock of candidates){
      const quantity=Math.min(remaining,availableQuantity(stock));
      if(!quantity)continue;
      const id=p+encodeURIComponent(line.lineId)+":"+index++;
      apply({...base(id+":allocate"),kind:"transfer",lotId:stock.id,quantity,newLotId:id,destination:{ownerId:stock.ownerId,custodianId:stock.custodianId,locationId:stock.locationId,carried:false}});
      apply({...base(id+":reserve"),kind:"reserve",lotId:id,quantity});
      remaining-=quantity;if(!remaining)break;
     }
     if(remaining)return fail("insufficient_campaign_stock:"+line.productId);
    }
    continue;
   }
   const previous=before.commerce.orders.find(x=>x.id===o.id)!;
   if(era&&(previous.characterId!==o.characterId||previous.seller!==o.seller||JSON.stringify(previous.lines)!==JSON.stringify(o.lines)))return fail("order_identity_changed");
   if(previous.state===o.state)continue;
   const lots=next.lots.filter(l=>l.id.startsWith(p)&&l.reserved>0);
   if(!lots.length){
    if(o.state==="returned"&&!["delivered","collected"].includes(previous.state)&&era)return fail("return_missing_reservation");
    continue;
   }
   if(o.state==="returned"&&before.commerce.inventory.some(h=>h.orderId===o.id))return fail("return_conflicting_physical_sources");
   if(o.state==="returned"&&lots.some(l=>l.ownerId!==o.seller||l.custodianId!==o.seller||l.carried))return fail("return_reservation_custody");
   if(!["cancelled","returned","failed","delivered","collected"].includes(o.state))continue;
   // A failed delivery remains held until GM resolution; do not silently restock.
   if(o.state==="failed")continue;
   if(o.state==="returned"){
    for(const line of o.lines){
     const linked=lots.filter(l=>l.id.startsWith(p+encodeURIComponent(line.lineId)+":")&&l.definitionId===line.productId);
     if(linked.reduce((n,l)=>n+l.reserved,0)!==line.qty)return fail("return_reservation_quantity");
    }
   }
   const remainingRestock=new Map(quantities.restock);
   for(const lot of lots){
    const quantity=lot.reserved;
    apply({...base(lot.id+":release"),kind:"release",lotId:lot.id,quantity});
    const line=o.lines.find(l=>lot.id.startsWith(p+encodeURIComponent(l.lineId)+":"));
    if(o.state==="returned"&&(!line||line.productId!==lot.definitionId))return fail("return_reservation_identity");
    const key=JSON.stringify([o.id,line?.lineId]);
    const restored=o.state==="returned"&&lot.condition==="usable"?Math.min(quantity,remainingRestock.get(key)??0):0;
    if(o.state==="returned"){
     if(restored){apply({...base(lot.id+":return"),kind:"transfer",lotId:lot.id,quantity:restored,newLotId:"market-released:"+lot.id,destination:{ownerId:lot.ownerId,custodianId:lot.custodianId,locationId:lot.locationId,carried:false}});remainingRestock.set(key,(remainingRestock.get(key)??0)-restored);}
     if(quantity>restored)apply({...base(lot.id+":fulfil"),kind:"consume",lotId:lot.id,quantity:quantity-restored});
     continue;
    }
    if(o.state==="delivered"||o.state==="collected"){
     apply({...base(lot.id+":fulfil"),kind:"consume",lotId:lot.id,quantity});
    }else{
     // Move back to a normal seller stock lot, eligible for subsequent orders.
     apply({...base(lot.id+":cancel"),kind:"transfer",lotId:lot.id,quantity,newLotId:"market-released:"+lot.id,destination:{ownerId:lot.ownerId,custodianId:lot.custodianId,locationId:lot.locationId,carried:false}});
    }
   }
   if(o.state==="returned"){
    if(o.lines.some(l=>(remainingRestock.get(JSON.stringify([o.id,l.lineId]))??0)>0))return fail("returned_stock_not_usable");
    next={...next,revision:next.revision+1,applied:[...next.applied,{id:"return-completed:inventoryMarketplaceStock:"+encodeURIComponent(o.id),fingerprint:JSON.stringify(o.lines)}]};
   }
  }
  return {ok:true,ledger:next};
 }catch(e){return fail(e instanceof Error?e.message:"marketplace_stock_failed");}
}

/** Authoritative engine boundary. Host must persist the returned pair in one
 * compare-and-swap transaction; never publish the candidate finance ledger alone.
 */
export function reconcileAuthorizedMarketplaceTransaction(inventory:InventoryLedger,before:FinanceLedger,candidate:FinanceLedger,expectedRevision:number,dispositions?:readonly ReturnDisposition[]):
 {ok:true;inventory:InventoryLedger;finance:FinanceLedger}|{ok:false;reason:string}{
 if(inventory.revision!==expectedRevision)return {ok:false,reason:"revision"};
 if(!inventory.applied.some(a=>a.id==="campaign-stock:initialized"))return {ok:false,reason:"campaign_era_required"};
 const result=reconcileMarketplaceStock(inventory,before,candidate,undefined,dispositions);
 if(!result.ok)return result;
 const custody=reconcileCommerceInventory(result.ledger,before,candidate,dispositions);
 if(!custody.ok)return custody;
 return {ok:true,inventory:custody.ledger,finance:candidate};
}
