import {describe,it,expect} from "vitest";
import {performance} from "node:perf_hooks";
import {emptyInventory} from "./inventory";
import {initializeCampaignStock} from "./inventoryInitialization";
import {recoverAutomatedStock} from "./automatedStockRecovery";
const disruption={seed:"performance-audit",shortageBasisPoints:1500,outageBasisPoints:500,shortagePercent:35,shortageWeeks:2,outageWeeks:3};
describe("A4.9d automated stock performance",()=>{
 it.each(["core","signal-lost","dead-zone"] as const)("benchmarks %s weekly replenishment and 12-week catch-up",era=>{
  const init=initializeCampaignStock(emptyInventory("benchmark-"+era),era,1);
  if(!init.ok)throw Error(init.reason);
  const start=performance.now();
  const result=recoverAutomatedStock(init.ledger,{campaignId:init.ledger.campaignId,expectedRevision:init.ledger.revision,throughWeek:12,disruption});
  const elapsed=performance.now()-start;
  if(!result.ok)throw Error(result.reason);
  expect(result.reports).toHaveLength(12);
  expect(result.ledger.applied.filter(a=>a.id.startsWith(era+":weekly:"))).toHaveLength(12);
  // Broad regression guard, not a gameplay or device-performance guarantee.
  expect(elapsed).toBeLessThan(60_000);
  console.info("[A4.9d benchmark]",JSON.stringify({era,weeks:12,elapsedMs:Math.round(elapsed),lots:result.ledger.lots.length}));
 },90_000);
});
