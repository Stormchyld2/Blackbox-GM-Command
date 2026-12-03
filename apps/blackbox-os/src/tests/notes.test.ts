import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import App from "../App.svelte";
import { OsState } from "../lib/os.svelte";
import {
  JOURNAL, addFolder, addNote, deleteFolder, deleteNote, duplicateNote, emptyNotebook, loadNotebook, noteTitle,
  parseMarkdown, saveNotebook, toggleCheck, visibleNotes,
} from "../lib/notes";

const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), get length() { return m.size; }, key: (i: number) => [...m.keys()][i] ?? null }; };
const go = (hash: string) => { location.hash = hash; window.dispatchEvent(new PopStateEvent("popstate")); };

describe("notes library", () => {
  it("starts with the Session Journal folder and keeps it", () => {
    const nb = emptyNotebook();
    expect(nb.folders).toEqual([JOURNAL]);
    expect(deleteFolder(nb, JOURNAL)).toContain("stays");
    expect(nb.folders).toContain(JOURNAL);
  });
  it("saves, reloads, and isolates by scope", () => {
    const s = mem();
    const a = emptyNotebook(); addNote(a).title = "Mine";
    expect(saveNotebook(s, "tokA", a)).toBe(true);
    expect(loadNotebook(s, "tokA").notes[0]!.title).toBe("Mine");
    expect(loadNotebook(s, "tokB").notes).toEqual([]);
  });
  it("reports a failed save", () => {
    const full = { ...mem(), setItem: () => { throw new Error("quota"); } };
    expect(saveNotebook(full, "x", emptyNotebook())).toBe(false);
  });
  it("survives damaged stored data", () => {
    const s = mem(); s.setItem("bb-os-notes:x", "{nope");
    expect(loadNotebook(s, "x").notes).toEqual([]);
  });
  it("duplicates, deletes, and moves notes out of a deleted folder", () => {
    const nb = emptyNotebook();
    expect(addFolder(nb, "Clues")).toBe("");
    expect(addFolder(nb, "clues")).toContain("exists");
    expect(addFolder(nb, "  ")).toContain("name");
    const n = addNote(nb, "Clues"); n.title = "Dock"; n.body = "crate 4";
    const c = duplicateNote(nb, n.id)!;
    expect(c.title).toBe("Dock (copy)"); expect(c.body).toBe("crate 4"); expect(c.id).not.toBe(n.id);
    deleteFolder(nb, "Clues");
    expect(nb.notes.every((x) => x.folder === "")).toBe(true);
    deleteNote(nb, n.id);
    expect(nb.notes.length).toBe(1);
  });
  it("searches titles and bodies, filters by folder, and lists pinned first", () => {
    const nb = emptyNotebook();
    const a = addNote(nb, JOURNAL, 1); a.title = "Session 1"; a.body = "met the fixer";
    const b = addNote(nb, "", 2); b.title = "Shopping"; b.body = "rope";
    const c = addNote(nb, "", 3); c.title = "Old"; c.body = "ROPE ladder"; c.pinned = true;
    expect(visibleNotes(nb, { folder: null, query: "rope" }).map((n) => n.title)).toEqual(["Old", "Shopping"]);
    expect(visibleNotes(nb, { folder: JOURNAL, query: "" }).map((n) => n.title)).toEqual(["Session 1"]);
    expect(visibleNotes(nb, { folder: null, query: "fixer" }).length).toBe(1);
  });
  it("titles an untitled note from its first line", () => {
    const nb = emptyNotebook(); const n = addNote(nb); n.body = "\n## Safehouse keys";
    expect(noteTitle(n)).toBe("Safehouse keys");
  });
  it("parses headings, lists, checklists and tables, and never produces HTML", () => {
    const src = "# Plan\n\ntext **bold** and *it*\n\n- one\n- two\n\n1. a\n2. b\n\n- [ ] door\n- [x] van\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n<script>x</script>";
    const b = parseMarkdown(src);
    expect(b.map((x) => x.kind)).toEqual(["heading", "para", "list", "list", "check", "table", "para"]);
    expect(b[4]).toMatchObject({ kind: "check", items: [{ done: false }, { done: true }] });
    expect(b[5]).toMatchObject({ kind: "table", head: [[{ text: "A" }], [{ text: "B" }]] });
    expect(b[6]).toMatchObject({ kind: "para", inline: [{ text: "<script>x</script>" }] });
  });
  it("toggles one checklist line", () => {
    const t = "- [ ] a\n- [x] b";
    expect(toggleCheck(t, 0)).toBe("- [x] a\n- [x] b");
    expect(toggleCheck(toggleCheck(t, 1), 1)).toBe(t);
  });
});

describe("Notes screen", () => {
  const open = (state = new OsState(mem(), (() => Promise.reject(new TypeError("offline"))) as never)) => { render(App, { state }); return state; };

  it("works with no profile: write a note, it is saved as you type, and reappears after a restart", async () => {
    const st = open();
    go("#/notes");
    await waitFor(() => expect(screen.getByTestId("notes-section")).toBeTruthy());
    await fireEvent.click(screen.getByTestId("note-new"));
    await fireEvent.input(screen.getByTestId("note-title"), { target: { value: "Night job" } });
    await fireEvent.input(screen.getByTestId("note-body"), { target: { value: "- [ ] cut power" } });
    const stored = JSON.parse(st.store.getItem("bb-os-notes:device")!);
    expect(stored.notes[0]).toMatchObject({ title: "Night job", body: "- [ ] cut power" });
    // preview, tick the checklist, and the text changes in storage
    await fireEvent.click(screen.getByTestId("note-preview"));
    await fireEvent.click(screen.getByTestId("note-check"));
    expect(JSON.parse(st.store.getItem("bb-os-notes:device")!).notes[0].body).toBe("- [x] cut power");
    await fireEvent.click(screen.getByTestId("note-back"));
    expect(screen.getAllByTestId("note-item").length).toBe(1);
  });

  it("asks twice before deleting, and search narrows the list", async () => {
    const st = new OsState(mem(), (() => Promise.reject(new TypeError("offline"))) as never);
    const nb = emptyNotebook(); addNote(nb).title = "Alpha"; addNote(nb).title = "Beta";
    saveNotebook(st.store, "device", nb);
    open(st);
    go("#/notes");
    await waitFor(() => expect(screen.getAllByTestId("note-item").length).toBe(2));
    await fireEvent.input(screen.getByTestId("note-search"), { target: { value: "alp" } });
    expect(screen.getAllByTestId("note-item").length).toBe(1);
    await fireEvent.click(screen.getAllByTestId("note-item")[0]!.querySelector("button")!);
    await fireEvent.click(screen.getByTestId("note-delete"));
    expect(JSON.parse(st.store.getItem("bb-os-notes:device")!).notes.length).toBe(2);
    await fireEvent.click(screen.getByTestId("note-delete"));
    expect(JSON.parse(st.store.getItem("bb-os-notes:device")!).notes.map((n: { title: string }) => n.title)).toEqual(["Beta"]);
  });

  it("says so when the device cannot save", async () => {
    const m = mem();
    const st = new OsState({ ...m, setItem: (k: string, v: string) => { if (k.startsWith("bb-os-notes:")) throw new Error("quota"); m.setItem(k, v); } }, (() => Promise.reject(new TypeError("offline"))) as never);
    open(st);
    go("#/notes");
    await waitFor(() => expect(screen.getByTestId("note-new")).toBeTruthy());
    await fireEvent.click(screen.getByTestId("note-new"));
    await waitFor(() => expect(screen.getByTestId("notes-error").textContent).toContain("could not save"));
  });
});
