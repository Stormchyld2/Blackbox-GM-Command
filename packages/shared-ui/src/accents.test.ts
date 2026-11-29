import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ACCENTS } from "./accents";

const tokens = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");

describe("palette and accents", () => {
  it("offers muted crimson, frost blue and neutral silver, crimson first", () => {
    expect(ACCENTS.map((a) => a.id)).toEqual(["crimson", "frost", "silver"]);
  });

  it("defines a token block for every non-default accent", () => {
    for (const a of ACCENTS.slice(1)) expect(tokens).toContain(`:root[data-accent="${a.id}"]`);
  });

  it("keeps the agreed working palette", () => {
    for (const hex of ["#121416", "#1d2024", "#30353b", "#e2e0dc", "#a0a5ab", "#a82d32", "#ed343b"]) {
      expect(tokens.toLowerCase()).toContain(hex);
    }
  });
});
