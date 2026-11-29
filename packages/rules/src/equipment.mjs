/**
 * Equipment catalogue (notes/EQUIPMENT-CATALOGUE.md, the 145 items table with
 * seven columns) and the proposed starting kits (notes/STARTING-INVENTORIES.json).
 *
 * Every kit is cross-checked: its items exist in the catalogue, its occupation
 * exists in the roster, and the weight and price totals recomputed from the
 * catalogue equal the totals the rules file records. Throws on any mismatch.
 */
const AVAIL = new Set(["C", "R", "Ra", "U"]);

function ounces(text, id) {
  // "12 oz", "15 lb", "5 lb 3 oz", "1,200 lb"; a trailing "complete reference kit; 3 oz filter only" keeps the first figure.
  const m = /^([\d,.]+)\s*(lb|oz)(?:\s+([\d.]+)\s*oz)?/.exec(text);
  if (!m) throw new Error(`${id}: weight not understood: "${text}"`);
  const first = Number(m[1].replace(/,/g, ""));
  return m[2] === "lb" ? first * 16 + (m[3] ? Number(m[3]) : 0) : first;
}

function cents(text, id) {
  const m = /^\$([\d,.]+)–\$([\d,.]+)$/.exec(text);
  if (!m) throw new Error(`${id}: price not understood: "${text}"`);
  return [Math.round(Number(m[1].replace(/,/g, "")) * 100), Math.round(Number(m[2].replace(/,/g, "")) * 100)];
}

export function buildEquipment(catalogueMarkdown) {
  const items = [];
  const seen = new Set();
  for (const line of catalogueMarkdown.split(/\r?\n/)) {
    if (!line.startsWith("| EQ-")) continue;
    const c = line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((x) => x.trim());
    if (c.length !== 7) continue; // the later weapon, product and harm tables use other column counts
    const [id, name, notes, avail, weight, price] = c;
    if (seen.has(id)) throw new Error(`${id}: duplicate`);
    seen.add(id);
    const codes = avail.split("/");
    if (codes.length !== 3 || !codes.every((x) => AVAIL.has(x))) throw new Error(`${id}: availability not understood: "${avail}"`);
    const [min, max] = cents(price, id);
    items.push({ id, name, notes, availability: { BP: codes[0], SL: codes[1], DZ: codes[2] }, weightOz: ounces(weight, id), priceMinCents: min, priceMaxCents: max });
  }
  if (items.length !== 145) throw new Error(`Expected 145 catalogue items, found ${items.length}`);
  return items;
}

export function buildKits(json, equipment, occupations) {
  const parsed = JSON.parse(json);
  const byId = new Map(equipment.map((e) => [e.id, e]));
  const known = new Set(occupations.map((o) => o.id));
  const kits = {};
  const sum = (ids, f) => ids.reduce((n, id) => n + f(byId.get(id)), 0);
  for (const [occ, k] of Object.entries(parsed.byOccupation)) {
    if (!known.has(occ)) throw new Error(`${occ}: kit for an occupation that is not in the roster`);
    const access = k.accessCandidates.map((a) => a.id);
    for (const id of [...k.items, ...k.wellSupportedExtras, ...access]) if (!byId.has(id)) throw new Error(`${occ}: ${id} is not in the equipment catalogue`);
    const ordinary = k.referenceTotals.ordinary;
    const checks = [
      [sum(k.items, (e) => e.weightOz), ordinary.weightOz, 0.06, "weight"],
      [sum(k.items, (e) => e.priceMinCents), ordinary.referenceMinCents, 0.5, "minimum price"],
      [sum(k.items, (e) => e.priceMaxCents), ordinary.referenceMaxCents, 0.5, "maximum price"],
    ];
    for (const [got, want, tolerance, what] of checks) {
      if (Math.abs(got - want) > tolerance) throw new Error(`${occ}: ${what} from the catalogue is ${got}, the kit file records ${want}`);
    }
    const well = k.referenceTotals.wellSupported;
    const all = [...k.items, ...k.wellSupportedExtras];
    if (Math.abs(sum(all, (e) => e.weightOz) - well.weightOz) > 0.06) throw new Error(`${occ}: well-supported weight does not match`);
    kits[occ] = {
      items: k.items,
      extras: k.wellSupportedExtras,
      access: k.accessCandidates.map((a) => [a.id, a.reason]),
      unavailable: k.unavailableInEra,
      restricted: k.availabilityReview.filter((r) => r.requiresGM).map((r) => r.id),
      guidance: k.roleSpecificGuidance ?? "",
      flexible: k.flexibleStatus === true,
    };
  }
  for (const id of known) if (!kits[id]) throw new Error(`${id}: occupation has no kit`);
  return { status: parsed.status, kits };
}
