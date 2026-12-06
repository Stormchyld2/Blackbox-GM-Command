import {validateInventory,type InventoryLedger} from "./inventory";
import {replenishCoreWeek,replenishAutomatedSignalLostWeek,replenishAutomatedDeadZoneWeek,type SignalLostDisruptionPolicy,type SignalLostSupplyOverride,type SignalLostRestockReport} from "./inventoryInitialization";
import type {InventoryEra} from "./inventoryDirectory";
export interface WeeklyStockExceptions {week:number;shortages:number;outages:number;sellers:{sellerId:string;shortages:number;outages:number;items:SignalLostRestockReport[]}[]}
export function consolidateStockExceptions(week:number,report:readonly SignalLostRestockReport[]):WeeklyStockExceptions{
 const sellers=new Map<string,WeeklyStockExceptions["sellers"][number]>();
 for(const row of report){
  if(row.condition==="normal")continue;
  const seller=sellers.get(row.sellerId)??{sellerId:row.sellerId,shortages:0,outages:0,items:[]};
  if(row.condition==="shortage")seller.shortages++;else seller.outages++;
  seller.items.push({...row});sellers.set(row.sellerId,seller);
 }
 const groups=[...sellers.values()].sort((a,b)=>a.sellerId.localeCompare(b.sellerId));
 return {week,shortages:groups.reduce((n,s)=>n+s.shortages,0),outages:groups.reduce((n,s)=>n+s.outages,0),sellers:groups};
}
export interface StockRecoveryRequest {campaignId:string;expectedRevision:number;throughWeek:number;disruption?:SignalLostDisruptionPolicy;overrides?:readonly {week:number;items:readonly SignalLostSupplyOverride[]}[]}
export type StockRecoveryResult={ok:true;ledger:InventoryLedger;reports:WeeklyStockExceptions[]}|{ok:false;reason:string};
/** Pure catch-up: no wall clock, no cross-campaign writes, no partial commit.
 * The host supplies campaign-relative weeks and historical override decisions. */
export function recoverAutomatedStock(ledger:InventoryLedger,request:StockRecoveryRequest):StockRecoveryResult{
 const fail=(reason:string):StockRecoveryResult=>({ok:false,reason});
 if(!validateInventory(ledger)||ledger.campaignId!==request.campaignId)return fail("scope");
 if(ledger.revision!==request.expectedRevision)return fail("revision");
 if(!Number.isSafeInteger(request.throughWeek)||request.throughWeek<1)return fail("invalid_week");
 try{
  const marker=ledger.applied.find(a=>a.id==="campaign-stock:initialized");
  if(!marker)return fail("not_initialized");
  const era=JSON.parse(marker.fingerprint).era as InventoryEra;
  if(!["core","signal-lost","dead-zone"].includes(era))return fail("wrong_era");
  const prefix=era+":weekly:";
  const weeks=ledger.applied.filter(a=>a.id.startsWith(prefix)).map(a=>Number(a.id.slice(prefix.length))).sort((a,b)=>a-b);
  if(weeks.some((w,i)=>!Number.isSafeInteger(w)||w!==i+1))return fail("historical_week_gap");
  const last=weeks.length;
  if(request.throughWeek<last)return fail("stale_week");
  if(request.throughWeek-last>52)return fail("catchup_batch_limit");
  const overrides=new Map<number,readonly SignalLostSupplyOverride[]>();
  for(const o of request.overrides??[]){
   if(!Number.isSafeInteger(o.week)||o.week<=last||o.week>request.throughWeek||overrides.has(o.week))return fail("invalid_override_week");
   overrides.set(o.week,o.items);
  }
  if(era!=="core"&&!request.disruption&&request.throughWeek>last)return fail("disruption_policy_required");
  let next=ledger;const reports:WeeklyStockExceptions[]=[];
  for(let week=last+1;week<=request.throughWeek;week++){
   const items=overrides.get(week)??[];
   const result=era==="core"?replenishCoreWeek(next,week,items):era==="signal-lost"?replenishAutomatedSignalLostWeek(next,week,request.disruption!,items):replenishAutomatedDeadZoneWeek(next,week,request.disruption!,items);
   if(!result.ok)return fail(result.reason);
   next=result.ledger;reports.push(consolidateStockExceptions(week,result.report));
  }
  return {ok:true,ledger:next,reports};
 }catch{return fail("stock_recovery_failed");}
}
