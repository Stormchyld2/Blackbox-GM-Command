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
 if(!valid(request))return "invalid_request";
 let eligibility;
 try{eligibility=merchandiseEligibilityForOffer(inventoryDirectoryForEra(request.era).offer(request.sellerId,request.sku));}
 catch{return "unresolved";}
 if(eligibility==="unavailable"||eligibility==="unresolved")return eligibility;
 const matching=trustedDecisions.filter(d=>matches(d,request));
 if(matching.some(d=>d.decision==="denied"))return "denied";
 if(eligibility==="ordinary")return "eligible";
 return matching.some(d=>d.decision==="approved"&&typeof d.gmActorId==="string"&&d.gmActorId.trim())?"eligible":"approval_required";
}
