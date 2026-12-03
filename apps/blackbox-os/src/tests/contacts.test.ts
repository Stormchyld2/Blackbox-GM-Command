import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import App from "../App.svelte";
import { OsState } from "../lib/os.svelte";
import { addContact, bookTitle, deleteContact, emptyBook, loadContacts, relationshipLabels, saveContacts, visibleContacts } from "../lib/contacts";

const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), get length() { return m.size; }, key: (i: number) => [...m.keys()][i] ?? null }; };
const go = (hash: string) => { location.hash = hash; window.dispatchEvent(new PopStateEvent("popstate")); };
const offline = (() => Promise.reject(new TypeError("offline"))) as never;

describe("contacts library", () => {
  it("saves, reloads and isolates by profile", () => {
    const s = mem();
    const a = emptyBook(); addContact(a).name = "Mara";
    expect(saveContacts(s, "tokA", a)).toBe(true);
    expect(loadContacts(s, "tokA").contacts[0]!.name).toBe("Mara");
    expect(loadContacts(s, "tokB").contacts).toEqual([]);
  });
  it("survives damaged data and reports a failed save", () => {
    const s = mem(); s.setItem("bb-os-contacts:x", "[[");
    expect(loadContacts(s, "x").contacts).toEqual([]);
    expect(saveContacts({ ...mem(), setItem: () => { throw new Error("quota"); } }, "x", emptyBook())).toBe(false);
  });
  it("searches every field, filters by relationship and favorites, and lists favorites first", () => {
    const b = emptyBook();
    const a = addContact(b); a.name = "Zed"; a.relationship = "Fixer"; a.location = "Harbor";
    const c = addContact(b); c.name = "Abel"; c.relationship = "Ally"; c.notes = "owes a favor";
    const o = addContact(b, "organization"); o.name = "Dock Union"; o.relationship = "Ally"; o.favorite = true;
    expect(visibleContacts(b, { query: "", relationship: "", favoritesOnly: false }).map((x) => x.name)).toEqual(["Dock Union", "Abel", "Zed"]);
    expect(visibleContacts(b, { query: "harbor", relationship: "", favoritesOnly: false }).map((x) => x.name)).toEqual(["Zed"]);
    expect(visibleContacts(b, { query: "favor", relationship: "", favoritesOnly: false }).map((x) => x.name)).toEqual(["Abel"]);
    expect(visibleContacts(b, { query: "", relationship: "Ally", favoritesOnly: false }).length).toBe(2);
    expect(visibleContacts(b, { query: "", relationship: "", favoritesOnly: true }).map((x) => x.name)).toEqual(["Dock Union"]);
    expect(relationshipLabels(b)).toEqual(["Ally", "Fixer"]);
    deleteContact(b, a.id);
    expect(b.contacts.length).toBe(2);
  });
  it("only changes wording by era", () => {
    expect(bookTitle("dead-zone")).toContain("settlement");
    expect(bookTitle("core")).toBe("Address book");
  });
});

describe("Contacts screen", () => {
  it("creates and edits a personal contact offline, saved as you type", async () => {
    const st = new OsState(mem(), offline);
    render(App, { state: st });
    go("#/contacts");
    await waitFor(() => expect(screen.getByTestId("contacts-section")).toBeTruthy());
    await fireEvent.click(screen.getByTestId("contact-new-person"));
    await fireEvent.input(screen.getByTestId("contact-name"), { target: { value: "Mara Voss" } });
    await fireEvent.input(screen.getByTestId("contact-relationship"), { target: { value: "Fixer" } });
    await fireEvent.input(screen.getByTestId("contact-reach"), { target: { value: "555-0142" } });
    await fireEvent.click(screen.getByTestId("contact-fav"));
    expect(JSON.parse(st.store.getItem("bb-os-contacts:device")!).contacts[0]).toMatchObject({ name: "Mara Voss", relationship: "Fixer", reach: "555-0142", favorite: true });
    await fireEvent.click(screen.getByTestId("contact-back"));
    expect(screen.getByTestId("contact-item").textContent).toContain("Mara Voss");
    await fireEvent.input(screen.getByTestId("contact-search"), { target: { value: "zzz" } });
    expect(screen.getByTestId("contacts-empty")).toBeTruthy();
  });
  it("asks twice before deleting", async () => {
    const st = new OsState(mem(), offline);
    const b = emptyBook(); addContact(b).name = "Gone";
    saveContacts(st.store, "device", b);
    render(App, { state: st });
    go("#/contacts");
    await waitFor(() => expect(screen.getByTestId("contact-item")).toBeTruthy());
    await fireEvent.click(screen.getByTestId("contact-item").querySelector("button")!);
    await fireEvent.click(screen.getByTestId("contact-delete"));
    expect(JSON.parse(st.store.getItem("bb-os-contacts:device")!).contacts.length).toBe(1);
    await fireEvent.click(screen.getByTestId("contact-delete"));
    expect(JSON.parse(st.store.getItem("bb-os-contacts:device")!).contacts.length).toBe(0);
  });
});
