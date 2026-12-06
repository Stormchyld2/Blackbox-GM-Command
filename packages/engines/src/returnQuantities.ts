import type {FinanceLedger} from "./financeLedger";
import {resolveReturnProvenance} from "./returnProvenance";
export type ReturnQuantityResult={ok:true;restock:ReadonlyMap<string,number>}|{ok:false;reason:string};
/** Legacy finance snapshots express only aggregate stock changes. Accept only
 * unambiguous whole-line dispositions; never allocate an ambiguous partial delta. */
export function reconcileReturnQuantities(before:FinanceLedger,after:FinanceLedger):ReturnQuantityResult{
 const fail=(reason:string):ReturnQuantityResult=>({ok:false,reason});
 const groups=new Map<string,{orderId:string;lineId:string;quantity:number}[]>();
 for(const order of after.commerce.orders){
  if(order.state!=="returned"||before.commerce.orders.some(o=>o.id===order.id&&o.state==="returned"))continue;
  const p=resolveReturnProvenance(before,after,order.id);
  if(!p.ok)return p;
  for(const line of order.lines){
   const quantity=p.lines.filter(x=>x.lineId===line.lineId).reduce((n,x)=>n+x.quantity,0);
   if(quantity!==line.qty)return fail("return_quantity_incomplete");
   const key=order.seller+"|"+line.productId;
   const rows=groups.get(key)??[];rows.push({orderId:order.id,lineId:line.lineId,quantity});groups.set(key,rows);
  }
 }
 const restock=new Map<string,number>();
 for(const [key,rows] of groups){
  const delta=(after.commerce.stock[key]??0)-(before.commerce.stock[key]??0);
  const total=rows.reduce((n,r)=>n+r.quantity,0);
  if(!Number.isSafeInteger(delta)||!Number.isSafeInteger(total)||delta<0||delta>total)return fail("return_stock_delta_invalid");
  if(delta!==0&&delta!==total)return fail("return_stock_delta_ambiguous");
  // Other order changes for this SKU could mask a return or fabricate its delta.
  for(const o of after.commerce.orders){
   if(!o.lines.some(l=>o.seller+"|"+l.productId===key))continue;
   const old=before.commerce.orders.find(x=>x.id===o.id);
   if(!old||old.state!==o.state&&o.state!=="returned")return fail("return_concurrent_stock_change");
  }
  for(const r of rows)restock.set(JSON.stringify([r.orderId,r.lineId]),delta===total?r.quantity:0);
 }
 return {ok:true,restock};
}
