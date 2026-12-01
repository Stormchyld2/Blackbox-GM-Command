import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const dir = process.env.BLACKBOX_PROTOCOL_DIR;
const file = `${dir}/docs/rules/world-systems/F17A-Carry-Capacity-and-Encumbrance.md`;

describe("F17A numbers the sheet prints", () => {
  it.skipIf(!dir || !existsSync(file))("agrees with the rules text", () => {
    const t = readFileSync(file, "utf8");
    for (const s of ["| 40 to 54 | +5% |", "| 55 to 69 | +10% |", "| 70 to 84 | +15% |", "| 85 and over | +20% (cap) |", "up to 50%", "51% to 75%", "76% to 100%", "over 100%", "Stealth and Athletics -20, Close Combat and Firearms -10"]) expect(t).toContain(s);
  });
});
