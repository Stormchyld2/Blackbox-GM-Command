import { beforeAll, describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import App from "../App.svelte";
import { OsState } from "../lib/os.svelte";
import { memoryBlobs } from "../lib/blobs";
import { assetKey, downloadAssets } from "../lib/assets";
import { sha256Hex } from "@blackbox/synchronization";

const mem = (init: Record<string, string> = {}) => { const m = new Map<string, string>(Object.entries(init)); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), get length() { return m.size; }, key: (i: number) => [...m.keys()][i] ?? null }; };
const go = (hash: string) => { location.hash = hash; window.dispatchEvent(new PopStateEvent("popstate")); };
const key = "tokenAAAAAAAA";
const BYTES = new Uint8Array([137, 80, 78, 71, 9, 9, 9, 9]);
let ID = "";
beforeAll(async () => {
  ID = await sha256Hex(BYTES);
  (URL as unknown as { createObjectURL: () => string }).createObjectURL = () => "blob:test";
  (URL as unknown as { revokeObjectURL: () => void }).revokeObjectURL = () => {};
});
const view = (o: Record<string, unknown> = {}) => ({ name: "Ana", campaignId: "c1", characterId: "ana", balances: { bank: 0, cash: 0, accessible: 0 }, sync: { era: "core", day: 1, revision: 1, epoch: "e" }, ...o });
const evidence = () => [{ id: "h1", title: "Manifest", body: "Crate 4 left at dawn.", assets: [{ id: ID, mime: "image/png", size: BYTES.length }] }];
const store = (v: unknown) => mem({ "bb-os-profiles": JSON.stringify([{ token: key, base: "http://x", name: "" }]), ["bb-os-state:" + key]: JSON.stringify(v) });
const offline = () => Promise.reject(new TypeError("offline"));

describe("downloading shared files", () => {
  const ok = (bytes: Uint8Array, type = "image/png") => async () => ({ ok: true, status: 200, json: async () => ({}), blob: async () => new Blob([bytes as BlobPart], { type }) });
  it("downloads a granted file once, checked against its hash, and does nothing when it is already held", async () => {
    const blobs = memoryBlobs();
    let calls = 0;
    const get = async (...a: Parameters<ReturnType<typeof ok>>) => { calls++; return ok(BYTES)(...a); };
    expect(await downloadAssets(get as never, "http://x/", key, evidence(), blobs)).toBe(0);
    expect(blobs.size()).toBe(1);
    expect(await blobs.get(assetKey(ID))).toBeTruthy();
    expect(await downloadAssets(get as never, "http://x", key, evidence(), blobs)).toBe(0);
    expect(calls).toBe(1);
  });
  it("drops a file that does not match its announced hash or size and reports it missing", async () => {
    const blobs = memoryBlobs();
    expect(await downloadAssets(ok(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8])) as never, "http://x", key, evidence(), blobs)).toBe(1);
    expect(await downloadAssets(ok(new Uint8Array([1, 2])) as never, "http://x", key, evidence(), blobs)).toBe(1);
    expect(blobs.size()).toBe(0);
  });
  it("offline or refused leaves the file for the next sync", async () => {
    const blobs = memoryBlobs();
    expect(await downloadAssets((async () => { throw new TypeError("offline"); }) as never, "http://x", key, evidence(), blobs)).toBe(1);
    expect(await downloadAssets((async () => ({ ok: false, status: 404, json: async () => ({}) })) as never, "http://x", key, evidence(), blobs)).toBe(1);
    expect(await downloadAssets(null, "http://x", key, evidence(), blobs)).toBe(1);
  });
  it("only asks for well-formed ids", async () => {
    let calls = 0;
    const bad = [{ id: "e1", title: "x", body: "", assets: [{ id: "../../etc/passwd", mime: "image/png", size: 8 }] }];
    expect(await downloadAssets((async () => { calls++; return { ok: true, status: 200, json: async () => ({}) }; }) as never, "http://x", key, bad, memoryBlobs())).toBe(0);
    expect(calls).toBe(0);
  });
});

describe("shared evidence and contacts on the phone", () => {
  it("polling downloads the shared file and the Evidence screen shows what the GM shared", async () => {
    const blobs = memoryBlobs();
    const fetchFn = async (url: string) => {
      if (url.endsWith("/api/state")) return { ok: true, status: 200, json: async () => view({ evidence: evidence(), contacts: [] }) };
      return { ok: true, status: 200, json: async () => ({}), blob: async () => new Blob([BYTES as BlobPart], { type: "image/png" }) };
    };
    const os = new OsState(store(view()), fetchFn as never, blobs);
    render(App, { state: os });
    go("#/evidence");
    await waitFor(() => expect(screen.getByTestId("gm-evidence")).toBeTruthy());
    await waitFor(() => expect(screen.getByTestId("gm-evidence-item").textContent).toContain("Crate 4 left at dawn."));
    await waitFor(() => expect(screen.getByTestId("gm-evidence-image")).toBeTruthy());
    expect(os.filesMissing).toBe(0);
  });
  it("shows a pending file honestly when it has not downloaded, and works offline from the cached view", async () => {
    render(App, { state: new OsState(store(view({ evidence: evidence() })), offline as never, memoryBlobs()) });
    go("#/evidence");
    await waitFor(() => expect(screen.getByTestId("gm-evidence-item")).toBeTruthy());
    expect(screen.getByTestId("gm-evidence-pending").textContent).toContain("needs GM Command");
  });
  it("says so for an older GM Command, and for nothing shared yet", async () => {
    render(App, { state: new OsState(store(view()), offline as never, memoryBlobs()) });
    go("#/evidence");
    await waitFor(() => expect(screen.getByTestId("gm-evidence").textContent).toContain("does not share evidence yet"));
  });
  it("lists the contacts the GM shared, read-only, with private observations that are kept", async () => {
    const contacts = [{ id: "n1", name: "Mara Voss", occupation: "Harbor clerk", affiliation: "Port office", reach: "Pier 3", location: "Port Aldane" }];
    const st = store(view({ evidence: [], contacts }));
    render(App, { state: new OsState(st, offline as never, memoryBlobs()) });
    go("#/contacts");
    await waitFor(() => expect(screen.getByTestId("gm-contact").textContent).toContain("Mara Voss"));
    expect(screen.getByTestId("gm-contact").textContent).toContain("Pier 3");
    await fireEvent.input(screen.getByTestId("gm-contact-note"), { target: { value: "Seemed nervous" } });
    expect(JSON.parse(st.getItem("bb-os-gmcontacts:tokenAAAAAAAA")!)).toEqual({ n1: "Seemed nervous" });
  });
  it("shows the clues the GM shared in Evidence, with only the player-facing text", async () => {
    const clues = [{ id: "c1", title: "Torn ledger page", text: "Three crates are marked in red.", where: "Behind the dock office" }];
    render(App, { state: new OsState(store(view({ evidence: [], clues })), offline as never, memoryBlobs()) });
    go("#/evidence");
    await waitFor(() => expect(screen.getByTestId("gm-clue").textContent).toContain("Torn ledger page"));
    expect(screen.getByTestId("gm-clue").textContent).toContain("Three crates are marked in red.");
    expect(screen.getByTestId("gm-clue").textContent).toContain("Behind the dock office");
  });
  it("no GM section without a profile", async () => {
    render(App, { state: new OsState(mem(), offline as never, memoryBlobs()) });
    go("#/contacts");
    await waitFor(() => expect(screen.getByTestId("contacts-section")).toBeTruthy());
    expect(screen.queryByTestId("gm-contacts")).toBeNull();
  });
});
