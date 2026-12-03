import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { build } from "./build.mjs";

const conf = JSON.parse(readFileSync(new URL("./src-tauri/tauri.conf.json", import.meta.url), "utf8"));

test("the bundled front end is the Blackbox OS app, with its dice assets and no external URL", () => {
  const out = build(mkdtempSync(join(tmpdir(), "bb-os-")));
  const index = readFileSync(join(out, "index.html"), "utf8");
  assert.match(index, /<title>Blackbox OS<\/title>/);
  assert.ok(existsSync(join(out, "assets", "dice-box", "themes")), "offline dice assets are bundled");
  assert.doesNotMatch(index, /(src|href)=["']https?:\/\//i);
});

test("the app can reach a GM Command address typed in by the player, and nothing else", () => {
  assert.equal(conf.build.frontendDist, "../dist");
  const csp = conf.app.security.csp;
  assert.match(csp, /connect-src[^;]*http:/); // GM Command's sharing server is plain HTTP on the Wi-Fi
  assert.match(csp, /default-src 'self'/);
  assert.doesNotMatch(csp, /https?:\/\/(?!ipc\.localhost)[a-z]/i); // no named external host
  assert.doesNotMatch(csp.replace("'wasm-unsafe-eval'", ""), /unsafe-eval/); // WebAssembly only, for the dice physics
});

test("the Android app has its own identity, separate from the Character Creator", () => {
  assert.equal(conf.identifier, "com.blackboxprotocol.os");
  assert.equal(conf.productName, "Blackbox OS");
});
