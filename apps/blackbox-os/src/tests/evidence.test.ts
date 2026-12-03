import { beforeAll, describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/svelte";
import App from "../App.svelte";
import { OsState } from "../lib/os.svelte";
import { memoryBlobs } from "../lib/blobs";
import {
  MAX_FILE_BYTES, addEvidenceFolder, addRecord, checkFile, deleteEvidenceFolder, emptyEvidence, isImage, loadEvidence, saveEvidence, visibleEvidence,
} from "../lib/evidence";

const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), get length() { return m.size; }, key: (i: number) => [...m.keys()][i] ?? null }; };
const go = (hash: string) => { location.hash = hash; window.dispatchEvent(new PopStateEvent("popstate")); };
const offline = (() => Promise.reject(new TypeError("offline"))) as never;
const meta = (id: string, over = {}) => ({ id, folder: "", title: "", description: "", source: "import" as const, name: "a.png", mime: "image/png", size: 10, ...over });

beforeAll(() => {
  (URL as unknown as { createObjectURL: () => string }).createObjectURL = () => "blob:test";
  (URL as unknown as { revokeObjectURL: () => void }).revokeObjectURL = () => {};
});

describe("evidence library", () => {
  it("saves, reloads and isolates by character", () => {
    const s = mem(); const b = emptyEvidence(); addRecord(b, meta("e1", { title: "Crate" }));
    expect(saveEvidence(s, "ana", b)).toBe(true);
    expect(loadEvidence(s, "ana").records[0]!.title).toBe("Crate");
    expect(loadEvidence(s, "bo").records).toEqual([]);
  });
  it("rejects empty and oversized files, and survives damaged data", () => {
    expect(checkFile({ size: 0, name: "x" })).toContain("empty");
    expect(checkFile({ size: MAX_FILE_BYTES + 1, name: "x" })).toContain("larger");
    expect(checkFile({ size: 5, name: "x" })).toBe("");
    const s = mem(); s.setItem("bb-os-evidence:x", "{{");
    expect(loadEvidence(s, "x").records).toEqual([]);
  });
  it("organizes into cases, searches annotations, and keeps records when a case is deleted", () => {
    const b = emptyEvidence();
    expect(addEvidenceFolder(b, "Docks")).toBe("");
    expect(addEvidenceFolder(b, "docks")).toContain("exists");
    addRecord(b, meta("e1", { folder: "Docks", title: "Manifest" })).notes.push("signed by Voss");
    addRecord(b, meta("e2", { title: "Map" }));
    expect(visibleEvidence(b, "Docks", "").map((r) => r.id)).toEqual(["e1"]);
    expect(visibleEvidence(b, null, "voss").map((r) => r.id)).toEqual(["e1"]);
    deleteEvidenceFolder(b, "Docks");
    expect(b.records.every((r) => r.folder === "")).toBe(true);
    expect(isImage({ mime: "", name: "scan.JPG" })).toBe(true);
    expect(isImage({ mime: "application/pdf", name: "a.pdf" })).toBe(false);
  });
});

describe("Evidence screen", () => {
  const setup = () => { const blobs = memoryBlobs(); const st = new OsState(mem(), offline, blobs); render(App, { state: st }); go("#/evidence"); return { st, blobs }; };
  const pick = async (testid: string, file: File) => {
    const input = screen.getByTestId(testid) as HTMLInputElement;
    Object.defineProperty(input, "files", { value: [file], configurable: true });
    await fireEvent.change(input);
  };

  it("takes a photo: preview, title, case, save; it is stored on the phone and kept after reopening", async () => {
    const { st, blobs } = setup();
    await waitFor(() => expect(screen.getByTestId("evidence-section")).toBeTruthy());
    await pick("evidence-camera", new File([new Uint8Array(2000)], "IMG_1.jpg", { type: "image/jpeg" }));
    await waitFor(() => expect(screen.getByTestId("evidence-draft")).toBeTruthy());
    await fireEvent.input(screen.getByTestId("draft-title"), { target: { value: "Handout 3" } });
    await fireEvent.click(screen.getByTestId("draft-save"));
    await waitFor(() => expect(screen.getByTestId("evidence-title")).toBeTruthy());
    expect(blobs.size()).toBe(1);
    const stored = JSON.parse(st.store.getItem("bb-os-evidence:device")!);
    expect(stored.records[0]).toMatchObject({ title: "Handout 3", source: "capture", mime: "image/jpeg", name: "IMG_1.jpg" });
    expect(await blobs.get(stored.records[0].id)).toBeTruthy();
    await fireEvent.click(screen.getByTestId("evidence-back"));
    expect(within(screen.getByTestId("evidence-item")).getByText("Handout 3")).toBeTruthy();
  });

  it("retake discards the draft without storing anything", async () => {
    const { st, blobs } = setup();
    await waitFor(() => expect(screen.getByTestId("evidence-import")).toBeTruthy());
    await pick("evidence-import", new File(["hello"], "note.txt", { type: "text/plain" }));
    await waitFor(() => expect(screen.getByTestId("draft-retake")).toBeTruthy());
    await fireEvent.click(screen.getByTestId("draft-retake"));
    expect(blobs.size()).toBe(0);
    expect(st.store.getItem("bb-os-evidence:device")).toBeNull();
  });

  it("annotates and deletes (asking twice), removing the file as well", async () => {
    const { st, blobs } = setup();
    await waitFor(() => expect(screen.getByTestId("evidence-import")).toBeTruthy());
    await pick("evidence-import", new File(["x"], "n.txt", { type: "text/plain" }));
    await fireEvent.click(await screen.findByTestId("draft-save"));
    await waitFor(() => expect(screen.getByTestId("evidence-note-text")).toBeTruthy());
    await fireEvent.input(screen.getByTestId("evidence-note-text"), { target: { value: "smells of diesel" } });
    await fireEvent.click(screen.getByTestId("evidence-note-add"));
    expect(JSON.parse(st.store.getItem("bb-os-evidence:device")!).records[0].notes).toEqual(["smells of diesel"]);
    await fireEvent.click(screen.getByTestId("evidence-delete"));
    expect(blobs.size()).toBe(1);
    await fireEvent.click(screen.getByTestId("evidence-delete"));
    await waitFor(() => expect(blobs.size()).toBe(0));
    expect(JSON.parse(st.store.getItem("bb-os-evidence:device")!).records).toEqual([]);
  });

  it("refuses an oversized file with a message and stores nothing", async () => {
    const { blobs } = setup();
    await waitFor(() => expect(screen.getByTestId("evidence-import")).toBeTruthy());
    const big = new File(["x"], "big.png", { type: "image/png" });
    Object.defineProperty(big, "size", { value: MAX_FILE_BYTES + 1 });
    await pick("evidence-import", big);
    await waitFor(() => expect(screen.getByTestId("evidence-error").textContent).toContain("larger"));
    expect(blobs.size()).toBe(0);
  });

  it("says so when the device cannot store the file", async () => {
    const blobs = { ...memoryBlobs(), put: async () => { throw new Error("quota"); } };
    render(App, { state: new OsState(mem(), offline, blobs) });
    go("#/evidence");
    await waitFor(() => expect(screen.getByTestId("evidence-import")).toBeTruthy());
    await pick("evidence-import", new File(["x"], "n.txt", { type: "text/plain" }));
    await fireEvent.click(await screen.findByTestId("draft-save"));
    await waitFor(() => expect(screen.getByTestId("evidence-error").textContent).toContain("could not store"));
    expect(screen.getByTestId("evidence-draft")).toBeTruthy();
  });
});
