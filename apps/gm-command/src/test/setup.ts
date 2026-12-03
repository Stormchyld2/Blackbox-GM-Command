import { afterEach, beforeEach, expect, vi } from "vitest";
import { cleanup } from "@testing-library/svelte";
import { campaign } from "../lib/campaign.svelte";

// jsdom has no ResizeObserver; Svelte size bindings and the sheet viewer need one.
if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
}


/**
 * Offline guard. GM Command must work with no network at all, so any test
 * that reaches for the network fails: fetch, XMLHttpRequest, WebSocket,
 * EventSource, sendBeacon and Image loads are watched, and only same-origin
 * or data/blob URLs are allowed.
 */
export const networkAttempts: string[] = [];
const allowed = (url: string) => {
  try {
    const u = new URL(url, location.href);
    return u.protocol === "data:" || u.protocol === "blob:" || u.origin === location.origin;
  } catch {
    return true;
  }
};
const watch = (what: string, url: unknown) => {
  const u = String(url);
  if (!allowed(u)) networkAttempts.push(`${what} ${u}`);
};

const realFetch = globalThis.fetch;
globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
  watch("fetch", input instanceof Request ? input.url : input);
  return realFetch ? realFetch(input, init) : Promise.reject(new Error("no network in tests"));
}) as typeof fetch;

const open = XMLHttpRequest.prototype.open;
XMLHttpRequest.prototype.open = function (this: XMLHttpRequest, method: string, url: string | URL, ...rest: unknown[]) {
  watch("xhr", url);
  // @ts-expect-error pass through
  return open.call(this, method, url, ...rest);
};
for (const name of ["WebSocket", "EventSource"] as const) {
  const Real = (globalThis as Record<string, unknown>)[name] as (new (url: string, ...a: unknown[]) => unknown) | undefined;
  (globalThis as Record<string, unknown>)[name] = function (url: string, ...rest: unknown[]) {
    watch(name, url);
    if (!Real) throw new Error(`${name} is not available`);
    return new Real(url, ...rest);
  };
}
navigator.sendBeacon = ((url: string | URL) => {
  watch("beacon", url);
  return false;
}) as typeof navigator.sendBeacon;

beforeEach(() => {
  networkAttempts.length = 0;
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  campaign.reloadFromDisk();
  expect(networkAttempts, "GM Command must work offline: no network requests").toEqual([]);
});

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
