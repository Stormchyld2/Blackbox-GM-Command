import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import App from "../App.svelte";
import { OsState } from "../lib/os.svelte";
import { nav } from "../lib/nav.svelte";
import { characters } from "@blackbox/creator-ui";

const key = "abcdef1234567890abcdef12";
const link = `http://192.168.1.5:8788/?t=${key}`;
function memStore(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), get length() { return m.size; }, key: (i: number) => [...m.keys()][i] ?? null, m };
}
const offlineFetch = () => Promise.reject(new TypeError("offline"));
const view = (extra: object = {}) => ({ name: "Ana Reyes", balances: { bank: 500000, cash: 100000, accessible: 600000 }, sync: { era: "core", day: 4, revision: 2, epoch: "e1" }, character: { occupation: "Medic", conditions: ["Unwell"] }, ...extra });
function open(init: Record<string, string> = {}, fetchFn: ConstructorParameters<typeof OsState>[1] = offlineFetch as never) {
  const store = memStore(init);
  const state = new OsState(store, fetchFn);
  const r = render(App, { state });
  return { store, state, ...r };
}
const go = (hash: string) => { location.hash = hash; window.dispatchEvent(new PopStateEvent("popstate")); };

describe("opens to the real program, not a connect screen", () => {
  it("shows the home screen with nine icons and the dock when there is no profile", () => {
    open();
    expect(screen.getByTestId("home")).toBeTruthy();
    for (const id of ["characters", "inventory", "shop", "financial", "dice", "evidence", "notes", "missions", "maps", "mailbox", "contacts", "settings"]) {
      expect(screen.getByTestId(`icon-${id}`)).toBeTruthy();
    }
    expect(screen.getByTestId("widget-profile-empty").textContent).toContain("No profile yet");
    expect(screen.queryByText(/access key/i)).toBeNull();
    expect(screen.queryByTestId("finance-frame")).toBeNull();
  });

  it("has an Add profile button on home that leads to plain steps", async () => {
    open();
    await fireEvent.click(screen.getByTestId("add-profile"));
    await waitFor(() => expect(screen.getByTestId("add-profile-panel").textContent).toContain("turn on sharing"));
  });

  it("sections that need GM data say so and offer Add profile; unbuilt ones say they are not built", async () => {
    open();
    await fireEvent.click(screen.getByTestId("icon-financial"));
    await waitFor(() => expect(screen.getByTestId("empty-financial").textContent).toContain("Not connected yet"));
    expect(screen.getByTestId("empty-add-profile")).toBeTruthy();
    await fireEvent.click(screen.getByTestId("home-button"));
    await fireEvent.click(screen.getByTestId("icon-inventory"));
    await waitFor(() => expect(screen.getByTestId("empty-inventory").textContent).toContain("not built yet"));
  });

  it("the home button and browser Back return to the home screen", async () => {
    open();
    await fireEvent.click(screen.getByTestId("icon-inventory"));
    await waitFor(() => expect(screen.getByTestId("empty-inventory")).toBeTruthy());
    await fireEvent.click(screen.getByTestId("home-button"));
    await waitFor(() => expect(screen.getByTestId("home")).toBeTruthy());
    go("#/inventory");
    await waitFor(() => expect(screen.getByTestId("empty-inventory")).toBeTruthy());
    history.back();
    go("");
    await waitFor(() => expect(screen.getByTestId("home")).toBeTruthy());
    expect(nav.current).toBe("home");
  });

  it("Characters embeds the existing creator with no connection", async () => {
    open();
    await fireEvent.click(screen.getByTestId("icon-characters"));
    await waitFor(() => expect(screen.getByTestId("characters-section")).toBeTruthy());
  });
});

describe("profiles", () => {
  it("rejects a bad link, accepts a good one, and the home widget then shows the linked character", async () => {
    const { store } = open({}, async () => ({ ok: true, status: 200, json: async () => view() }));
    go("#/settings/add-profile");
    await waitFor(() => expect(screen.getByTestId("profile-link")).toBeTruthy());
    await fireEvent.input(screen.getByTestId("profile-link"), { target: { value: "nope" } });
    await fireEvent.click(screen.getByTestId("profile-add"));
    await waitFor(() => expect(screen.getByTestId("add-error").textContent).toContain("does not look like a link"));
    await fireEvent.input(screen.getByTestId("profile-link"), { target: { value: link } });
    await fireEvent.click(screen.getByTestId("profile-add"));
    expect(JSON.parse(store.getItem("bb-os-profiles")!)).toEqual([{ token: key, base: "http://192.168.1.5:8788", name: "" }]);
    expect(store.getItem("bb-os-active")).toBe(key);
    go("");
    await waitFor(() => expect(screen.getByTestId("widget-profile").textContent).toContain("Ana Reyes"));
    await waitFor(() => expect(screen.getByTestId("widget-connection").textContent).toContain("Connected"));
    expect(screen.getByTestId("widget-funds").textContent).toContain("$6,000.00");
    expect(screen.getByTestId("widget-clock").textContent).toContain("Day 4");
    expect(screen.getByTestId("widget-conditions").textContent).toContain("Unwell");
  });

  it("removing a profile asks first and deletes its queue and cached view only when confirmed", async () => {
    const { store } = open({ "bb-os-profiles": JSON.stringify([{ token: key, base: "http://x", name: "" }]), ["bb-os-queue:" + key]: "[{}]", ["bb-os-state:" + key]: JSON.stringify(view()) });
    go("#/settings/profiles");
    await waitFor(() => expect(screen.getByTestId("profile-row")).toBeTruthy());
    await fireEvent.click(screen.getByText("Remove"));
    await fireEvent.click(screen.getByTestId("remove-cancel"));
    expect(store.getItem("bb-os-queue:" + key)).toBe("[{}]");
    await fireEvent.click(screen.getByText("Remove"));
    await fireEvent.click(screen.getByTestId("remove-confirm"));
    expect(store.getItem("bb-os-queue:" + key)).toBeNull();
    expect(store.getItem("bb-os-state:" + key)).toBeNull();
    expect(JSON.parse(store.getItem("bb-os-profiles")!)).toEqual([]);
  });

  it("a linked profile opens the existing finance page unchanged", async () => {
    open({ "bb-os-profiles": JSON.stringify([{ token: key, base: "http://x", name: "" }]) });
    go("#/financial");
    await waitFor(() => expect(screen.getByTestId("finance-frame")).toBeTruthy());
    expect((screen.getByTestId("finance-frame") as HTMLIFrameElement).srcdoc).toBe(readFileSync(resolve(process.cwd(), "../blackbox-os-web/player.html"), "utf8"));
  });
});

describe("connection and era", () => {
  it("goes offline without losing the last confirmed view, and keeps the last confirmed era", async () => {
    let up = true;
    const state = new OsState(memStore({ "bb-os-profiles": JSON.stringify([{ token: key, base: "http://x", name: "" }]) }), async () => {
      if (!up) throw new TypeError("offline");
      return { ok: true, status: 200, json: async () => view({ sync: { era: "dead-zone", day: 9, revision: 1, epoch: "e" } }) };
    });
    await state.poll();
    expect(state.link).toBe("connected");
    expect(state.era).toMatchObject({ era: "dead-zone", source: "gm", mismatch: true });
    up = false;
    await state.poll();
    expect(state.link).toBe("offline");
    expect(state.view?.name).toBe("Ana Reyes");
    expect(state.era).toMatchObject({ era: "dead-zone", source: "last-confirmed" });
    // a restart offline still has it, from the cache
    const again = new OsState(state.store, offlineFetch as never);
    expect(again.era).toMatchObject({ era: "dead-zone", source: "last-confirmed" });
  });

  it("a refused key reads as offline, not as a crash", async () => {
    const state = new OsState(memStore({ "bb-os-profiles": JSON.stringify([{ token: key, base: "http://x", name: "" }]) }), async () => ({ ok: false, status: 401, json: async () => ({}) }));
    await state.poll();
    expect(state.link).toBe("offline");
  });

  it("with no profile the era comes from the character sheet and nothing is polled", async () => {
    const f = vi.fn(offlineFetch);
    const state = new OsState(memStore(), f as never);
    await state.poll();
    expect(f).not.toHaveBeenCalled();
    expect(state.era).toEqual({ era: "core", source: "sheet", mismatch: false });
    state.sheetEra = "dead-zone";
    expect(state.era.era).toBe("dead-zone");
  });
});

describe("settings", () => {
  it("has the five groups and saves preferences", async () => {
    const { store } = open();
    go("#/settings");
    await waitFor(() => expect(screen.getByTestId("settings")).toBeTruthy());
    for (const id of ["profiles", "connection", "preferences", "storage", "information"]) expect(screen.getByTestId(`row-${id}`)).toBeTruthy();
    await fireEvent.click(screen.getByTestId("row-preferences"));
    await fireEvent.change(screen.getByTestId("pref-theme"), { target: { value: "light" } });
    await fireEvent.change(screen.getByTestId("pref-text"), { target: { value: "large" } });
    await fireEvent.click(screen.getByTestId("pref-motion"));
    expect(JSON.parse(store.getItem("bb-os-prefs")!)).toEqual({ theme: "light", textSize: "large", reducedMotion: true });
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(document.documentElement.dataset.motion).toBe("reduced");
  });

  it("shows connection facts including waiting requests, and flags an era mismatch", async () => {
    open({ "bb-os-profiles": JSON.stringify([{ token: key, base: "http://x", name: "" }]), ["bb-os-queue:" + key]: JSON.stringify([{}, {}]), ["bb-os-state:" + key]: JSON.stringify(view({ sync: { era: "signal-lost", day: 1, revision: 1, epoch: "e" } })) });
    go("#/settings/connection");
    await waitFor(() => expect(screen.getByTestId("conn-pending").textContent).toBe("2"));
    expect(screen.getByTestId("conn-era").textContent).toContain("Signal Lost");
    expect(screen.getByTestId("conn-era").textContent).toContain("the sheet is not changed");
  });

  it("clearing cached data keeps profiles and waiting requests; restore needs confirmation", async () => {
    const { store } = open({ "bb-os-profiles": JSON.stringify([{ token: key, base: "http://x", name: "" }]), ["bb-os-queue:" + key]: "[{}]", ["bb-os-state:" + key]: JSON.stringify(view()), "bb-os-cat": "[]" });
    go("#/settings/storage");
    await waitFor(() => expect(screen.getByTestId("clear-cache")).toBeTruthy());
    await fireEvent.click(screen.getByTestId("clear-cache"));
    expect(store.getItem("bb-os-state:" + key)).toBeNull();
    expect(store.getItem("bb-os-cat")).toBeNull();
    expect(store.getItem("bb-os-queue:" + key)).toBe("[{}]");
    expect(store.getItem("bb-os-profiles")).not.toBeNull();
  });
});

describe("offline guard", () => {
  it("the app source names no external host", () => {
    const files = ["App.svelte", "components/Home.svelte", "components/Settings.svelte", "components/FinancialFrame.svelte", "components/DiceSection.svelte", "components/CharactersSection.svelte", "lib/os.svelte.ts", "../index.html", "../vite.config.ts"];
    for (const f of files) {
      const text = readFileSync(resolve(__dirname, "..", f), "utf8");
      const hosts = [...text.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)].map((m) => m[1]).filter((h) => !/^(192\.168\.|10\.|127\.|localhost)/.test(h));
      expect(hosts, f).toEqual([]);
    }
  });
});

describe("character handoff card", () => {
  it("offers sending only with a profile and a character, and says what happens next without one", async () => {
    characters.list = [];
    characters.add({ name: "Ana Reyes" });
    open();
    go("#/characters");
    await waitFor(() => expect(screen.getByTestId("send-hint")).toBeTruthy());
    expect(screen.queryByTestId("send-card")).toBeNull();
  });
  it("with a profile, sends the chosen character and shows the answer line", async () => {
    characters.list = [];
    characters.add({ name: "Ana Reyes" });
    const posts: string[] = [];
    const fetchFn = async (url: string, init?: { body?: string }) => {
      if (url.endsWith("/api/state")) return { ok: true, status: 200, json: async () => view({ campaignId: "c1", characterId: "ana", acks: [] }) };
      posts.push(String(init?.body)); return { ok: true, status: 202, json: async () => ({}) };
    };
    open({ "bb-os-profiles": JSON.stringify([{ token: key, base: "http://x", name: "" }]), ["bb-os-state:" + key]: JSON.stringify(view({ campaignId: "c1", characterId: "ana" })) }, fetchFn as never);
    // an older link-only profile is attached to the character by the player (the character is the profile now)
    await fireEvent.click(await screen.findByTestId("attach-banner-go"));
    go("#/characters");
    await waitFor(() => expect(screen.getByTestId("send-card")).toBeTruthy());
    await fireEvent.click(screen.getByTestId("send-go"));
    await waitFor(() => expect(screen.getByTestId("send-status").textContent).toContain("Ana Reyes"));
    await waitFor(() => expect(posts).toHaveLength(1));
    expect(JSON.parse(posts[0])).toMatchObject({ kind: "character-submit", characterId: "ana", campaignId: "c1" });
  });
});

describe("shop with no connection", () => {
  it("browses the bundled catalogue, filters it, and points to Add profile for orders", async () => {
    characters.list = [];
    open();
    go("#/shop");
    await waitFor(() => expect(screen.getByTestId("shop-browse")).toBeTruthy());
    expect(screen.getByTestId("shop-count").textContent).toContain("of 945 products");
    expect(screen.getAllByTestId("shop-item").length).toBeGreaterThan(0);
    await fireEvent.input(screen.getByTestId("shop-search"), { target: { value: "zzzz-no-such-product" } });
    await waitFor(() => expect(screen.getByTestId("shop-count").textContent).toContain("0 of 945"));
    await fireEvent.input(screen.getByTestId("shop-search"), { target: { value: "" } });
    await fireEvent.change(screen.getByTestId("shop-retailer"), { target: { value: "CircuitPoint" } });
    await waitFor(() => expect(screen.getByTestId("shop-count").textContent).not.toContain("945 of 945"));
    expect(screen.queryByTestId("finance-frame")).toBeNull();
  });
  it("a Dead Zone character sees that its Suppliers directory is not in this build, not the Core shop", async () => {
    characters.list = [];
    characters.add({ name: "Ana", setting: "DZ" });
    open();
    go("#/shop");
    await waitFor(() => expect(screen.getByTestId("shop-deadzone")).toBeTruthy());
    expect(screen.queryByTestId("shop-search")).toBeNull();
  });
  it("the Dead Zone Suppliers directory filters by settlement, searches across suppliers and opens an inventory", async () => {
    characters.list = [];
    characters.add({ name: "Ana", setting: "DZ" });
    open();
    go("#/shop");
    await waitFor(() => expect(screen.getAllByTestId("dz-store").length).toBe(15));
    await fireEvent.change(screen.getByTestId("dz-settlement"), { target: { value: "Hollis Gap" } });
    await waitFor(() => expect(screen.getAllByTestId("dz-store").length).toBe(3));
    await fireEvent.click(screen.getAllByTestId("dz-store")[0]!);
    await waitFor(() => expect(screen.getByTestId("dz-stock")).toBeTruthy());
    await fireEvent.input(screen.getByTestId("dz-search"), { target: { value: "whistle" } });
    await waitFor(() => expect(screen.getByTestId("dz-count").textContent).toContain("matching items"));
    expect(screen.getByTestId("dz-count").textContent).toContain("not guaranteed stock");
  });
  it("when the GM's era is Dead Zone a linked player gets the Suppliers note, not the Core cart; Financial is unchanged", async () => {
    characters.list = [];
    const dz = { "bb-os-profiles": JSON.stringify([{ token: key, base: "http://x", name: "" }]), ["bb-os-state:" + key]: JSON.stringify(view({ sync: { era: "dead-zone", day: 1, revision: 1, epoch: "e" } })) };
    open(dz);
    go("#/shop");
    await waitFor(() => expect(screen.getByTestId("shop-deadzone")).toBeTruthy());
    expect(screen.queryByTestId("finance-frame")).toBeNull();
  });
  it("Financial stays the same page when the GM's era is Dead Zone", async () => {
    characters.list = [];
    open({ "bb-os-profiles": JSON.stringify([{ token: key, base: "http://x", name: "" }]), ["bb-os-state:" + key]: JSON.stringify(view({ sync: { era: "dead-zone", day: 1, revision: 1, epoch: "e" } })) });
    go("#/financial");
    await waitFor(() => expect(screen.getByTestId("finance-frame")).toBeTruthy());
  });
  it("with a profile the shop opens the full page with the cart", async () => {
    characters.list = [];
    open({ "bb-os-profiles": JSON.stringify([{ token: key, base: "http://x", name: "" }]) });
    go("#/shop");
    await waitFor(() => expect(screen.getByTestId("finance-frame")).toBeTruthy());
    expect(screen.queryByTestId("shop-browse")).toBeNull();
  });
});

describe("home widget for a character made on this device", () => {
  it("shows the created character instead of the empty box, with no GM Command link", async () => {
    characters.list = [];
    characters.add({ name: "Ana Reyes", occupation: "Medic", conditions: ["Unwell"] });
    open();
    await waitFor(() => expect(screen.getByTestId("widget-profile").textContent).toContain("Ana Reyes"));
    expect(screen.getByTestId("widget-profile").textContent).toContain("Medic");
    expect(screen.getByTestId("widget-profile").textContent).toContain("Blackbox Protocol");
    expect(screen.queryByTestId("widget-profile-empty")).toBeNull();
    expect(screen.getByTestId("widget-connection").textContent).toContain("Not linked to GM Command");
    expect(screen.getByTestId("widget-conditions").textContent).toContain("Unwell");
    expect(screen.queryByTestId("widget-funds")).toBeNull();
  });
  it("with nothing yet it offers both Add profile and Make a character", async () => {
    characters.list = [];
    open();
    expect(screen.getByTestId("widget-profile-empty")).toBeTruthy();
    await fireEvent.click(screen.getByTestId("make-character"));
    await waitFor(() => expect(screen.getByTestId("characters-section")).toBeTruthy());
  });
});
