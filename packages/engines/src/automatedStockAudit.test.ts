import {describe,it,expect} from "vitest";
import {emptyInventory} from "./inventory";
import {initializeCampaignStock,defaultStockPolicy,replenishCoreWeek,replenishSignalLostWeek,replenishAutomatedSignalLostWeek,replenishAutomatedDeadZoneWeek} from "./inventoryInitialization";
describe("A4 automated stock management",()=>{
 for(const era of ["core","signal-lost"] as const)it(era+" preserves saved targets and weekly replay",()=>{
  const policy={...defaultStockPolicy(era),referencePercent:25,common:3};
  const init=initializeCampaignStock(emptyInventory(era),era,1,policy);
  if(!init.ok)throw Error(init.reason);
  const lot=init.ledger.lots.find(l=>l.quantity>0)!;
  const depleted={...init.ledger,lots:init.ledger.lots.map(l=>l.id===lot.id?{...l,quantity:0}:l)};
  const replenish=era==="core"?replenishCoreWeek:replenishSignalLostWeek;
  const override={sellerId:lot.ownerId,sku:lot.definitionId,condition:"outage" as const,shortagePercent:0};
  const first=replenish(depleted,1,[override]);if(!first.ok)throw Error(first.reason);
  expect(first.report.find(r=>r.sku===lot.definitionId&&r.sellerId===lot.ownerId)?.received).toBe(0);
  const second=replenish(first.ledger,2);if(!second.ok)throw Error(second.reason);
  expect(second.ledger.lots.filter(l=>l.ownerId===lot.ownerId&&l.definitionId===lot.definitionId).reduce((n,l)=>n+l.quantity,0)).toBe(lot.quantity);
  expect(replenish(second.ledger,2)).toMatchObject({ok:true,replay:true});
  expect(replenish(second.ledger,0).ok).toBe(false);
  expect((era==="core"?replenishSignalLostWeek:replenishCoreWeek)(second.ledger,3).ok).toBe(false);
  expect(depleted.lots.find(l=>l.id===lot.id)?.quantity).toBe(0);
 });
 for(const era of ["signal-lost","dead-zone"] as const)it(era+" automation honors explicit normal supply",()=>{
  const init=initializeCampaignStock(emptyInventory(era),era,1);if(!init.ok)throw Error(init.reason);
  const run=era==="signal-lost"?replenishAutomatedSignalLostWeek:replenishAutomatedDeadZoneWeek;
  const policy={seed:"audit",shortageBasisPoints:0,outageBasisPoints:10000,shortagePercent:0,outageWeeks:3};
  const first=run(init.ledger,1,policy);if(!first.ok)throw Error(first.reason);
  const row=first.report.find(r=>r.target>0)!;
  expect(row).toBeDefined();
  const override={sellerId:row.sellerId,sku:row.sku,condition:"normal" as const,shortagePercent:100};
  const depleted={...first.ledger,lots:first.ledger.lots.map(l=>l.ownerId===row.sellerId&&l.definitionId===row.sku?{...l,quantity:0}:l)};
  const second=run(depleted,2,policy,[override]);if(!second.ok)throw Error(second.reason);
  expect(second.ledger.lots.filter(l=>l.ownerId===row.sellerId&&l.definitionId===row.sku).reduce((n,l)=>n+l.quantity,0)).toBe(row.target);
  expect(run(second.ledger,2,policy,[override])).toMatchObject({ok:true,replay:true});
 });
});
