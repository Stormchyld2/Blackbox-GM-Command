import { defineConfig } from "vitest/config";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { svelteTesting } from "@testing-library/svelte/vite";

export default defineConfig({
  plugins: [svelte(), svelteTesting()],
  resolve: { conditions: ["browser"] },
  // Windows CI runners are slow; the sheet viewer tests take about 6 s there against the 5 s default.
  test: { environment: "jsdom", setupFiles: ["./src/test/setup.ts"], testTimeout: 20000 },
});
