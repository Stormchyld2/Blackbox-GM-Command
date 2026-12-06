import {canonicalDeadZoneSku} from "./deadZoneSaleUnits";
import {inventoryDirectoryForEra,merchandiseEligibilityForOffer,type InventoryEra} from "./inventoryDirectory";

export interface MerchandiseRequest {
 campaignId:string; era:InventoryEra; characterId:string; sellerId:string; sku:string;
 quantity:number; orderId:string; lineId:string;
}
export interface MerchandiseDecision extends MerchandiseRequest {
 decision:"approved"|"denied"; gmActorId:string;
}
export type MerchandiseGate="eligible"|"approval_required"|"denied"|"unavailable"|"unresolved"|"invalid_request";
const keys=["campaignId","era","characterId","sellerId","sku","quantity","orderId","lineId"] as const;
function valid(r:MerchandiseRequest):boolean{
 return ["core","signal-lost","dead-zone"].includes(r.era)&&Number.isSafeInteger(r.quantity)&&r.quantity>0&&
 keys.filter(k=>k!=="quantity").every(k=>typeof r[k]==="string"&&String(r[k]).trim().length>0);
}
const matches=(a:MerchandiseRequest,b:MerchandiseRequest)=>keys.every(k=>a[k]===b[k]);
/** Called only by the authoritative host with its authenticated GM actor.
 * Never accept a player-supplied decision or actor identity as trusted input.
 * Decisions bind to one immutable order line; persistence and atomic consumption
 * belong to the transaction boundary, not this pure eligibility evaluator.
 */
export function recordMerchandiseDecision(request:MerchandiseRequest,decision:"approved"|"denied",trustedGmActorId:string):MerchandiseDecision{
 if(!valid(request)||!trustedGmActorId.trim()||!["approved","denied"].includes(decision))throw Error("invalid_merchandise_decision");
 return {...request,decision,gmActorId:trustedGmActorId};
}
export function evaluateMerchandiseAuthorization(request:MerchandiseRequest,trustedDecisions:readonly MerchandiseDecision[]=[]):MerchandiseGate{
 if(!valid(request)||request.era==="dead-zone"&&canonicalDeadZoneSku(request.sku)!==request.sku)return "invalid_request";
 let eligibility;
 try{eligibility=merchandiseEligibilityForOffer(inventoryDirectoryForEra(request.era).offer(request.sellerId,request.sku));}
 catch{return "unresolved";}
 if(eligibility==="unavailable"||eligibility==="unresolved")return eligibility;
 const matching=trustedDecisions.filter(d=>matches(d,request));
 if(matching.some(d=>d.decision==="denied"))return "denied";
 if(eligibility==="ordinary")return "eligible";
 return matching.some(d=>d.decision==="approved"&&typeof d.gmActorId==="string"&&d.gmActorId.trim())?"eligible":"approval_required";
}

import {validateInventory,type InventoryLedger} from "./inventory";
const decisionPrefix="merchandise-decision:";
const decisionId=(r:MerchandiseRequest)=>decisionPrefix+encodeURIComponent(r.orderId)+":"+encodeURIComponent(r.lineId);
export function persistedMerchandiseDecisions(ledger:InventoryLedger):MerchandiseDecision[]{
 if(!validateInventory(ledger))throw Error("invalid_inventory");
 return ledger.applied.filter(a=>a.id.startsWith(decisionPrefix)).map(a=>{
  const d=JSON.parse(a.fingerprint) as MerchandiseDecision;
  if(!valid(d)||d.campaignId!==ledger.campaignId||decisionId(d)!==a.id||!["approved","denied"].includes(d.decision)||typeof d.gmActorId!=="string"||!d.gmActorId.trim())throw Error("invalid_persisted_decision");
  return d;
 });
}
/** Host-only transition; actor identity must come from the trusted GM session. */
export function persistMerchandiseDecision(ledger:InventoryLedger,request:MerchandiseRequest,decision:"approved"|"denied",trustedGmActorId:string,expectedRevision:number):
 {ok:true;ledger:InventoryLedger;replay:boolean}|{ok:false;reason:string}{
 try{
  if(!validateInventory(ledger)||request.campaignId!==ledger.campaignId)return {ok:false,reason:"scope"};
  const marker=ledger.applied.find(a=>a.id==="campaign-stock:initialized");
  if(!marker||JSON.parse(marker.fingerprint).era!==request.era)return {ok:false,reason:"campaign_era_mismatch"};
  const d=recordMerchandiseDecision(request,decision,trustedGmActorId),id=decisionId(request),fingerprint=JSON.stringify(d);
  const prior=ledger.applied.find(a=>a.id===id);
  if(prior)return prior.fingerprint===fingerprint?{ok:true,ledger,replay:true}:{ok:false,reason:"decision_conflict"};
  if(ledger.applied.some(a=>a.id==="merchandise-authorization:"+encodeURIComponent(request.orderId)+":"+encodeURIComponent(request.lineId)))return {ok:false,reason:"authorization_already_consumed"};
  if(expectedRevision!==ledger.revision||!Number.isSafeInteger(ledger.revision+1))return {ok:false,reason:"revision"};
  if(evaluateMerchandiseAuthorization(request)!=="approval_required")return {ok:false,reason:"not_restricted"};
  return {ok:true,replay:false,ledger:{...ledger,revision:ledger.revision+1,applied:[...ledger.applied,{id,fingerprint}]}};
 }catch{return {ok:false,reason:"invalid_merchandise_decision"};}
}
