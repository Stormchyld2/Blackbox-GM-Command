/**
 * Vite helpers for apps that embed the dice tray.
 *
 * `diceTray()` returns the two plugins an app needs:
 *  - the d100 ray patch for Dice Box (see diceBoxD100Ray.ts), and
 *  - the offline Dice Box assets (static/assets/dice-box), served in dev and
 *    copied into the build, at /assets/dice-box/ where the renderer loads them.
 *
 * Apps must also exclude "@3d-dice/dice-box" from optimizeDeps, because it is
 * patched at build time and must not be pre-bundled.
 */
import type { Plugin } from "vite";
import { createReadStream, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { diceBoxD100Ray } from "./diceBoxD100Ray.ts";

const here = dirname(fileURLToPath(import.meta.url));
export const DICE_STATIC_DIR = join(here, "..", "static");
const PREFIX = "/assets/dice-box/";

const TYPES: Record<string, string> = {
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".wasm": "application/wasm",
  ".txt": "text/plain; charset=utf-8",
};

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}

export function diceTrayAssets(): Plugin {
  const root = join(DICE_STATIC_DIR, "assets", "dice-box");
  return {
    name: "blackbox-dice-tray-assets",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url ?? "").split("?")[0];
        if (!url.startsWith(PREFIX)) return next();
        const path = join(root, decodeURIComponent(url.slice(PREFIX.length)));
        if (!path.startsWith(root + sep)) return next();
        try {
          if (!statSync(path).isFile()) return next();
        } catch {
          return next();
        }
        res.setHeader("Content-Type", TYPES[extname(path)] ?? "application/octet-stream");
        createReadStream(path).pipe(res);
      });
    },
    generateBundle() {
      for (const path of files(root)) {
        this.emitFile({
          type: "asset",
          fileName: `assets/dice-box/${relative(root, path).split(sep).join("/")}`,
          source: readFileSync(path),
        });
      }
    },
  };
}

export function diceTray(): Plugin[] {
  return [diceBoxD100Ray(), diceTrayAssets()];
}

export { diceBoxD100Ray };
