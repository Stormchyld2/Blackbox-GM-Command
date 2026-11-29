import { afterEach, vi } from "vitest";
import { cleanup } from "@testing-library/svelte";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
