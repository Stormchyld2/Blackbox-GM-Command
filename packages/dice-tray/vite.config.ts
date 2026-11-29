import { defineConfig } from "vitest/config";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { svelteTesting } from "@testing-library/svelte/vite";
import { diceBoxD100Ray } from "./build/diceBoxD100Ray";

// Test-only config: apps embed the tray through build/vite.ts.
export default defineConfig(({ mode }) => ({
  plugins: [diceBoxD100Ray(), svelte(), svelteTesting()],
  optimizeDeps: { exclude: ["@3d-dice/dice-box"] },
  publicDir: "static",
  resolve: { conditions: mode === "test" ? ["browser"] : undefined },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
  },
}));
