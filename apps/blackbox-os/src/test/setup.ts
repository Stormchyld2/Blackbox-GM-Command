import { afterEach } from "vitest";
import { cleanup } from "@testing-library/svelte";

// jsdom has no ResizeObserver; Svelte size bindings need one.
if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
}

afterEach(() => {
  cleanup();
  try { localStorage.clear(); } catch { /* not available */ }
  history.replaceState(null, "", "/");
  window.dispatchEvent(new PopStateEvent("popstate"));
});
