/// <reference types="node" />
/**
 * Offline-first checks for Blackbox OS (mandatory guardrail): the player page, the sharing server that serves it and the
 * Android shell must work with no internet. They may reach only GM Command on the local network, at an address the player
 * types or the GM link carries. These tests read the files and fail if anything points at the wider internet.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(__dirname, "../../../..");
const read = (p: string) => readFileSync(resolve(root, p), "utf8");
const page = read("apps/blackbox-os-web/player.html");
// Inert strings: XML namespaces and a private-network example address shown as a placeholder.
const inert = [/w3\.org/, /^https?:\/\/(192\.168|10\.|172\.(1[6-9]|2\d|3[01])\.)\d*/];
const urls = (text: string) => (text.match(/https?:\/\/[^\s"'`)<>]+/g) ?? []).filter((u) => !inert.some((r) => r.test(u)));

describe("Blackbox OS offline guardrail", () => {
  it("the player page contains no external URL", () => {
    expect(urls(page)).toEqual([]);
  });

  it("the player page loads no external script, stylesheet, font or image", () => {
    expect(page).not.toMatch(/<script[^>]+\bsrc=/i);
    expect(page).not.toMatch(/<link[^>]+\bhref=/i);
    expect(page).not.toMatch(/@import|url\(\s*["']?https?:/i);
    expect(page).not.toMatch(/<img[^>]+\bsrc=["']?https?:/i);
  });

  it("every request the page makes goes to the GM address it was given, never a fixed host", () => {
    const calls = page.split("\n").flatMap((l) => (l.match(/fetchFn\(([^,)]*)/g) ?? []).map((c) => c.replace("fetchFn(", "").trim()));
    expect(calls.length).toBeGreaterThan(0);
    for (const c of calls) expect(c).toMatch(/^(base|b) \+ "\/api\//);
    expect(page).not.toMatch(/\b(WebSocket|EventSource|XMLHttpRequest|sendBeacon|importScripts)\b/);
  });

  it("the sharing server binds the local network only and holds no outbound client", () => {
    const rs = read("apps/gm-command/src-tauri/src/companion.rs").split("#[cfg(test)]")[0]; // production code, not the loopback test client
    expect(rs).toMatch(/TcpListener::bind/);
    expect(rs).not.toMatch(/TcpStream::connect|UdpSocket|reqwest|hyper|ureq|curl/);
    expect(urls(rs)).toEqual([]);
  });

  it("the Android shell bundles the Blackbox OS app and its policy allows no https or wildcard host", () => {
    const conf = JSON.parse(read("apps/blackbox-os-android/src-tauri/tauri.conf.json"));
    const csp: string = conf.app.security.csp;
    expect(csp).toContain("default-src 'self'");
    expect(csp).not.toMatch(/https:/);
    expect(csp).not.toMatch(/\*/);
    // http: is allowed only for connect-src, because the GM host is a private-network address that is not known in advance.
    const withHttp = csp.split(";").map((s) => s.trim()).filter((d) => /\bhttp:/.test(d));
    expect(withHttp.map((d) => d.split(" ")[0])).toEqual(["connect-src"]);
    expect(conf.build.frontendDist).toBe("../dist");
    const build = read("apps/blackbox-os-android/build.mjs");
    expect(build).toContain("blackbox-os");
    expect(csp.replace("'wasm-unsafe-eval'", "")).not.toMatch(/unsafe-eval/); // only wasm-unsafe-eval, for the dice physics WebAssembly
    expect(urls(build)).toEqual([]);
  });
});
