import type {FinanceLedger,Order,Holding} from "./financeLedger";
export interface ReturnProvenance {campaignId:string;orderId:string;lineId:string;characterId:string;sellerId:string;sku:string;quantity:number;holdingId:string|null}
type Result={ok:true;lines:ReturnProvenance[]}|{ok:false;reason:string};
/** Resolve original order and holding identity; never infer provenance from aggregate stock. */
export function resolveReturnProvenance(before:FinanceLedger,after:FinanceLedger,orderId:string):Result{
 const fail=(reason:string):Result=>({ok:false,reason});
 if(before.campaignId!==after.campaignId)return fail("scope");
 const originals=before.commerce.orders.filter(o=>o.id===orderId),successors=after.commerce.orders.filter(o=>o.id===orderId);
 if(originals.length!==1||successors.length!==1)return fail("return_order_identity");
 const original=originals[0],next=successors[0];
 if(!["reserved","paid","processing","dispatched","failed","delivered","collected"].includes(original.state)||next.state!=="returned")return fail("return_state");
 if(original.characterId!==next.characterId||original.seller!==next.seller||original.checkoutId!==next.checkoutId||JSON.stringify(original.lines)!==JSON.stringify(next.lines))return fail("return_order_changed");
 if(!original.lines.length||new Set(original.lines.map(l=>l.lineId)).size!==original.lines.length)return fail("return_line_identity");
 const holdings=before.commerce.inventory.filter(h=>h.orderId===orderId);
 const successorsHoldings=after.commerce.inventory.filter(h=>h.orderId===orderId);
 if(new Set(holdings.map(h=>h.instanceId)).size!==holdings.length||new Set(successorsHoldings.map(h=>h.instanceId)).size!==successorsHoldings.length)return fail("return_holding_identity");
 const lines:ReturnProvenance[]=[];
 const row=(line:Order["lines"][number],quantity:number,holdingId:string|null):ReturnProvenance=>({campaignId:before.campaignId,orderId,lineId:line.lineId,characterId:original.characterId,sellerId:original.seller,sku:line.productId,quantity,holdingId});
 for(const h of holdings){
  const line=original.lines.find(l=>l.lineId===h.lineId);
  const successor=successorsHoldings.find(x=>x.instanceId===h.instanceId);
  if(h.custody!=="character"||successor?.custody!=="returned")return fail("return_custody_transition");
  if(!line||h.productId!==line.productId||h.characterId!==original.characterId||!successor||!sameHolding(h,successor))return fail("return_holding_changed");
 }
 if(successorsHoldings.some(h=>!holdings.some(x=>x.instanceId===h.instanceId)))return fail("return_new_holding");
 for(const line of original.lines){
  if(!Number.isSafeInteger(line.qty)||line.qty<1)return fail("return_line_quantity");
  const linked=holdings.filter(h=>h.lineId===line.lineId);
  if(linked.some(h=>!Number.isSafeInteger(h.qty)||h.qty<1)||linked.reduce((n,h)=>n+h.qty,0)>line.qty)return fail("return_holding_quantity");
  if(linked.length){
   for(const h of linked)lines.push(row(line,h.qty,h.instanceId));
  }else{
   if(["delivered","collected"].includes(original.state))return fail("return_missing_holding");
   lines.push(row(line,line.qty,null));
  }
 }
 return {ok:true,lines};
}
function sameHolding(a:Holding,b:Holding):boolean{
 return a.instanceId===b.instanceId&&a.orderId===b.orderId&&a.lineId===b.lineId&&a.characterId===b.characterId&&a.productId===b.productId&&a.qty===b.qty&&a.agreementId===b.agreementId;
}
