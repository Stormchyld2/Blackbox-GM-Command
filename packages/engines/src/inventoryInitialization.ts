import {coreInventory,deadZoneInventory} from "@blackbox/rules";
import {validateInventory,type InventoryLedger,type InventoryLot} from "./inventory";
import {resolveDeadZoneSaleUnit,deadZoneLocalAliases,canonicalDeadZoneSku} from "./deadZoneSaleUnits";
import type {InventoryEra} from "./inventoryDirectory";

export interface StockPolicy {common:number;restricted:number;rare:number;unknown:number;asset:number;finite:number;local:number;referencePercent:number}
/** Proposed, configurable playtest targets; never canonical item statistics or access permission. */
export const defaultStockPolicy=(era:InventoryEra):StockPolicy=>era==="core"
 ?{common:12,restricted:12,rare:2,unknown:6,asset:1,finite:1,local:6,referencePercent:100}
 :era==="signal-lost"?{common:6,restricted:6,rare:1,unknown:3,asset:1,finite:1,local:3,referencePercent:50}
 :{common:4,restricted:4,rare:1,unknown:2,asset:1,finite:1,local:4,referencePercent:100};
export interface StockInitialization {era:InventoryEra; initialized:number; preserved:number; unresolved:number; day:number;policy:StockPolicy}
export type StockInitializationResult={ok:true;ledger:InventoryLedger;summary:StockInitialization}|{ok:false;reason:string};
const marker="campaign-stock:initialized";
export const stockInitialized=(ledger:InventoryLedger)=>ledger.applied.some(a=>a.id===marker);
export function stockTarget(policy:StockPolicy,availability:string|null,reference:number|null,asset:boolean,finite=false,local=false):number{
 if(availability==="U")return 0;
 if(reference!==null)return Math.floor(reference*policy.referencePercent/100);
 if(finite)return policy.finite;
 if(asset)return policy.asset;
 if(local)return policy.local;
 return availability==="C"?policy.common:availability==="R"?policy.restricted:availability==="Ra"?policy.rare:policy.unknown;
}
/** All seller scopes initialized in a single pure atomic batch. No legacy catalogue dependency.
 * Existing display-name custody keys are recognized as aliases; new lots use canonical IDs.
 * Unknown local mass/units and specified lots are not materialized as physical inventory.
 * Stock is not checkout authorization. */
export function initializeCampaignStock(ledger:InventoryLedger,era:InventoryEra,day:number,policy:StockPolicy=defaultStockPolicy(era)):StockInitializationResult {
 if(!validateInventory(ledger)||!Number.isSafeInteger(day)||day<1||!["core","signal-lost","dead-zone"].includes(era)||Object.keys(defaultStockPolicy(era)).some(k=>{const n=policy[k as keyof StockPolicy];return !Number.isSafeInteger(n)||n<0||n>10000;} )||policy.referencePercent>100)return {ok:false,reason:"invalid_initialization"};
 if(stockInitialized(ledger))return {ok:false,reason:"already_initialized"};
 const lots:InventoryLot[]=[...ledger.lots],applied=[...ledger.applied];
 const key=(seller:string,sku:string)=>JSON.stringify([seller,sku]);
 const existing=new Set(lots.map(l=>key(l.ownerId,l.definitionId)));
 const ids=new Set(lots.map(l=>l.id)),receipts=new Set(applied.map(a=>a.id));
 let initialized=0,preserved=0,unresolved=0;
 function seed(seller:string,alias:string,sku:string,weight:number|null,unit:string,asset:boolean,quantity:number){
  if(existing.has(key(seller,sku))||existing.has(key(alias,sku))){preserved++;return;}
  if(weight===null||!Number.isFinite(weight)||weight<0||!unit){unresolved++;return;}
  const id="campaign-stock:"+encodeURIComponent(seller)+":"+encodeURIComponent(sku);
  if(ids.has(id)||receipts.has(id))throw Error("stock_identity_conflict");
  const lot:InventoryLot={id,definitionId:sku,ownerId:seller,custodianId:seller,locationId:seller,unit,quantity,reserved:0,condition:"usable",unitWeightOz:weight,carried:false,asset};
  lots.push(lot);ids.add(id);existing.add(key(seller,sku));
  applied.push({id,fingerprint:JSON.stringify(["seed",lot])});receipts.add(id);initialized++;
 }
 try{
  if(era==="dead-zone"){
   const products=new Map(deadZoneInventory.products.map(p=>[p.id,p]));
   const inventories=new Map(deadZoneInventory.inventories.map(m=>[m.inventoryId,m]));
   const locals=new Map(deadZoneInventory.localItems.map(p=>[p.id,p]));
   const aliases=deadZoneLocalAliases;
   for(const settlement of deadZoneInventory.settlements)for(const branch of settlement.branches){
    const master=inventories.get(branch.masterInventoryId);if(!master)throw Error("missing_master");
    for(const item of master.items){
     const p=products.get(item.sku);if(!p)throw Error("missing_product");
     const asset=p.inventory_kind!=="equipment";
     seed(branch.id,branch.id,p.id,p.weight_oz,"each",asset,stockTarget(policy,item.availability,null,asset,item.limitedSalvage||p.sourceClass==="finite_salvage_or_exceptional"));
    }
    const seen=new Set<string>();
    for(const sourceId of master.localItemIds){
     const sku=aliases.get(sourceId)??sourceId;
     if(seen.has(sku))continue;seen.add(sku);
     const p=locals.get(sku);if(!p)throw Error("missing_local_item");
     if(existing.has(key(branch.id,sourceId))||existing.has(key(branch.id,sku))||[...aliases].some(([a,c])=>c===sku&&existing.has(key(branch.id,a)))){preserved++;continue;}
     if(!p.saleUnit){unresolved++;continue;}
     const unit=resolveDeadZoneSaleUnit(p.saleUnit);
     seed(branch.id,branch.id,sku,unit.weightOz,unit.label,false,policy.local);
    }
   }
  }else{
   const products=new Map(coreInventory.products.map(p=>[p.id,p]));
   const retailers=new Map(coreInventory.retailers.map(r=>[r.id,r.name]));
   for(const offer of coreInventory.listings){
    const p=products.get(offer.product_id),alias=retailers.get(offer.retailer_id);if(!p||!alias)throw Error("missing_offer_identity");
    const availability=offer.era_availability?.split("/")[era==="core"?0:1]??null;
    const asset=p.inventory_kind!=="equipment";
    seed(offer.retailer_id,alias,p.id,p.weight_oz,"each",asset,stockTarget(policy,availability,offer.reference_stock,asset));
   }
  }
  const summary={era,initialized,preserved,unresolved,day,policy:{...policy}};
  const next={...ledger,revision:ledger.revision+1,lots,applied:[...applied,{id:marker,fingerprint:JSON.stringify(summary)}]};
  return validateInventory(next)?{ok:true,ledger:next,summary}:{ok:false,reason:"invalid_result"};
 }catch(e){return {ok:false,reason:e instanceof Error?e.message:"initialization_failed"};}
}

/** Immutable catalogue-derived templates shared across campaigns; mutable ledgers are never cached. */
const stockTemplateCache=new Map<string,InventoryLedger>();
function stockTemplate(era:InventoryEra,day:number,policy:StockPolicy):InventoryLedger{
 const key=JSON.stringify([era,day,policy]);
 const cached=stockTemplateCache.get(key);if(cached)return cached;
 const result=initializeCampaignStock({schemaVersion:1,campaignId:"__catalogue_template__",revision:0,lots:[],applied:[]},era,day,policy);
 if(!result.ok)throw Error(result.reason);
 if(stockTemplateCache.size>=12)stockTemplateCache.delete(stockTemplateCache.keys().next().value!);
 stockTemplateCache.set(key,result.ledger);return result.ledger;
}

/** Supply affects incoming stock only, never existing shelf stock or reservations. */
export type SupplyCondition="normal"|"shortage"|"outage";
export function signalLostRestockQuantity(target:number,onHand:number,condition:SupplyCondition,shortagePercent:number):number {
 if(![target,onHand,shortagePercent].every(n=>Number.isSafeInteger(n)&&n>=0)||shortagePercent>100||!["normal","shortage","outage"].includes(condition))throw Error("invalid_supply_policy");
 const deficit=Math.max(0,target-onHand);
 return condition==="outage"?0:condition==="shortage"?Math.floor(deficit*shortagePercent/100):deficit;
}

export interface SignalLostSupplyOverride {sellerId:string;sku:string;condition:SupplyCondition;shortagePercent:number}
export interface SignalLostRestockReport {sellerId:string;sku:string;condition:SupplyCondition;target:number;onHand:number;received:number}
export type SignalLostWeeklyResult={ok:true;ledger:InventoryLedger;replay:boolean;report:SignalLostRestockReport[]}|{ok:false;reason:string};
/** Host invokes on campaign week boundary and persists the returned ledger atomically.
 * Overrides are campaign-scoped inputs; no wall-clock dependency or shelf-stock removal. */
export function replenishSignalLostWeek(ledger:InventoryLedger,week:number,overrides:readonly SignalLostSupplyOverride[]=[],policy?:StockPolicy):SignalLostWeeklyResult {
 return replenishCoreFamilyWeek(ledger,"signal-lost",week,overrides,policy);
}
/** Core has normal weekly supply unless the GM explicitly overrides it. */
export function replenishCoreWeek(ledger:InventoryLedger,week:number,overrides:readonly SignalLostSupplyOverride[]=[],policy?:StockPolicy):SignalLostWeeklyResult{
 return replenishCoreFamilyWeek(ledger,"core",week,overrides,policy);
}
function replenishCoreFamilyWeek(ledger:InventoryLedger,era:"core"|"signal-lost",week:number,overrides:readonly SignalLostSupplyOverride[],policy?:StockPolicy):SignalLostWeeklyResult {
 const fail=(reason:string):SignalLostWeeklyResult=>({ok:false,reason});
 if(!validateInventory(ledger)||!Number.isSafeInteger(week)||week<1)return fail("invalid_week");
 const initialization=ledger.applied.find(a=>a.id===marker);
 if(!initialization)return fail("not_initialized");
 try {
  const init=JSON.parse(initialization.fingerprint) as StockInitialization;
  if(init.era!==era)return fail("wrong_era");
  const id=era+":weekly:"+week;
  const previous=ledger.applied.find(a=>a.id===id);
  if(previous)return {ok:true,ledger,replay:true,report:JSON.parse(previous.fingerprint)};
  if(ledger.applied.some(a=>a.id.startsWith(era+":weekly:")&&Number(a.id.split(":").pop())>week))return fail("stale_week");
  const key=(seller:string,sku:string)=>JSON.stringify([seller,sku]);
  const rules=new Map<string,SignalLostSupplyOverride>();
  const offers=new Map(coreInventory.listings.map(o=>[key(o.retailer_id,o.product_id),o]));
  for(const o of overrides){
   const k=key(o.sellerId,o.sku);
   if(rules.has(k)||!offers.has(k))return fail("invalid_override");
   signalLostRestockQuantity(0,0,o.condition,o.shortagePercent);rules.set(k,o);
  }
  const baseline={ok:true as const,ledger:stockTemplate(era,init.day,policy??init.policy)};
  const lots=[...ledger.lots],report:SignalLostRestockReport[]=[];
  const aliases=new Map(coreInventory.retailers.map(r=>[r.id,r.name]));
  for(const template of baseline.ledger.lots){
   const seller=template.ownerId,sku=template.definitionId,k=key(seller,sku);
   const rule=rules.get(k),condition=rule?.condition??"normal";
   const matching=lots.filter(l=>l.definitionId===sku&&(l.ownerId===seller||l.ownerId===aliases.get(seller))&&l.custodianId===l.ownerId&&l.locationId===l.ownerId&&!l.carried&&l.condition==="usable");
   if(matching.some(l=>l.quantity>0&&(l.unit!==template.unit||l.unitWeightOz!==template.unitWeightOz||l.asset!==template.asset)))return fail("stock_metadata_conflict");
   const onHand=matching.reduce((n,l)=>n+l.quantity,0);
   const received=signalLostRestockQuantity(template.quantity,onHand,condition,rule?.shortagePercent??100);
   if(received){
    const lotId=id+":"+encodeURIComponent(seller)+":"+encodeURIComponent(sku);
    if(lots.some(l=>l.id===lotId))return fail("stock_identity_conflict");
    lots.push({...template,id:lotId,quantity:received});
   }
   if(condition!=="normal")report.push({sellerId:seller,sku,condition,target:template.quantity,onHand,received});
  }
  const next={...ledger,revision:ledger.revision+1,lots,applied:[...ledger.applied,{id,fingerprint:JSON.stringify(report)}]};
  return validateInventory(next)?{ok:true,ledger:next,replay:false,report}:fail("invalid_result");
 }catch(e){return fail(e instanceof Error?e.message:"weekly_restock_failed");}
}

/** Explicit campaign configuration; no implicit canonical disruption rates. */
export interface SignalLostDisruptionPolicy {seed:string;shortageBasisPoints:number;outageBasisPoints:number;shortagePercent:number;shortageWeeks?:number;outageWeeks?:number}
function disruptionRoll(parts:readonly (string|number)[]):number{
 let h=2166136261;
 for(const c of JSON.stringify(parts)){h=Math.imul(h^c.charCodeAt(0),16777619);}
 h^=h>>>16;h=Math.imul(h,0x85ebca6b);h^=h>>>13;h=Math.imul(h,0xc2b2ae35);h^=h>>>16;
 return (h>>>0)%10000;
}
export function generateSignalLostDisruptions(campaignId:string,week:number,policy:SignalLostDisruptionPolicy):SignalLostSupplyOverride[]{
 if(!campaignId.trim()||!Number.isSafeInteger(week)||week<1||!policy.seed.trim()||
 ![policy.shortageBasisPoints,policy.outageBasisPoints,policy.shortagePercent].every(n=>Number.isSafeInteger(n)&&n>=0)||
 policy.shortageBasisPoints+policy.outageBasisPoints>10000||policy.shortagePercent>100)throw Error("invalid_disruption_policy");
 const shortageWeeks=policy.shortageWeeks??1,outageWeeks=policy.outageWeeks??1;
 if(![shortageWeeks,outageWeeks].every(n=>Number.isSafeInteger(n)&&n>=1&&n<=52))throw Error("invalid_disruption_duration");
 const result:SignalLostSupplyOverride[]=[];
 for(const offer of coreInventory.listings){
  if(offer.era_availability?.split("/")[1]==="U")continue;
  let condition:SupplyCondition="normal";
  // Reconstruct active windows from deterministic starts; outage takes precedence.
  for(let start=Math.max(1,week-Math.max(shortageWeeks,outageWeeks)+1);start<=week;start++){
   const roll=disruptionRoll([campaignId,policy.seed,start,offer.retailer_id,offer.product_id]);
   if(roll<policy.outageBasisPoints&&week-start<outageWeeks){condition="outage";break;}
   if(roll>=policy.outageBasisPoints&&roll<policy.outageBasisPoints+policy.shortageBasisPoints&&week-start<shortageWeeks)condition="shortage";
  }
  if(condition!=="normal")result.push({sellerId:offer.retailer_id,sku:offer.product_id,condition,shortagePercent:condition==="outage"?0:policy.shortagePercent});
 }
 return result;
}
/** GM overrides win, including explicit normal supply. Existing weekly receipts remain authoritative. */
export function replenishAutomatedSignalLostWeek(ledger:InventoryLedger,week:number,disruption:SignalLostDisruptionPolicy,overrides:readonly SignalLostSupplyOverride[]=[],stockPolicy?:StockPolicy):SignalLostWeeklyResult{
 try{
  const key=(o:SignalLostSupplyOverride)=>JSON.stringify([o.sellerId,o.sku]);
  if(new Set(overrides.map(key)).size!==overrides.length)return {ok:false,reason:"invalid_override"};
  const generated=generateSignalLostDisruptions(ledger.campaignId,week,disruption);
  const combined=new Map(generated.map(o=>[key(o),o]));
  for(const o of overrides)combined.set(key(o),o);
  const saved=ledger.applied.find(a=>a.id===marker);
  const policy=stockPolicy??(saved?JSON.parse(saved.fingerprint).policy:undefined);
  return replenishSignalLostWeek(ledger,week,[...combined.values()],policy);
 }catch(e){return {ok:false,reason:e instanceof Error?e.message:"disruption_failed"};}
}

/** Immutable catalogue classification index; campaign stock remains exclusively in each ledger. */
const deadZoneClassificationIndex=new Map<string,"renewable"|"finite"|"unavailable"|"unknown">();
{
 const masters=new Map(deadZoneInventory.inventories.map(m=>[m.inventoryId,m]));
 const products=new Map(deadZoneInventory.products.map(p=>[p.id,p]));
 const locals=new Map(deadZoneInventory.localItems.map(p=>[p.id,p]));
 for(const settlement of deadZoneInventory.settlements)for(const branch of settlement.branches){
  const master=masters.get(branch.masterInventoryId);if(!master)throw Error("missing_master");
  for(const item of master.items){
   const p=products.get(item.sku);if(!p)throw Error("missing_product");
   deadZoneClassificationIndex.set(JSON.stringify([branch.id,item.sku]),item.availability==="U"?"unavailable":item.limitedSalvage||p.sourceClass==="finite_salvage_or_exceptional"?"finite":p.weight_oz===null?"unknown":"renewable");
  }
  for(const source of master.localItemIds){
   const sku=canonicalDeadZoneSku(source),p=locals.get(sku);if(!p)throw Error("missing_local_item");
   deadZoneClassificationIndex.set(JSON.stringify([branch.id,sku]),p.saleUnit&&resolveDeadZoneSaleUnit(p.saleUnit).weightOz!==null?"renewable":"unknown");
  }
 }
}
/** Static catalogue lookup is O(1); mutable campaign inventory is never cached here. */
export function deadZoneReplenishmentClass(sellerId:string,sku:string):"renewable"|"finite"|"unavailable"|"unknown"{
 return deadZoneClassificationIndex.get(JSON.stringify([sellerId,canonicalDeadZoneSku(sku)]))??"unknown";
}

/** Branch-local weekly replenishment. Finite, unavailable and unresolved offers never auto-refill. */
export function replenishDeadZoneWeek(ledger:InventoryLedger,week:number,overrides:readonly SignalLostSupplyOverride[]=[],policy?:StockPolicy):SignalLostWeeklyResult{
 const fail=(reason:string):SignalLostWeeklyResult=>({ok:false,reason});
 if(!validateInventory(ledger)||!Number.isSafeInteger(week)||week<1)return fail("invalid_week");
 const saved=ledger.applied.find(a=>a.id===marker);
 if(!saved)return fail("not_initialized");
 try{
  const init=JSON.parse(saved.fingerprint) as StockInitialization;
  if(init.era!=="dead-zone")return fail("wrong_era");
  const id="dead-zone:weekly:"+week;
  const previous=ledger.applied.find(a=>a.id===id);
  if(previous)return {ok:true,ledger,replay:true,report:JSON.parse(previous.fingerprint)};
  if(ledger.applied.some(a=>a.id.startsWith("dead-zone:weekly:")&&Number(a.id.split(":").pop())>week))return fail("stale_week");
  const baseline={ok:true as const,ledger:stockTemplate("dead-zone",init.day,policy??init.policy)};
  const aliases=deadZoneLocalAliases;
  const key=(seller:string,sku:string)=>JSON.stringify([seller,aliases.get(sku)??sku]);
  const templates=new Map(baseline.ledger.lots.map(l=>[key(l.ownerId,l.definitionId),l]));
  const rules=new Map<string,SignalLostSupplyOverride>();
  for(const o of overrides){
   const k=key(o.sellerId,o.sku);
   if(rules.has(k)||!templates.has(k)||deadZoneReplenishmentClass(o.sellerId,o.sku)!=="renewable")return fail("invalid_override");
   signalLostRestockQuantity(0,0,o.condition,o.shortagePercent);rules.set(k,o);
  }
  const totals=new Map<string,number>();
  for(const l of ledger.lots){
   if(l.ownerId!==l.custodianId||l.locationId!==l.ownerId||l.carried||l.condition!=="usable")continue;
   const k=key(l.ownerId,l.definitionId);
   const t=templates.get(k);
   if(!t)continue;
   if(l.unit!==t.unit||l.unitWeightOz!==t.unitWeightOz||l.asset!==t.asset)return fail("stock_unit_conflict");
   totals.set(k,(totals.get(k)??0)+l.quantity);
  }
  const lots=[...ledger.lots],ids=new Set(lots.map(l=>l.id)),report:SignalLostRestockReport[]=[];
  for(const [k,t] of templates){
   if(deadZoneReplenishmentClass(t.ownerId,t.definitionId)!=="renewable")continue;
   const rule=rules.get(k),condition=rule?.condition??"normal",onHand=totals.get(k)??0;
   const received=signalLostRestockQuantity(t.quantity,onHand,condition,rule?.shortagePercent??100);
   if(received){
    const lotId=id+":"+encodeURIComponent(t.ownerId)+":"+encodeURIComponent(t.definitionId);
    if(ids.has(lotId))return fail("stock_identity_conflict");
    lots.push({...t,id:lotId,quantity:received});ids.add(lotId);
   }
   if(condition!=="normal")report.push({sellerId:t.ownerId,sku:t.definitionId,condition,target:t.quantity,onHand,received});
  }
  const next={...ledger,revision:ledger.revision+1,lots,applied:[...ledger.applied,{id,fingerprint:JSON.stringify(report)}]};
  return validateInventory(next)?{ok:true,ledger:next,replay:false,report}:fail("invalid_result");
 }catch(e){return fail(e instanceof Error?e.message:"weekly_restock_failed");}
}

/** Deterministic branch-specific supply events; only renewable physical offers participate. */
export type DeadZoneDisruptionPolicy=SignalLostDisruptionPolicy;
export function generateDeadZoneDisruptions(campaignId:string,week:number,policy:DeadZoneDisruptionPolicy):SignalLostSupplyOverride[]{
 if(!campaignId.trim()||!Number.isSafeInteger(week)||week<1||!policy.seed.trim()||
 ![policy.shortageBasisPoints,policy.outageBasisPoints,policy.shortagePercent].every(n=>Number.isSafeInteger(n)&&n>=0)||
 policy.shortageBasisPoints+policy.outageBasisPoints>10000||policy.shortagePercent>100)throw Error("invalid_disruption_policy");
 const shortageWeeks=policy.shortageWeeks??1,outageWeeks=policy.outageWeeks??1;
 if(![shortageWeeks,outageWeeks].every(n=>Number.isSafeInteger(n)&&n>=1&&n<=52))throw Error("invalid_disruption_duration");
 const aliases=deadZoneLocalAliases;
 const masters=new Map(deadZoneInventory.inventories.map(m=>[m.inventoryId,m]));
 const result:SignalLostSupplyOverride[]=[];
 for(const settlement of deadZoneInventory.settlements)for(const branch of settlement.branches){
  const master=masters.get(branch.masterInventoryId);if(!master)throw Error("missing_master");
  const skus=new Set([...master.items.map(i=>i.sku),...master.localItemIds.map(s=>aliases.get(s)??s)]);
  for(const sku of skus){
   if(deadZoneReplenishmentClass(branch.id,sku)!=="renewable")continue;
   let condition:SupplyCondition="normal";
   for(let offset=Math.min(week-1,Math.max(shortageWeeks,outageWeeks)-1);offset>=0;offset--){
    const roll=disruptionRoll(["dead-zone",campaignId,policy.seed,week-offset,branch.id,sku]);
    if(roll<policy.outageBasisPoints&&offset<outageWeeks){condition="outage";break;}
    if(roll>=policy.outageBasisPoints&&roll<policy.outageBasisPoints+policy.shortageBasisPoints&&offset<shortageWeeks)condition="shortage";
   }
   if(condition!=="normal")result.push({sellerId:branch.id,sku,condition,shortagePercent:condition==="outage"?0:policy.shortagePercent});
  }
 }
 return result;
}
/** Explicit GM overrides take precedence, including canonical aliases and normal supply. */
export function replenishAutomatedDeadZoneWeek(ledger:InventoryLedger,week:number,disruption:DeadZoneDisruptionPolicy,overrides:readonly SignalLostSupplyOverride[]=[],stockPolicy?:StockPolicy):SignalLostWeeklyResult{
 try{
  const aliases=deadZoneLocalAliases;
  const key=(o:SignalLostSupplyOverride)=>JSON.stringify([o.sellerId,aliases.get(o.sku)??o.sku]);
  if(new Set(overrides.map(key)).size!==overrides.length)return {ok:false,reason:"invalid_override"};
  const generated=generateDeadZoneDisruptions(ledger.campaignId,week,disruption);
  const combined=new Map(generated.map(o=>[key(o),o]));
  for(const o of overrides)combined.set(key(o),o);
  return replenishDeadZoneWeek(ledger,week,[...combined.values()],stockPolicy);
 }catch(e){return {ok:false,reason:e instanceof Error?e.message:"disruption_failed"};}
}

/** Catalogue reconciliation is read-only: unresolved mass is not a zero-weight physical lot. */
export interface DeadZoneStockReconciliation {
 sellerId:string;sku:string;sourceIds:string[];classification:ReturnType<typeof deadZoneReplenishmentClass>;
 saleUnit:string|null;weightOz:number|null;requiresMeasurement:boolean;
}
export function reconcileDeadZoneStockCatalogue():DeadZoneStockReconciliation[]{
 const aliases=deadZoneLocalAliases;
 const masters=new Map(deadZoneInventory.inventories.map(m=>[m.inventoryId,m]));
 const products=new Map(deadZoneInventory.products.map(p=>[p.id,p]));
 const locals=new Map(deadZoneInventory.localItems.map(p=>[p.id,p]));
 const rows:DeadZoneStockReconciliation[]=[];
 for(const settlement of deadZoneInventory.settlements)for(const branch of settlement.branches){
  const master=masters.get(branch.masterInventoryId);if(!master)throw Error("missing_master");
  for(const item of master.items){
   const p=products.get(item.sku);if(!p)throw Error("missing_product");
   rows.push({sellerId:branch.id,sku:p.id,sourceIds:[p.id],classification:deadZoneReplenishmentClass(branch.id,p.id),saleUnit:"each",weightOz:p.weight_oz,requiresMeasurement:p.weight_oz===null});
  }
  const groups=new Map<string,string[]>();
  for(const source of master.localItemIds){
   const sku=aliases.get(source)??source;
   const ids=groups.get(sku)??[];if(!ids.includes(source))ids.push(source);groups.set(sku,ids);
  }
  for(const [sku,sourceIds] of groups){
   const p=locals.get(sku);if(!p)throw Error("missing_local_item");
   const unit=p.saleUnit?resolveDeadZoneSaleUnit(p.saleUnit):null;
   const weightOz=unit?.weightOz??null;
   rows.push({sellerId:branch.id,sku,sourceIds,classification:deadZoneReplenishmentClass(branch.id,sku),saleUnit:p.saleUnit??null,weightOz,requiresMeasurement:weightOz===null});
  }
 }
 return rows;
}
