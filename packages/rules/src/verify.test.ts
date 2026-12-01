/**
 * Verifies the generated reference data against the canonical rules repo.
 *
 * Set BLACKBOX_PROTOCOL_DIR to a Blackbox-Protocol checkout. If it is not set
 * (or missing), the test is skipped, so the rest of the suite runs offline.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildReference } from "./build.mjs";
import { reference } from "./index";

const dir = process.env.BLACKBOX_PROTOCOL_DIR;
const available = !!dir && existsSync(join(dir, "docs/gm-support"));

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
  });
});
