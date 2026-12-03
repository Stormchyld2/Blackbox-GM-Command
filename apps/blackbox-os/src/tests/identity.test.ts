import { describe, expect, it } from "vitest";
import { OsState } from "../lib/os.svelte";
import { adoptLegacy, linkCharacter, loadLinks, tokenOwner } from "../lib/identity";
import { addNote, emptyNotebook, loadNotebook, saveNotebook } from "../lib/notes";

const mem = (init: Record<string, string> = {}) => { const m = new Map<string, string>(Object.entries(init)); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), get length() { return m.size; }, key: (i: number) => [...m.keys()][i] ?? null, m }; };
const offline = (() => Promise.reject(new TypeError("offline"))) as never;
const T1 = "tokenAAAAAAAA", T2 = "tokenBBBBBBBB";
const link = (t: string) => `http://192.168.1.5:8788/player.html?t=${t}`;
const ana = { id: "ana", name: "Ana Reyes", occupation: "Medic" };
const bo = { id: "bo", name: "Bo Tran", occupation: "Pilot" };

describe("character is the profile", () => {
  it("a link added with a character active attaches to that character", () => {
    const s = mem();
    const os = new OsState(s, offline);
    os.setRoster([ana, bo]);
    expect(os.add(link(T1))).toBe("");
    expect(os.characterId).toBe("ana");
    expect(os.linkOf("ana")?.token).toBe(T1);
    expect(os.linkOf("bo")).toBeUndefined();
    expect(os.active).toBe(T1);
    expect(os.looseProfiles).toEqual([]);
  });

  it("switching characters switches link, view and queue; an unlinked character shows no link", () => {
    const s = mem({ ["bb-os-queue:" + T1]: "[{}]" });
    const os = new OsState(s, offline);
    os.setRoster([ana, bo]);
    os.add(link(T1));
    expect(os.pending).toBe(1);
    os.selectCharacter("bo");
    expect(os.characterId).toBe("bo");
    expect(os.active).toBe("");
    expect(os.profile).toBeUndefined();
    expect(os.pending).toBe(0);
    os.add(link(T2));
    expect(os.active).toBe(T2);
    os.selectCharacter("ana");
    expect(os.active).toBe(T1);
    expect(os.pending).toBe(1);
    // the finance page reads the shared active key, which follows
    expect(s.getItem("bb-os-active")).toBe(T1);
  });

  it("refuses a link that already belongs to another character, and leaves no stray profile", () => {
    const os = new OsState(mem(), offline);
    os.setRoster([ana, bo]);
    os.add(link(T1));
    os.selectCharacter("bo");
    expect(os.add(link(T1))).toContain("already belongs");
    expect(os.linkOf("bo")).toBeUndefined();
    expect(os.profiles.length).toBe(1);
  });

  it("keeps notes and contacts per character", () => {
    const s = mem();
    const os = new OsState(s, offline);
    os.setRoster([ana, bo]);
    expect(os.scope).toBe("ana");
    const nb = emptyNotebook(); addNote(nb).title = "Ana only";
    saveNotebook(s, os.scope, nb);
    os.selectCharacter("bo");
    expect(os.scope).toBe("bo");
    expect(loadNotebook(s, os.scope).notes).toEqual([]);
    os.selectCharacter("ana");
    expect(loadNotebook(s, os.scope).notes[0]!.title).toBe("Ana only");
  });

  it("disconnecting removes the GM link and its queue but keeps the character's notes", () => {
    const s = mem({ ["bb-os-queue:" + T1]: "[{}]", ["bb-os-state:" + T1]: "{}" });
    const os = new OsState(s, offline);
    os.setRoster([ana]);
    os.add(link(T1));
    const nb = emptyNotebook(); addNote(nb).title = "keep";
    saveNotebook(s, "ana", nb);
    os.disconnect("ana");
    expect(os.linkOf("ana")).toBeUndefined();
    expect(s.getItem("bb-os-queue:" + T1)).toBeNull();
    expect(s.getItem("bb-os-state:" + T1)).toBeNull();
    expect(loadLinks(s)).toEqual({});
    expect(loadNotebook(s, "ana").notes.length).toBe(1);
  });

  it("drops a link record when its character is deleted, without deleting the GM profile data", () => {
    const s = mem({ "bb-os-profiles": JSON.stringify([{ token: T1, base: "http://x", name: "" }]), ["bb-os-queue:" + T1]: "[{}]" });
    const os = new OsState(s, offline);
    os.setRoster([ana]);
    os.attach("ana", T1);
    os.setRoster([bo]);
    expect(loadLinks(s)).toEqual({});
    expect(s.getItem("bb-os-queue:" + T1)).toBe("[{}]");
    expect(os.looseProfiles.map((p) => p.token)).toEqual([T1]);
  });
});

describe("migration of links made before the character was the profile", () => {
  const old = (extra: Record<string, string> = {}) => mem({
    "bb-os-profiles": JSON.stringify([{ token: T1, base: "http://x", name: "" }]),
    "bb-os-active": T1, ["bb-os-queue:" + T1]: "[{},{}]", ["bb-os-state:" + T1]: JSON.stringify({ name: "Ana Reyes", characterId: "ana" }), ...extra,
  });

  it("with no characters the old link works exactly as before", () => {
    const os = new OsState(old(), offline);
    expect(os.active).toBe(T1);
    expect(os.pending).toBe(2);
    expect(os.looseProfiles.length).toBe(1);
  });

  it("when the phone holds the sheet GM Command issued the link for, the link attaches to it by itself, with nothing lost", () => {
    const s = old();
    const os = new OsState(s, offline);
    os.setRoster([bo, ana]);
    expect(os.linkOf("ana")?.token).toBe(T1);
    expect(os.linkOf("bo")).toBeUndefined();
    expect(s.getItem("bb-os-queue:" + T1)).toBe("[{},{}]");
    expect(JSON.parse(s.getItem("bb-os-state:" + T1)!).name).toBe("Ana Reyes");
    expect(os.looseProfiles).toEqual([]);
  });

  it("an unrelated sheet does not take the link unasked; the player attaches it", () => {
    const s = old();
    const os = new OsState(s, offline);
    os.setRoster([bo]);
    expect(os.linkOf("bo")).toBeUndefined();
    expect(os.looseProfiles.length).toBe(1);
    expect(os.attach("bo", T1)).toBe("");
    expect(os.active).toBe(T1);
    expect(os.pending).toBe(2);
  });

  it("notes made with no profile move to the first character as a copy, once, and are never deleted", () => {
    const s = mem();
    const nb = emptyNotebook(); addNote(nb).title = "before";
    saveNotebook(s, "device", nb);
    const os = new OsState(s, offline);
    os.setRoster([ana, bo]);
    expect(loadNotebook(s, "ana").notes[0]!.title).toBe("before");
    expect(loadNotebook(s, "device").notes.length).toBe(1);
    os.selectCharacter("bo");
    expect(loadNotebook(s, "bo").notes).toEqual([]);
  });

  it("notes kept under an old link's key follow the link to its character", () => {
    const s = old();
    const nb = emptyNotebook(); addNote(nb).title = "under link";
    saveNotebook(s, T1, nb);
    const os = new OsState(s, offline);
    os.setRoster([bo]);
    os.attach("bo", T1);
    expect(loadNotebook(s, "bo").notes[0]!.title).toBe("under link");
    expect(loadNotebook(s, T1).notes.length).toBe(1);
  });
});

describe("identity helpers", () => {
  it("one link per character, one character per link", () => {
    const s = mem();
    expect(linkCharacter(s, "a", T1)).toBe("");
    expect(tokenOwner(s, T1)).toBe("a");
    expect(linkCharacter(s, "b", T1)).toContain("already belongs");
    expect(linkCharacter(s, "a", T2)).toBe("");
    expect(loadLinks(s)).toEqual({ a: T2 });
  });
  it("never adopts onto the device scope, and never overwrites a character's own data", () => {
    const s = mem();
    const mine = emptyNotebook(); addNote(mine).title = "mine";
    saveNotebook(s, "ana", mine);
    const dev = emptyNotebook(); addNote(dev).title = "device";
    saveNotebook(s, "device", dev);
    expect(adoptLegacy(s, "device", ["x"])).toBe(false);
    expect(adoptLegacy(s, "ana", ["device"])).toBe(false);
    expect(loadNotebook(s, "ana").notes[0]!.title).toBe("mine");
  });
});

import { fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import { characters } from "@blackbox/creator-ui";
import App from "../App.svelte";

describe("screens", () => {
  it("the home widget switches between the characters on the phone and Settings lists them with their link state", async () => {
    characters.list = [];
    characters.add({ name: "Ana Reyes", occupation: "Medic" });
    characters.add({ name: "Bo Tran", occupation: "Pilot" });
    const os = new OsState(mem(), offline);
    render(App, { state: os });
    await waitFor(() => expect(screen.getByTestId("character-switch")).toBeTruthy());
    expect(screen.getByTestId("widget-profile").textContent).toContain("Bo Tran");
    await fireEvent.change(screen.getByTestId("character-switch"), { target: { value: characters.list[0]!.id } });
    await waitFor(() => expect(screen.getByTestId("widget-profile").textContent).toContain("Ana Reyes"));
    location.hash = "#/settings/profiles"; window.dispatchEvent(new PopStateEvent("popstate"));
    await waitFor(() => expect(screen.getAllByTestId("character-row").length).toBe(2));
    expect(screen.getAllByTestId("character-row")[0]!.textContent).toContain("Not linked to GM Command");
  });
});
