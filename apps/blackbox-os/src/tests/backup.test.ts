import { describe, expect, it } from "vitest";
import { clearCache, makeBackup, parseBackup, restoreBackup } from "../lib/backup";

function store(init: Record<string, string> = {}, full = false) {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { if (full) throw new DOMException("full", "QuotaExceededError"); m.set(k, v); }, removeItem: (k: string) => void m.delete(k), get length() { return m.size; }, key: (i: number) => [...m.keys()][i] ?? null, m };
}

describe("backup", () => {
  const data = { "bb-os-profiles": "[1]", "bb-os-queue:k": "[2]", "blackbox-character-creator:characters": "[3]", "other-app": "x" };
  it("saves only Blackbox OS and creator keys, and restores them", () => {
    const b = makeBackup(store(data), new Date("2026-12-03T10:00:00Z"));
    expect(Object.keys(b.entries).sort()).toEqual(["bb-os-profiles", "bb-os-queue:k", "blackbox-character-creator:characters"]);
    const parsed = parseBackup(JSON.stringify(b));
    expect(typeof parsed).toBe("object");
    const target = store();
    expect(restoreBackup(target, parsed as never)).toBe("");
    expect(target.m.get("bb-os-queue:k")).toBe("[2]");
  });
  it("refuses other files, newer versions and foreign keys", () => {
    expect(parseBackup("nope")).toContain("not a Blackbox OS backup");
    expect(parseBackup(JSON.stringify({ format: "other" }))).toContain("not a Blackbox OS backup");
    expect(parseBackup(JSON.stringify({ format: "blackbox-os-backup", version: 99, entries: {} }))).toContain("newer version");
    const p = parseBackup(JSON.stringify({ format: "blackbox-os-backup", version: 1, entries: { "evil-key": "x", "bb-os-prefs": "{}" } }));
    expect(Object.keys((p as { entries: object }).entries)).toEqual(["bb-os-prefs"]);
  });
  it("reports a full disk instead of pretending the restore finished", () => {
    const err = restoreBackup(store({}, true), { format: "blackbox-os-backup", version: 1, savedAt: "", entries: { "bb-os-prefs": "{}" } });
    expect(err).toContain("ran out of space");
  });
  it("clear cache keeps profiles, queue, preferences and characters", () => {
    const s = store({ ...data, "bb-os-state:k": "{}", "bb-os-cat": "[]", "bb-os-prefs": "{}" });
    expect(clearCache(s)).toBe(2);
    expect([...s.m.keys()].sort()).toEqual(["blackbox-character-creator:characters", "bb-os-prefs", "bb-os-profiles", "bb-os-queue:k", "other-app"].sort());
  });
});

import { addFilesToBackup, evidenceFileIds, restoreFiles } from "../lib/backup";
import { memoryBlobs } from "../lib/blobs";

describe("backup of evidence files", () => {
  const withRecords = () => {
    const s = store();
    s.setItem("bb-os-evidence:ana", JSON.stringify({ version: 1, folders: [], records: [{ id: "e1" }, { id: "e2" }] }));
    s.setItem("bb-os-evidence:bo", JSON.stringify({ version: 1, folders: [], records: [{ id: "e3" }] }));
    return s;
  };
  it("includes the files of every character, reports ones that are missing, and restores them on a new phone", async () => {
    const s = withRecords();
    const blobs = memoryBlobs();
    await blobs.put("e1", new Blob(["hello"], { type: "text/plain" }));
    await blobs.put("e3", new Blob([new Uint8Array([0, 255, 7])], { type: "image/png" }));
    expect(evidenceFileIds(s).sort()).toEqual(["e1", "e2", "e3"]);
    const b = makeBackup(s);
    expect(await addFilesToBackup(b, s, blobs)).toEqual({ included: 2, missing: 1 });
    const again = parseBackup(JSON.stringify(b));
    if (typeof again === "string") throw new Error(again);
    const fresh = memoryBlobs();
    expect(await restoreFiles(fresh, again)).toBe("");
    expect(await (await fresh.get("e1"))!.text()).toBe("hello");
    expect((await fresh.get("e3"))!.type).toBe("image/png");
    expect(await fresh.get("e2")).toBeUndefined();
  });
  it("old backups without files still restore, and unsafe file ids are dropped", async () => {
    const old = parseBackup(JSON.stringify({ format: "blackbox-os-backup", version: 1, savedAt: "", entries: {} }));
    if (typeof old === "string") throw new Error(old);
    expect(await restoreFiles(memoryBlobs(), old)).toBe("");
    const bad = parseBackup(JSON.stringify({ format: "blackbox-os-backup", version: 1, savedAt: "", entries: {}, files: { "../x": { type: "a", data: "" }, ok1: { type: "a", data: "" } } }));
    if (typeof bad === "string") throw new Error(bad);
    expect(Object.keys(bad.files!)).toEqual(["ok1"]);
  });
  it("reports a full disk while restoring files", async () => {
    const b = parseBackup(JSON.stringify({ format: "blackbox-os-backup", version: 1, savedAt: "", entries: {}, files: { f1: { type: "text/plain", data: "aGk=" } } }));
    if (typeof b === "string") throw new Error(b);
    expect(await restoreFiles({ ...memoryBlobs(), put: async () => { throw new Error("quota"); } }, b)).toContain("ran out of space");
  });
});
