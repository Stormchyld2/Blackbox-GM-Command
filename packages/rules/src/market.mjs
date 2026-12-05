/**
 * Cindrix Marketplace catalogue (World/Equipment-and-Commerce/MARKET-PRODUCTS.json, schema 4, integer cents and ounces).
 * Only the fields checkout needs are kept. Every record is validated; any bad record throws.
 */
export const MARKET_SOURCE = "World/Equipment-and-Commerce/MARKET-PRODUCTS.json";
const SHIPPING = new Set(["parcel", "heavy_parcel", "freight", "local_collection", "controlled_collection"]);
const TAX = new Set(["general", "grocery", "medical"]);
const KINDS = new Set(["equipment", "vehicle", "animal"]);

export function buildMarket(jsonText) {
  const data = JSON.parse(jsonText);
  if (data.schema_version !== 4) throw new Error(`Unsupported market schema ${data.schema_version}`);
  const seen = new Set();
  const products = data.products.map((p) => {
    const bad = (why) => { throw new Error(`${p.id}: ${why}`); };
    if (!p.id || seen.has(p.id)) bad("missing or duplicate id");
    seen.add(p.id);
    if (!Number.isSafeInteger(p.price_cents) || p.price_cents < 0) bad("price");
    if (!Number.isFinite(p.weight_oz) || p.weight_oz < 0) bad("weight");
    if (!Number.isSafeInteger(p.stock_default) || p.stock_default < 0) bad("stock");
    if (!SHIPPING.has(p.shipping_class)) bad("shipping class");
    if (!TAX.has(p.tax_class)) bad("tax class");
    if (!KINDS.has(p.inventory_kind)) bad("inventory kind");
    if (!p.retailer || !p.name) bad("retailer or name");
    return {
      id: p.id, name: p.name, retailer: p.retailer, priceCents: p.price_cents, weightOz: p.weight_oz, shippingClass: p.shipping_class, taxClass: p.tax_class,
      stock: p.stock_default, condition: p.condition ?? "new", kind: p.inventory_kind, availability: p.availability ?? "", archetype: p.archetype ?? null,
      department: p.department ?? "", gmApproval: p.requires_gm_approval === true, freightQuote: p.freight_quote_required === true,
    };
  });
  return { source: MARKET_SOURCE, schema: data.schema_version, count: products.length, retailers: [...new Set(products.map((p) => p.retailer))].sort(), products };
}
