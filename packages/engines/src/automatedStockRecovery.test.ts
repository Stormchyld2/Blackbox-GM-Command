import {describe,it,expect} from "vitest";
import {emptyInventory} from "./inventory";
import {initializeCampaignStock} from "./inventoryInitialization";
import {recoverAutomatedStock,consolidateStockExceptions} from "./automatedStockRecovery";
const disruption={seed:"recovery",shortageBasisPoints:2000,outageBasisPoints:2000,shortagePercent:50,shortageWeeks:2,outageWeeks:3};
describe("A4.5–A4.8",()=>{
 for(const era of ["core","signal-lost","dead-zone"] as const)it(era+" catch-up equals sequential weekly processing and isolates campaigns",()=>{
  const init=initializeCampaignStock(emptyInventory("campaign-a"),era,1);
  const other=initializeCampaignStock(emptyInventory("campaign-b"),era,1);
  if(!init.ok)throw Error(init.reason);if(!other.ok)throw Error(other.reason);
  const snapshot=JSON.stringify(init.ledger),otherSnapshot=JSON.stringify(other.ledger);
  const request={campaignId:"campaign-a",expectedRevision:init.ledger.revision,throughWeek:3,disruption};
  const catchup=recoverAutomatedStock(init.ledger,request);if(!catchup.ok)throw Error(catchup.reason);
  let sequential=init.ledger;
  for(let week=1;week<=3;week++){
   const r=recoverAutomatedStock(sequential,{...request,expectedRevision:sequential.revision,throughWeek:week});if(!r.ok)throw Error(r.reason);
   sequential=r.ledger;
  }
  expect(catchup.ledger).toEqual(sequential);
  expect(catchup.reports.map(r=>r.week)).toEqual([1,2,3]);
  expect(recoverAutomatedStock(other.ledger,request)).toEqual({ok:false,reason:"scope"});
  expect(recoverAutomatedStock(catchup.ledger,{...request,expectedRevision:catchup.ledger.revision})).toMatchObject({ok:true,reports:[]});
  expect(recoverAutomatedStock(init.ledger,{...request,overrides:[{week:2,items:[{sellerId:"missing",sku:"missing",condition:"outage",shortagePercent:0}]}]}).ok).toBe(false);
  expect(recoverAutomatedStock(init.ledger,{...request,throughWeek:53}).ok).toBe(false);
  expect(JSON.stringify(init.ledger)).toBe(snapshot);expect(JSON.stringify(other.ledger)).toBe(otherSnapshot);
  for(const report of catchup.reports){
   expect(report.shortages+report.outages).toBe(report.sellers.reduce((n,s)=>n+s.items.length,0));
   if(era==="core")expect(report.sellers).toHaveLength(0);
  }
 },era==="dead-zone"?30_000:5_000);
 it("groups only exceptions by supplier and retains item detail",()=>{
  const row={sellerId:"a",sku:"one",target:4,onHand:1,received:0};
  const report=consolidateStockExceptions(2,[{...row,condition:"outage"},{...row,sku:"two",condition:"shortage",received:1},{...row,sellerId:"b",condition:"normal"}]);
  expect(report).toMatchObject({week:2,shortages:1,outages:1,sellers:[{sellerId:"a",shortages:1,outages:1}]});
  expect(report.sellers[0].items).toHaveLength(2);
 });
});
