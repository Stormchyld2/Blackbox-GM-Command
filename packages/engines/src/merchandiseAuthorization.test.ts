import {describe,it,expect} from "vitest";
import {inventoryDirectoryForEra,merchandiseEligibilityForOffer} from "./inventoryDirectory";
import {evaluateMerchandiseAuthorization,recordMerchandiseDecision,type MerchandiseRequest} from "./merchandiseAuthorization";
import {coreInventory} from "@blackbox/rules";
function requestFor(kind:"ordinary"|"restricted"|"unresolved"):MerchandiseRequest{
 const directory=inventoryDirectoryForEra("core");
 const listing=coreInventory.listings.find(l=>merchandiseEligibilityForOffer(directory.offer(l.retailer_id,l.product_id))===kind);
 if(!listing)throw Error("missing fixture "+kind);
 return {campaignId:"campaign",era:"core",characterId:"player",sellerId:listing.retailer_id,sku:listing.product_id,quantity:2,orderId:"order",lineId:"line"};
}
describe("P3.2 merchandise authorization",()=>{
 it("automates ordinary purchases and requires explicit restricted approval",()=>{
  expect(evaluateMerchandiseAuthorization(requestFor("ordinary"))).toBe("eligible");
  const r=requestFor("restricted");
  expect(evaluateMerchandiseAuthorization(r)).toBe("approval_required");
  expect(evaluateMerchandiseAuthorization(r,[recordMerchandiseDecision(r,"approved","gm")])).toBe("eligible");
 });
 it("binds approval to every immutable request field",()=>{
  const r=requestFor("restricted"),a=recordMerchandiseDecision(r,"approved","gm");
  for(const k of ["campaignId","characterId","orderId","lineId"] as const)
   expect(evaluateMerchandiseAuthorization({...r,[k]:"other"},[a])).toBe("approval_required");
  expect(evaluateMerchandiseAuthorization({...r,quantity:3},[a])).toBe("approval_required");
  expect(evaluateMerchandiseAuthorization({...r,sellerId:"unknown"},[a])).toBe("unresolved");
  expect(evaluateMerchandiseAuthorization({...r,sku:"unknown"},[a])).toBe("unresolved");
 });
 it("denial wins and invalid requests fail closed",()=>{
  const r=requestFor("restricted");
  expect(evaluateMerchandiseAuthorization(r,[recordMerchandiseDecision(r,"approved","gm"),recordMerchandiseDecision(r,"denied","gm")])).toBe("denied");
  expect(evaluateMerchandiseAuthorization({...r,quantity:0})).toBe("invalid_request");
  expect(()=>recordMerchandiseDecision(r,"approved","")).toThrow();
  const unknown={...r,sku:"unknown"};
  expect(evaluateMerchandiseAuthorization(unknown,[recordMerchandiseDecision(unknown,"approved","gm")])).toBe("unresolved");
 });
});
