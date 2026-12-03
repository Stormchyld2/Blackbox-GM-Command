import { defineConfig } from "vitest/config";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { svelteTesting } from "@testing-library/svelte/vite";
import { diceTray } from "@blackbox/dice-tray/vite";

export default defineConfig(({ mode }) => ({
  plugins: [...diceTray(), svelte(), svelteTesting()],
  // Dice Box is patched at build time by diceTray(), so it must not be pre-bundled.
  optimizeDeps: { exclude: ["@3d-dice/dice-box"] },
  resolve: { conditions: mode === "test" ? ["browser"] : undefined },
  // Relative URLs so the same build works from the Android app, a file and a sharing server.
  base: "./",
  clearScreen: false,
  server: { port: 1450, strictPort: true },
  test: { environment: "jsdom", setupFiles: ["./src/test/setup.ts"], testTimeout: 20000 },
}));
