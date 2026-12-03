/**
 * The shell and the finance page both accept a profile link, so they must agree on what a valid one is.
 * This runs the real page script and the shell's own rule on the same inputs.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { addProfile, listProfiles } from "../lib/profiles";

const html = readFileSync(resolve(process.cwd(), "../blackbox-os-web/player.html"), "utf8");
const script = html.match(/<script>([\s\S]*)<\/script>/)![1];
const g = globalThis as unknown as { __BB_TEST__?: boolean; BBPlayer: { start(d: object): { add(l: string, a?: string): string; profiles(): unknown[] } } };
g.__BB_TEST__ = true;
new Function(script)();

const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };
const cases: [string, string?][] = [
  ["http://192.168.1.5:8788/?t=abcdef1234567890abcdef12"],
  ["http://192.168.1.5:8788/?x=1&t=abcdef1234567890abcdef12"],
  ["abcdef1234567890abcdef12", "http://192.168.1.5:8788/"],
  ["abcdef1234567890abcdef12"],
  ["short"],
  ["has spaces in it 12345678"],
  [""],
  ["ftp://x/?t=abcdef1234567890abcdef12"],
];

describe("shell and finance page agree on profile links", () => {
  for (const [link, addr] of cases) {
    it(`${JSON.stringify(link)} ${addr ?? ""}`, () => {
      const a = mem(), b = mem();
      document.body.innerHTML = '<main id="app"><p id="sync"></p><div id="toasts"></div><div id="body"></div></main>';
      const page = g.BBPlayer.start({ storage: a, document, fetch: async () => ({ ok: false, status: 500, json: async () => ({}) }) });
      const pageErr = page.add(link, addr);
      const shellErr = addProfile(b, link, addr);
      expect(shellErr === "").toBe(pageErr === "");
      expect(listProfiles(b)).toEqual(listProfiles(a));
    });
  }
});
