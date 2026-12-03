import { describe, expect, it } from "vitest";
import {
  AssetStore, RevisionCounter, assetRefs, isStale, memoryBackend, missingAssets, newEpoch, sha256Hex, stampView, staleAssetIds,
} from "./index";

const ID = (c: string) => c.repeat(64);

describe("view stamps", () => {
  it("keeps a revision while content is unchanged and bumps it on change, per character", () => {
    const c = new RevisionCounter("e1");
    expect(c.next("a", "x")).toBe(1);
    expect(c.next("a", "x")).toBe(1);
    expect(c.next("a", "y")).toBe(2);
    expect(c.next("b", "x")).toBe(1);
  });
  it("adds the stamp without changing existing fields", () => {
    const v = stampView({ balance: 5 }, { era: "advanced", day: 3, revision: 1, epoch: "e" });
    expect(v.balance).toBe(5);
    expect(v.sync.day).toBe(3);
  });
  it("treats lower revision in the same epoch as stale, and a new epoch as fresh", () => {
    const held = { era: "x", day: 1, revision: 5, epoch: "e1" };
    expect(isStale(held, { ...held, revision: 4 })).toBe(true);
    expect(isStale(held, { ...held, revision: 5 })).toBe(false);
    expect(isStale(held, { ...held, revision: 1, epoch: "e2" })).toBe(false);
    expect(isStale(undefined, held)).toBe(false);
  });
  it("makes 12-hex epochs", () => expect(newEpoch()).toMatch(/^[0-9a-f]{12}$/));
});

describe("asset refs", () => {
  it("drops malformed, unsafe and oversize manifest entries and never throws", () => {
    const refs = assetRefs([
      { id: ID("a"), mime: "image/png", size: 10 },
      { id: "short", mime: "image/png", size: 10 },
      { id: ID("b"), mime: "image/svg+xml", size: 10 },
      { id: ID("c"), mime: "text/html", size: 10 },
      { id: ID("d"), mime: "image/png", size: 0 },
      { id: ID("e"), mime: "image/png", size: 9 * 1024 * 1024 },
      null, 7,
    ]);
    expect(refs.map((r) => r.id)).toEqual([ID("a")]);
    expect(assetRefs("nope")).toEqual([]);
  });
  it("downloads only what is missing and prunes what is no longer granted", () => {
    const refs = assetRefs([{ id: ID("a"), mime: "image/png", size: 1 }, { id: ID("b"), mime: "application/pdf", size: 1 }]);
    expect(missingAssets(refs, [ID("a")]).map((r) => r.id)).toEqual([ID("b")]);
    expect(staleAssetIds(refs, [ID("a"), ID("z")])).toEqual([ID("z")]);
  });
  it("hashes to the standard SHA-256 hex", async () => {
    expect(await sha256Hex(new TextEncoder().encode("abc"))).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});

describe("asset store", () => {
  const ref = { id: ID("a"), mime: "image/png", size: 3 };
  it("saves, reads back and prunes", async () => {
    const s = new AssetStore(memoryBackend());
    await s.save(ref, new Blob([new Uint8Array(3)]));
    expect((await s.get(ref.id))?.size).toBe(3);
    expect(await s.prune([])).toBe(1);
    expect(await s.get(ref.id)).toBeUndefined();
  });
  it("rejects bad ids and size mismatches", async () => {
    const s = new AssetStore(memoryBackend());
    await expect(s.save({ ...ref, id: "../x" }, new Blob([new Uint8Array(3)]))).rejects.toThrow();
    await expect(s.save(ref, new Blob([new Uint8Array(4)]))).rejects.toThrow();
    expect(await s.get("../x")).toBeUndefined();
  });
  it("surfaces a full-disk failure instead of swallowing it", async () => {
    const full = { ...memoryBackend(), put: async () => { throw new DOMException("full", "QuotaExceededError"); } };
    await expect(new AssetStore(full).save(ref, new Blob([new Uint8Array(3)]))).rejects.toThrow("full");
  });
});
