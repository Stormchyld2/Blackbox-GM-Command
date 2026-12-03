import { afterEach } from "vitest";
import { cleanup } from "@testing-library/svelte";

afterEach(() => {
  cleanup();
  try { localStorage.clear(); } catch { /* not available */ }
  history.replaceState(null, "", "/");
  window.dispatchEvent(new PopStateEvent("popstate"));
});
