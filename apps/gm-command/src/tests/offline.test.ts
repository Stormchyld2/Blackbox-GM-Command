/// <reference types="node" />
/**
 * Offline-first checks. GM Command ships everything it needs: rules data,
 * fonts, images and the dice assets. These tests read the source and the
 * Tauri config and fail if anything points at the network.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const app = resolve(__dirname, "../..");
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? (name === "node_modules" ? [] : files(p)) : [p];
  });

// Inert strings: XML namespaces, and links the user clicks (never fetched).
const inert = [/w3\.org/, /^https:\/\/github\.com\//];
const urls = (text: string) => (text.match(/https?:\/\/[^\s"'`)<>]+/g) ?? []).filter((u) => !inert.some((r) => r.test(u)));

describe("offline", () => {
  const sources = [...files(join(app, "src")), ...files(resolve(app, "../../packages/sheet-ui/src")), ...files(resolve(app, "../../packages/creator-ui/src"))].filter((f) => /\.(ts|svelte|css|html)$/.test(f) && !/\.test\./.test(f) && !/test\/setup/.test(f) && !/\/tests\//.test(f));

  it("has no external URLs in the app source or index.html", () => {
    const found = [...sources, join(app, "index.html")].flatMap((f) => urls(readFileSync(f, "utf8")).map((u) => `${f}: ${u}`));
    expect(found).toEqual([]);
  });

  it("never calls fetch, XHR, WebSocket or beacons with an external address", () => {
    const calls = sources.flatMap((f) =>
      readFileSync(f, "utf8")
        .split("\n")
        .filter((l) => /\b(fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon)\b\s*\(/.test(l) || /new (WebSocket|EventSource|XMLHttpRequest)/.test(l))
        .map((l) => `${f}: ${l.trim()}`),
    );
    expect(calls).toEqual([]);
  });

  it("uses no web fonts or CDN imports", () => {
    const css = sources.filter((f) => /\.(css|svelte|html)$/.test(f)).map((f) => readFileSync(f, "utf8")).join("\n");
    expect(css).not.toMatch(/@import\s+url\(/);
    expect(css).not.toMatch(/fonts\.(googleapis|gstatic)/);
  });

  it("locks the desktop app's content security policy to local origins", () => {
    const conf = JSON.parse(readFileSync(join(app, "src-tauri/tauri.conf.json"), "utf8"));
    const csp: string = conf.app.security.csp;
    expect(csp).toContain("default-src 'self'");
    expect((csp.match(/https?:\/\/[^\s;]+/g) ?? []).sort()).toEqual(["http://ipc.localhost", "https://asset.localhost"]);
  });
});
