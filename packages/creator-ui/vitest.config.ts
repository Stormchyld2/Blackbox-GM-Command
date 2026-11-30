import { defineConfig } from "vitest/config";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { svelteTesting } from "@testing-library/svelte/vite";
import { diceTray } from "@blackbox/dice-tray/vite";

export default defineConfig({
  plugins: [...diceTray(), svelte(), svelteTesting()],
  optimizeDeps: { exclude: ["@3d-dice/dice-box"] },
  resolve: { conditions: ["browser"] },
  test: { environment: "jsdom", setupFiles: ["./src/test/setup.ts"] },
});
