/** The creator must work with no network: no external URLs, fetches or web fonts in its source. */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const app = resolve(__dirname, "..");
const ui = resolve(app, "../../packages/creator-ui");
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? (name === "node_modules" ? [] : files(p)) : [p];
  });
const sources = [...files(join(app, "src")), ...files(join(ui, "src"))].filter((f) => /\.(ts|svelte|css|html)$/.test(f) && !/\.test\./.test(f) && !/test\/setup/.test(f) && !/\/tests\//.test(f));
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

describe("desktop shell", () => {
  const conf = JSON.parse(readFileSync(join(app, "src-tauri/tauri.conf.json"), "utf8"));
  it("is named for the creator and allows no external network in its content security policy", () => {
    expect(conf.productName).toBe("Blackbox Character Creator");
    const csp: string = conf.app.security.csp;
    const hosts = (csp.match(/https?:\/\/[^\s;]+/g) ?? []).filter((h) => !/ipc\.localhost|asset\.localhost/.test(h));
    expect(hosts).toEqual([]);
  });
  it("has a Windows workflow that builds this app and publishes a plain exe to a draft release", () => {
    const flow = readFileSync(resolve(app, "../../.github/workflows/character-creator-windows.yml"), "utf8");
    expect(flow).toContain("apps/blackbox-character-creator");
    expect(flow).toContain("npx tauri build");
    expect(flow).toContain("--draft");
    expect(flow).not.toContain("apps/gm-command");
  });
});
