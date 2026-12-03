// Bundles the Blackbox OS player page (apps/blackbox-os-web/player.html) as the app's own front end, so the app opens and
// works with no connection. It talks to GM Command's sharing server over the Wi-Fi only when one is reachable.
import { cpSync, mkdirSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
export function build(out = resolve(here, "dist")) {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  cpSync(resolve(here, "../blackbox-os-web/player.html"), resolve(out, "index.html"));
  return out;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) build();
