/** The creator must work with no network: no external URLs, fetches or web fonts in its source. */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const app = resolve(__dirname, "../..");
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? (name === "node_modules" ? [] : files(p)) : [p];
  });
const sources = files(join(app, "src")).filter((f) => /\.(ts|svelte|css|html)$/.test(f) && !/\.test\./.test(f) && !/test\/setup/.test(f));
const inert = [/w3\.org/, /^https:\/\/github\.com\//];

describe("offline", () => {
  it("has no external URLs in the source or index.html", () => {
    const found = [...sources, join(app, "index.html")].flatMap((f) => (readFileSync(f, "utf8").match(/https?:\/\/[^\s"'`)<>]+/g) ?? []).filter((u) => !inert.some((r) => r.test(u))).map((u) => `${f}: ${u}`));
    expect(found).toEqual([]);
  });
  it("never calls fetch, XHR, WebSocket or beacons", () => {
    const calls = sources.flatMap((f) => readFileSync(f, "utf8").split("\n").filter((l) => /\b(fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon)\b\s*\(/.test(l)).map((l) => `${f}: ${l.trim()}`));
    expect(calls).toEqual([]);
  });
  it("uses no web fonts or CDN imports", () => {
    const bad = sources.filter((f) => /fonts\.googleapis|fonts\.gstatic|cdn\./i.test(readFileSync(f, "utf8")));
    expect(bad).toEqual([]);
  });
});
