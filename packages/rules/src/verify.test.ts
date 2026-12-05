/**
 * Verifies the generated reference data against the canonical rules repo.
 *
 * Set BLACKBOX_PROTOCOL_DIR to a Blackbox-Protocol checkout. If it is not set,
 * the test is skipped; an invalid supplied checkout fails, so the rest of the suite runs offline.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildReference } from "./build.mjs";
import { reference } from "./index";
import { buildMarket, MARKET_SOURCE } from "./market.mjs";
import { market } from "./index";

const dir = process.env.BLACKBOX_PROTOCOL_DIR;
const available = !!dir;
if (dir && !existsSync(join(dir, "Resources/GM-Support"))) {
  throw new Error("BLACKBOX_PROTOCOL_DIR does not point to a reorganized Core checkout");
}

describe.skipIf(!available)("reference data matches Blackbox-Protocol", () => {
  it("every table and note is identical to the source documents", () => {
    const fresh = buildReference((path: string) => readFileSync(join(dir!, path), "utf8"), reference.source.commit);
    expect(reference.panels).toEqual(fresh.panels);
    expect(reference.modals).toEqual(fresh.modals);
    expect(reference.data).toEqual(fresh.data);
    expect(reference.occupations).toEqual(fresh.occupations);
    expect(reference.competencies).toEqual(fresh.competencies);
    expect(reference.equipment).toEqual(fresh.equipment);
    expect(reference.kits).toEqual(fresh.kits);
    expect(reference.pregens).toEqual(fresh.pregens);
    expect(reference.kitsStatus).toBe(fresh.kitsStatus);
    expect(reference.missionBoards).toEqual(fresh.missionBoards);
  });
});

describe.skipIf(!available)("market catalogue matches Blackbox-Protocol", () => {
  it("every product is identical to World/Equipment-and-Commerce/MARKET-PRODUCTS.json", () => {
    const fresh = buildMarket(readFileSync(join(dir!, MARKET_SOURCE), "utf8"));
    expect(market.products).toEqual(fresh.products);
    expect(market.retailers).toEqual(fresh.retailers);
  });
});
