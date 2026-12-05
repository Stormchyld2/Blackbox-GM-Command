import {applyInventoryCommand,validateInventory,type InventoryLedger,type InventoryLot} from "./inventory";
import {purchase,adjustBalance,effectiveServices,type FinanceLedger,type EraKey} from "./financeLedger";
type Move={lotId:string;quantity:number;newLotId:string;destination:Pick<InventoryLot,"ownerId"|"custodianId"|"locationId"|"carried">};
export type InventoryTrade={id:string;campaignId:string;expectedRevision:number;actor:string;gmApproved:boolean;characterId:string;era:EraKey;move:Move} & ({kind:"purchase"|"sale";amountCents:number;method:"cash"|"debit"}|{kind:"barter";exchange:Move});
export type TradeResult={ok:true;inventory:InventoryLedger;finance:FinanceLedger;replay:boolean}|{ok:false;reason:string};
/** Host authorizes access, quote and counterparties. No inferred price, stock or exchange rate. */
export function applyInventoryTrade(inventory:InventoryLedger,finance:FinanceLedger,t:InventoryTrade):TradeResult {
 const fail=(reason:string):TradeResult=>({ok:false,reason});
 if(!validateInventory(inventory)||inventory.campaignId!==finance.campaignId||t.campaignId!==inventory.campaignId)return fail("scope");
 if(!t.id?.trim()||!t.actor?.trim()||!t.characterId?.trim()||t.gmApproved!==true)return fail("approval");
 if(!["purchase","sale","barter"].includes(t.kind))return fail("kind");
 const moveKey=(m:Move)=>[m.lotId,m.quantity,m.newLotId,m.destination.ownerId,m.destination.custodianId,m.destination.locationId,m.destination.carried];
 const fingerprint=JSON.stringify([t.kind,t.actor,t.characterId,t.era,moveKey(t.move),t.kind==="barter"?moveKey(t.exchange):[t.amountCents,t.method]]);
 const marker="trade:"+t.id;
 const prior=inventory.applied.find(a=>a.id===marker);
 if(prior)return prior.fingerprint===fingerprint?{ok:true,inventory,finance,replay:true}:fail("id_conflict");
 if(t.expectedRevision!==inventory.revision)return fail("revision");
 const source=inventory.lots.find(l=>l.id===t.move.lotId);
 if(!source||source.ownerId===t.move.destination.ownerId)return fail("counterparty");
 if(t.kind==="purchase"&&t.move.destination.ownerId!==t.characterId)return fail("buyer");
 if(t.kind==="sale"&&source.ownerId!==t.characterId)return fail("seller");
 if(t.kind==="barter"){
   const other=inventory.lots.find(l=>l.id===t.exchange.lotId);
   if(!other||source.ownerId!==t.characterId||other.ownerId!==t.move.destination.ownerId||t.exchange.destination.ownerId!==source.ownerId||t.move.lotId===t.exchange.lotId)return fail("barter_counterparty");
 }
 const move=(l:InventoryLedger,m:Move,suffix:string)=>applyInventoryCommand(l,{kind:"transfer",id:marker+":"+suffix,campaignId:t.campaignId,expectedRevision:l.revision,...m});
 if(inventory.applied.some(a=>a.id===marker+":out"||a.id===marker+":in"))return fail("id_conflict");
 const first=move(inventory,t.move,"out");if(!first.ok)return fail(first.reason);
 let next=first.ledger, money=finance;
 if(t.kind==="barter"){
   const second=move(next,t.exchange,"in");if(!second.ok)return fail(second.reason);next=second.ledger;
 }else{
   if(!Number.isSafeInteger(t.amountCents)||t.amountCents<=0||!["cash","debit"].includes(t.method))return fail("amount");
   if(t.method==="debit"&&!effectiveServices(finance,t.era).banking)return fail("banking");
   const requestId="inventory-trade-"+encodeURIComponent(t.id);
   if(finance.journal.some(j=>j.key.startsWith("bank:"+requestId+":")))return fail("payment_conflict");
   const paid=t.kind==="purchase"?purchase(finance,{requestId,characterId:t.characterId,amount:t.amountCents,actor:t.actor,era:t.era,method:t.method,note:"Inventory trade "+t.id}):adjustBalance(finance,{requestId,characterId:t.characterId,account:t.method==="cash"?"cash":"bank",delta:t.amountCents,actor:t.actor,note:"Inventory sale "+t.id});
   if(!paid.ok)return fail(paid.error);money=paid.ledger;
 }
 next={...next,applied:[...next.applied,{id:marker,fingerprint}]};
 return {ok:true,inventory:next,finance:money,replay:false};
}
