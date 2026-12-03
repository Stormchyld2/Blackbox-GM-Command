#!/usr/bin/env node
/**
 * Extract the GM Screen reference data from a Blackbox-Protocol checkout.
 *
 *   BLACKBOX_PROTOCOL_DIR=../Blackbox-Protocol npm run extract -w @blackbox/rules
 *
 * Writes src/generated/reference.json with the source commit it was read from.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildReference } from "../src/build.mjs";
import { buildMarket, MARKET_SOURCE } from "../src/market.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const dir = resolve(process.env.BLACKBOX_PROTOCOL_DIR ?? join(here, "../../../../Blackbox-Protocol"));
const commit = execFileSync("git", ["-C", dir, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const reference = buildReference((path) => readFileSync(join(dir, path), "utf8"), commit);
const out = join(here, "../src/generated/reference.json");
writeFileSync(out, JSON.stringify(reference, null, 2) + "\n");
console.log(`Wrote ${out} from ${dir} @ ${commit.slice(0, 7)}`);
const market = buildMarket(readFileSync(join(dir, MARKET_SOURCE), "utf8"));
const marketOut = join(here, "../src/generated/market.json");
writeFileSync(marketOut, JSON.stringify({ commit, ...market }) + "\n");
console.log(`Wrote ${marketOut}: ${market.count} products, ${market.retailers.length} retailers`);
