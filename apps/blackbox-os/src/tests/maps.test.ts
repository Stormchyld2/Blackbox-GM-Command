import { beforeAll, describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import App from "../App.svelte";
import { OsState } from "../lib/os.svelte";
import { assetKey } from "../lib/assets";
import { memoryBlobs } from "../lib/blobs";
import { loadSubmissions } from "../lib/submit";
import { makeBackup, addFilesToBackup } from "../lib/backup";
import {
  MAX_MAP_BYTES, addMap, addMapFolder, addMarker, addRoute, addRoutePoint, checkMapFile, deleteMap, deleteMapFolder, emptyMapBook, fractionAt, initialView, loadMapBook,
  addMapFromBlob, panBy, personalKey, shareText, rotateBy, saveMapBook, sharedKey, viewCss, visibleMaps, zoomBy,
} from "../lib/maps";

const mem = (init: Record<string, string> = {}) => { const m = new Map<string, string>(Object.entries(init)); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), get length() { return m.size; }, key: (i: number) => [...m.keys()][i] ?? null }; };
const go = (hash: string) => { location.hash = hash; window.dispatchEvent(new PopStateEvent("popstate")); };
const offline = (() => Promise.reject(new TypeError("offline"))) as never;
beforeAll(() => {
  (URL as unknown as { createObjectURL: () => string }).createObjectURL = () => "blob:test";
  (URL as unknown as { revokeObjectURL: () => void }).revokeObjectURL = () => {};
});

describe("map library and annotations", () => {
  it("saves per character, keeps annotations apart from maps, and survives garbage", () => {
    const s = mem(); const b = emptyMapBook();
    addMap(b, { id: "mp1", name: "Docks", folder: "", mime: "image/png", size: 5, source: "import" });
    const m = addMarker(b, personalKey("mp1"), 0.25, 2)!;
    m.label = "Pier"; addMarker(b, sharedKey("g1"), 0.1, 0.1);
    expect(m.y).toBe(1);
    saveMapBook(s, "ana", b);
    const back = loadMapBook(s, "ana");
    expect(back.markers["p:mp1"]![0]).toMatchObject({ label: "Pier", x: 0.25 });
    expect(back.markers["s:g1"]).toHaveLength(1);
    expect(loadMapBook(s, "bo").maps).toEqual([]);
    s.setItem("bb-os-maps:bad", "{{");
    expect(loadMapBook(s, "bad").maps).toEqual([]);
    deleteMap(back, "mp1");
    expect(back.markers["p:mp1"]).toBeUndefined();
    expect(back.markers["s:g1"]).toHaveLength(1);
  });
  it("organizes into folders and searches by name; any picture is accepted, empty or huge files are not", () => {
    const b = emptyMapBook();
    expect(addMapFolder(b, "Harbor")).toBe("");
    expect(addMapFolder(b, "harbor")).toContain("exists");
    addMap(b, { id: "a", name: "Harbor district", folder: "Harbor", mime: "image/png", size: 1, source: "import", created: 2 });
    addMap(b, { id: "b", name: "Bunker", folder: "", mime: "image/png", size: 1, source: "capture", created: 1 });
    expect(visibleMaps(b, "Harbor", "").map((m) => m.id)).toEqual(["a"]);
    expect(visibleMaps(b, null, "bunk").map((m) => m.id)).toEqual(["b"]);
    deleteMapFolder(b, "Harbor");
    expect(b.maps.every((m) => m.folder === "")).toBe(true);
    expect(checkMapFile({ size: 0, type: "image/png" })).toContain("empty");
    expect(checkMapFile({ size: MAX_MAP_BYTES + 1, type: "image/png" })).toContain("larger");
    expect(checkMapFile({ size: 5, type: "application/pdf" })).toContain("picture");
    expect(checkMapFile({ size: 5, type: "image/webp" })).toBe("");
  });
  it("routes take points, view maths clamps, and a tap becomes a fraction of the map", () => {
    const b = emptyMapBook(); const r = addRoute(b, "p:x", "A to B");
    addRoutePoint(r, 0, 0); addRoutePoint(r, 2, 0.5);
    expect(r.points).toEqual([{ x: 0, y: 0 }, { x: 1, y: 0.5 }]);
    let v = initialView();
    expect(zoomBy(zoomBy(v, 100), 100).zoom).toBe(8);
    expect(zoomBy(v, 0.0001).zoom).toBe(0.5);
    v = rotateBy(rotateBy(v, -15), 0);
    expect(v.rot).toBe(345);
    expect(viewCss(panBy(v, 5, -2))).toBe("translate(5px, -2px) rotate(345deg) scale(1)");
    expect(fractionAt(50, 25, 200, 100)).toEqual({ x: 0.25, y: 0.25 });
    expect(fractionAt(500, -3, 200, 100)).toEqual({ x: 1, y: 0 });
  });
  it("personal map files join the backup", async () => {
    const s = mem(); const b = emptyMapBook();
    addMap(b, { id: "mp1", name: "Docks", folder: "", mime: "image/png", size: 5, source: "import" });
    saveMapBook(s, "ana", b);
    const blobs = memoryBlobs(); await blobs.put("mp1", new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" }));
    const backup = makeBackup(s);
    expect(await addFilesToBackup(backup, s, blobs)).toEqual({ included: 1, missing: 0 });
    expect(Object.keys(backup.files!)).toEqual(["mp1"]);
  });
});

describe("Maps screen", () => {
  const key = "tokenAAAAAAAA";
  const setup = (st = mem()) => { const blobs = memoryBlobs(); const os = new OsState(st, offline, blobs); render(App, { state: os }); go("#/maps"); return { os, blobs, st }; };
  const pick = async (testid: string, file: File) => {
    const input = screen.getByTestId(testid) as HTMLInputElement;
    Object.defineProperty(input, "files", { value: [file], configurable: true });
    await fireEvent.change(input);
  };

  it("works with no profile: add a map from the phone, annotate, and keep it after reopening", async () => {
    const { os, blobs, st } = setup();
    await waitFor(() => expect(screen.getByTestId("maps-section")).toBeTruthy());
    expect(screen.getByTestId("maps-unlinked")).toBeTruthy();
    await pick("map-import", new File([new Uint8Array(500)], "harbor.png", { type: "image/png" }));
    await waitFor(() => expect(screen.getByTestId("map-viewer")).toBeTruthy());
    expect(blobs.size()).toBe(1);
    // view controls
    await fireEvent.click(screen.getByTestId("map-zoom-in"));
    await fireEvent.click(screen.getByTestId("map-rot-right"));
    expect((screen.getByTestId("map-stage") as HTMLElement).style.transform).toContain("rotate(15deg) scale(1.25)");
    await fireEvent.click(screen.getByTestId("map-reset"));
    expect((screen.getByTestId("map-stage") as HTMLElement).style.transform).toContain("rotate(0deg) scale(1)");
    // marker
    await fireEvent.click(screen.getByTestId("map-add-marker"));
    await fireEvent.click(screen.getByTestId("map-stage"));
    await fireEvent.input(screen.getByTestId("marker-label"), { target: { value: "Pier 3" } });
    expect(screen.getByTestId("map-marker").textContent).toContain("Pier 3");
    await fireEvent.input(screen.getByTestId("marker-note"), { target: { value: "Meet here" } });
    // route
    await fireEvent.click(screen.getByTestId("route-start"));
    await fireEvent.click(screen.getByTestId("map-stage")); await fireEvent.click(screen.getByTestId("map-stage"));
    await fireEvent.click(screen.getByTestId("route-finish"));
    expect(screen.getAllByTestId("map-route")).toHaveLength(1);
    const saved = loadMapBook(st, os.scope);
    expect(saved.maps[0]).toMatchObject({ name: "harbor", source: "import" });
    const k = personalKey(saved.maps[0]!.id);
    expect(saved.markers[k]![0]).toMatchObject({ label: "Pier 3", note: "Meet here" });
    expect(saved.routes[k]![0]!.points).toHaveLength(2);
    await fireEvent.click(screen.getByTestId("map-back"));
    await waitFor(() => expect(screen.getByTestId("map-item").textContent).toContain("harbor"));
  });
  it("refuses a file that is not a picture and says why", async () => {
    setup();
    await waitFor(() => expect(screen.getByTestId("map-import")).toBeTruthy());
    await pick("map-import", new File([new Uint8Array(10)], "notes.pdf", { type: "application/pdf" }));
    expect(screen.getByTestId("maps-error").textContent).toContain("picture");
  });
  it("shows a map the GM shared, with only the pins the GM chose, and keeps my markers when the GM updates it", async () => {
    const A1 = "a".repeat(64), A2 = "b".repeat(64);
    const shared = (asset: string, pins: unknown[]) => ({ id: "g1", name: "Harbor", source: "", era: "core", assets: [{ id: asset, mime: "image/png", size: 3 }], pins });
    const view = (m: unknown) => ({ name: "Ana", campaignId: "c1", characterId: "ana", balances: { bank: 0, cash: 0, accessible: 0 }, sync: { era: "core", day: 1, revision: 1, epoch: "e" }, maps: [m] });
    const st = mem({ "bb-os-profiles": JSON.stringify([{ token: key, base: "http://x", name: "" }]), ["bb-os-state:" + key]: JSON.stringify(view(shared(A1, [{ id: "p1", n: 1, x: 0.2, y: 0.2, label: "Pier 3", category: "shop" }]))) });
    const { os, blobs } = setup(st);
    await blobs.put(assetKey(A1), new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" }));
    await waitFor(() => expect(screen.getByTestId("shared-map-item")).toBeTruthy());
    await fireEvent.click(screen.getByTestId("shared-map-item"));
    await waitFor(() => expect(screen.getByTestId("map-viewport")).toBeTruthy());
    expect(screen.getAllByTestId("map-gm-pin").map((p) => p.textContent)).toEqual(["1Pier 3"]);
    await fireEvent.click(screen.getByTestId("map-add-marker"));
    await fireEvent.click(screen.getByTestId("map-stage"));
    await fireEvent.input(screen.getByTestId("marker-label"), { target: { value: "My spot" } });
    // the GM updates the map: a new image and different pins
    st.setItem("bb-os-state:" + key, JSON.stringify(view(shared(A2, []))));
    os.refresh();
    await waitFor(() => expect(screen.queryAllByTestId("map-gm-pin")).toHaveLength(0));
    expect(screen.getByTestId("map-missing").textContent).toContain("downloading");
    expect(loadMapBook(st, os.scope).markers["s:g1"]![0]!.label).toBe("My spot");
  });
  it("pins the live map at the top and says so in the viewer", async () => {
    const view = { name: "Ana", campaignId: "c1", characterId: "ana", balances: { bank: 0, cash: 0, accessible: 0 }, sync: { era: "core", day: 1, revision: 1, epoch: "e" }, maps: [{ id: "g1", name: "Harbor", source: "", era: "", live: true, assets: [], pins: [] }, { id: "g2", name: "Old", source: "", era: "", live: false, assets: [], pins: [] }] };
    setup(mem({ "bb-os-profiles": JSON.stringify([{ token: key, base: "http://x", name: "" }]), ["bb-os-state:" + key]: JSON.stringify(view) }));
    await waitFor(() => expect(screen.getByTestId("live-map").textContent).toContain("Harbor"));
    await fireEvent.click(screen.getByTestId("live-map"));
    await waitFor(() => expect(screen.getByTestId("map-live-badge")).toBeTruthy());
  });
  it("says so for an older GM Command and for nothing shared", async () => {
    const st = mem({ "bb-os-profiles": JSON.stringify([{ token: key, base: "http://x", name: "" }]), ["bb-os-state:" + key]: JSON.stringify({ name: "Ana", balances: { bank: 0, cash: 0, accessible: 0 } }) });
    setup(st);
    await waitFor(() => expect(screen.getByTestId("maps-old")).toBeTruthy());
  });
});


describe("sharing my own map", () => {
  const key = "tokenAAAAAAAA";
  const view = { name: "Ana", campaignId: "c1", characterId: "ana", balances: { bank: 0, cash: 0, accessible: 0 }, sync: { era: "core", day: 1, revision: 1, epoch: "e" }, maps: [], mail: [], mailTo: [{ id: "ben", name: "Ben Okoye" }] };
  const linked = () => mem({ "bb-os-profiles": JSON.stringify([{ token: key, base: "http://x", name: "" }]), ["bb-os-state:" + key]: JSON.stringify(view) });

  it("writes the note and, if chosen, the markers as text", () => {
    const marks = [{ id: "k1", x: 0.25, y: 0.5, label: "Pier 3", note: "Meet here" }, { id: "k2", x: 1, y: 0, label: "", note: "" }];
    expect(shareText("Look at this", marks, true)).toBe("Look at this\n\nMarkers:\n1. Pier 3 (25%, 50%): Meet here\n2. Unnamed (100%, 0%)");
    expect(shareText(" note ", marks, false)).toBe("note");
    expect(shareText("", [], true)).toBe("");
  });
  it("adds a received picture to my maps and keeps it in the backup", async () => {
    const s = mem(); const blobs = memoryBlobs();
    const r = await addMapFromBlob(s, "ana", blobs, new Blob([new Uint8Array(30)], { type: "image/png" }), "Harbor");
    expect("id" in r).toBe(true);
    expect(loadMapBook(s, "ana").maps[0]).toMatchObject({ name: "Harbor", source: "import" });
    expect(blobs.size()).toBe(1);
    expect("error" in (await addMapFromBlob(s, "ana", blobs, new Blob([new Uint8Array(3)], { type: "application/pdf" }), "x"))).toBe(true);
  });
  it("sends one of my maps as a message with the picture, to the whole party, without my markers inside the picture", async () => {
    const st = linked(); const blobs = memoryBlobs();
    const os = new OsState(st, offline, blobs); render(App, { state: os }); go("#/maps");
    await waitFor(() => expect(screen.getByTestId("map-import")).toBeTruthy());
    const input = screen.getByTestId("map-import") as HTMLInputElement;
    Object.defineProperty(input, "files", { value: [new File([new Uint8Array(500)], "harbor.png", { type: "image/png" })], configurable: true });
    await fireEvent.change(input);
    await waitFor(() => expect(screen.getByTestId("map-viewer")).toBeTruthy());
    await fireEvent.click(screen.getByTestId("map-add-marker"));
    await fireEvent.click(screen.getByTestId("map-stage"));
    await fireEvent.input(screen.getByTestId("marker-label"), { target: { value: "Pier 3" } });
    await fireEvent.click(screen.getByTestId("map-share"));
    expect((screen.getByTestId("map-share-send") as HTMLButtonElement).disabled).toBe(true);
    await fireEvent.change(screen.getByTestId("map-share-to"), { target: { value: "party" } });
    await fireEvent.input(screen.getByTestId("map-share-note"), { target: { value: "My copy" } });
    await fireEvent.click(screen.getByTestId("map-share-send"));
    await waitFor(() => expect(screen.getByTestId("map-share-msg").textContent).toContain("Sent"));
    const [q] = loadSubmissions(st, key);
    expect(q).toMatchObject({ kind: "message-send", env: { payload: { to: "party", subject: "Map: harbor" } } });
    const p = q!.env.payload as { body: string; attachments: { name: string; mime: string; size: number; data: string }[] };
    expect(p.body).toContain("My copy");
    expect(p.body).toContain("Pier 3");
    expect(p.attachments).toHaveLength(1);
    expect(p.attachments[0]!.size).toBe(500);
  });
  it("offers Add to my maps on a received picture", async () => {
    const FILE = "d".repeat(64);
    const v = { ...view, mail: [{ id: "m-1", direction: "in", from: "Ben Okoye", fromId: "ben", to: "The whole party", toId: "party", subject: "Map: Docks", body: "", day: 1, state: "delivered", replyTo: "", kind: "player", attachments: [{ id: FILE, name: "docks.jpg", mime: "image/jpeg", size: 40 }] }] };
    const st = mem({ "bb-os-profiles": JSON.stringify([{ token: key, base: "http://x", name: "" }]), ["bb-os-state:" + key]: JSON.stringify(v) });
    const blobs = memoryBlobs(); await blobs.put(assetKey(FILE), new Blob([new Uint8Array(40)], { type: "image/jpeg" }));
    const os = new OsState(st, offline, blobs); render(App, { state: os }); go("#/mailbox");
    await waitFor(() => expect(screen.getByTestId("mail-item")).toBeTruthy());
    await fireEvent.click(screen.getByTestId("mail-item"));
    await waitFor(() => expect(screen.getByTestId("mail-attachment-map")).toBeTruthy());
    await fireEvent.click(screen.getByTestId("mail-attachment-map"));
    await waitFor(() => expect(screen.getByTestId("mail-map-note").textContent).toContain("Added"));
    expect(loadMapBook(st, os.scope).maps[0]).toMatchObject({ name: "Docks" });
  });
});
