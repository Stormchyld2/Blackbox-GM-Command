// Builds the Blackbox OS app (apps/blackbox-os: home screen, characters, dice tray, finance and shop, settings) as this
// Android shell's own front end, so the app opens and works with no connection. It talks to GM Command's sharing server over
// the Wi-Fi only when one is reachable. One Svelte/Vite build serves Android and the browser (decision D5).
import { execFileSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
export function build(out = resolve(here, "dist")) {
  const app = resolve(here, "../blackbox-os");
  execFileSync(process.platform === "win32" ? "npx.cmd" : "npx", ["vite", "build", "--outDir", out, "--emptyOutDir"], { cwd: app, stdio: "inherit", shell: process.platform === "win32" });
  return out;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) build();
