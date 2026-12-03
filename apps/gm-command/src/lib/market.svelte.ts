/** Catalogue access for the Marketplace view. The catalogue is read-only reference data from the rules package. */
import { market, type MarketProduct } from "@blackbox/rules";

const byId = new Map<string, MarketProduct>(market.products.map((p) => [p.id, p]));
export const product = (id: string): MarketProduct | undefined => byId.get(id);
export const retailers = market.retailers;
export function search(text: string, retailer: string): MarketProduct[] {
  const t = text.trim().toLowerCase();
  return market.products.filter((p) => (!retailer || p.retailer === retailer) && (!t || p.name.toLowerCase().includes(t) || p.id.toLowerCase() === t || p.department.toLowerCase().includes(t)));
}
