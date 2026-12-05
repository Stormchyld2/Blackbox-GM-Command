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
import { buildCoreInventory, buildDeadZoneInventory, MARKET_SOURCE, DEAD_ZONE_SOURCE } from "../src/market.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const dir = resolve(process.env.BLACKBOX_PROTOCOL_DIR ?? join(here, "../../../../Blackbox-Protocol"));
const commit = execFileSync("git", ["-C", dir, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
if (!process.argv.includes("--inventory-only")) {
const reference = buildReference((path) => readFileSync(join(dir, path), "utf8"), commit);
const out = join(here, "../src/generated/reference.json");
writeFileSync(out, JSON.stringify(reference, null, 2) + "\n");
console.log(`Wrote ${out} from ${dir} @ ${commit.slice(0, 7)}`);
}
for (const [source,build,filename] of [
  [MARKET_SOURCE,buildCoreInventory,"core-inventory-catalogue.json"],
  [DEAD_ZONE_SOURCE,buildDeadZoneInventory,"dead-zone-catalogue.json"]
]) {
  const path=join(dir,source);
  const data=build(readFileSync(path,"utf8"));
  const sourceBlob=execFileSync("git",["-C",dir,"hash-object",path],{encoding:"utf8"}).trim();
  const output=join(here,"../src/generated",filename);
  writeFileSync(output,JSON.stringify({commit,source,sourceBlob,...data})+"\n");
  console.log(`Wrote ${output}: ${data.products.length} products`);
}
