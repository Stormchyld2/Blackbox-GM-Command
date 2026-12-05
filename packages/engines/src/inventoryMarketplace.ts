import {applyInventoryCommand,validateInventory,availableQuantity,type InventoryLedger,type InventoryCommand,type InventoryLot} from "./inventory";
import {confirmCheckout,advanceOrder,cancelOrder,returnOrder,type Catalogue,type CheckoutRequest} from "./marketplace";
import type {FinanceLedger,OrderState,Result} from "./financeLedger";
export type MarketplaceInventoryResult={ok:true;inventory:InventoryLedger;finance:FinanceLedger;replay:boolean}|{ok:false;reason:string};
const fail=(reason:string):MarketplaceInventoryResult=>({ok:false,reason});
type Scope={campaignId:string;expectedRevision:number;gmApproved:boolean};
export type MarketplaceCheckout=Scope & {request:CheckoutRequest;releasedCatalogue:boolean;sourceLots:Record<string,string>};
export type MarketplaceOrderChange=Scope & {orderId:string;actor:string;note?:string} & ({kind:"advance";to:OrderState;locationId?:string}|{kind:"cancel"}|{kind:"return";refundCents:number;restock:boolean});
const lineLot=(orderId:string,lineId:string)=>"market:"+JSON.stringify([orderId,lineId]);
const scopeOK=(i:InventoryLedger,f:FinanceLedger,s:Scope)=>validateInventory(i)&&i.campaignId===f.campaignId&&s.campaignId===i.campaignId&&s.gmApproved===true;
function move(i:InventoryLedger,id:string,lot:InventoryLot,quantity:number,newLotId:string,ownerId:string,custodianId:string,locationId:string){
 return applyInventoryCommand(i,{kind:"transfer",id,campaignId:i.campaignId,expectedRevision:i.revision,lotId:lot.id,quantity,newLotId,destination:{ownerId,custodianId,locationId,carried:false}});
}
function result(inventory:InventoryLedger,finance:FinanceLedger,old:FinanceLedger,operation:Result):MarketplaceInventoryResult {
 if(!operation.ok)return fail(operation.error);
 // Legacy stock is not an authority for bridged orders. Preserve legacy records pending migration.
 return {ok:true,inventory,finance:{...finance,commerce:{...operation.ledger.commerce,stock:old.commerce.stock}},replay:false};
}
export function checkoutInventory(i:InventoryLedger,f:FinanceLedger,cat:Catalogue,s:MarketplaceCheckout):MarketplaceInventoryResult{
 if(!scopeOK(i,f,s)||s.releasedCatalogue!==true)return fail("scope_or_catalogue");
 const r=s.request;
 const marker="market-checkout:"+r.checkoutId;
 const fingerprint=JSON.stringify([r,s.sourceLots]);
 const prior=i.applied.find(a=>a.id===marker);
 if(prior)return prior.fingerprint===fingerprint?{ok:true,inventory:i,finance:f,replay:true}:fail("id_conflict");
 if(i.revision!==s.expectedRevision)return fail("revision");
 if(f.commerce.checkouts.includes(r.checkoutId))return fail("legacy_checkout");
 const selected=new Map<string,InventoryLot>();
 for(const line of r.cart){
  const p=cat(line.productId),lot=i.lots.find(l=>l.id===s.sourceLots[line.productId]);
  if(!p||!lot||lot.definitionId!==p.id||lot.ownerId!==p.retailer||lot.custodianId!==p.retailer||lot.condition!=="usable"||availableQuantity(lot)<line.qty)return fail("stock_or_identity");
  selected.set(p.id,lot);
 }
 const authoritative:Catalogue=id=>{const p=cat(id),lot=selected.get(id);return p&&lot?{...p,stock:availableQuantity(lot)}:undefined;};
 const op=confirmCheckout({...f,commerce:{...f.commerce,stock:{}}},authoritative,r);
 if(!op.ok)return fail(op.error);
 let next=i;
 for(const order of op.ledger.commerce.orders.filter(o=>o.checkoutId===r.checkoutId)){
  for(const line of order.lines){
   const lot=selected.get(line.productId)!;
   const id=lineLot(order.id,line.lineId);
   const m=move(next,id+":reserve",lot,line.qty,id,lot.ownerId,"order:"+order.id,"order:"+order.id);
   if(!m.ok||m.replay)return fail(m.ok?"id_conflict":m.reason);
   next=m.ledger;
  }
 }
 next={...next,applied:[...next.applied,{id:marker,fingerprint}]};
 return result(next,op.ledger,f,op);
}
export function changeInventoryOrder(i:InventoryLedger,f:FinanceLedger,s:MarketplaceOrderChange):MarketplaceInventoryResult{
 if(!scopeOK(i,f,s))return fail("scope");
 const order=f.commerce.orders.find(o=>o.id===s.orderId);
 if(!order||!i.applied.some(a=>a.id==="market-checkout:"+order.checkoutId))return fail("legacy_or_missing_order");
 const marker="market-order:"+JSON.stringify([order.id,s.kind,s.kind==="advance"?s.to:""]);
 const fingerprint=JSON.stringify([s.kind,s.actor,s.note,s.kind==="advance"?[s.to,s.locationId]:s.kind==="return"?[s.refundCents,s.restock]:null]);
 const prior=i.applied.find(a=>a.id===marker);
 if(prior)return prior.fingerprint===fingerprint?{ok:true,inventory:i,finance:f,replay:true}:fail("id_conflict");
 if(i.revision!==s.expectedRevision)return fail("revision");
 const op=s.kind==="advance"?advanceOrder(f,s):s.kind==="cancel"?cancelOrder(f,s):returnOrder(f,{...s,note:s.note??""});
 if(!op.ok)return fail(op.error);
 if(op.ledger===f)return fail("untracked_transition");
 let next=i;
 const fulfillment=s.kind==="advance"&&(s.to==="delivered"||s.to==="collected");
 if(fulfillment||s.kind==="cancel"||s.kind==="return"){
  for(const line of order.lines){
   const root=lineLot(order.id,line.lineId);
   const delivered=order.state==="delivered"||order.state==="collected";
   const source=next.lots.find(l=>l.id===(delivered?root+":delivered":root));
   if(!source||source.quantity!==line.qty||source.reserved!==0||source.definitionId!==line.productId||source.custodianId!==(delivered?order.characterId:"order:"+order.id))return fail("missing_or_encumbered_goods");
   const seller=order.seller;
   const destination=fulfillment?order.characterId:seller;
   const location=fulfillment?(s.kind==="advance"?s.locationId:""):s.kind==="return"&&!s.restock?"returns:"+seller:seller;
   if(!location)return fail("location_required");
   const m=move(next,root+":"+s.kind,source,line.qty,root+(fulfillment?":delivered":":returned"),destination,s.kind==="return"&&!s.restock?"returns:"+seller:destination,location);
   if(!m.ok||m.replay)return fail(m.ok?"id_conflict":m.reason);
   next=m.ledger;
  }
 }
 if(next.revision===i.revision){if(!Number.isSafeInteger(i.revision+1))return fail("revision");next={...next,revision:i.revision+1};}
 next={...next,applied:[...next.applied,{id:marker,fingerprint}]};
 return result(next,op.ledger,f,op);
}
