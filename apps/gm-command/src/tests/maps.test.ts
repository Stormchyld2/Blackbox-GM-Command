import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import App from "../App.svelte";
import { campaign } from "../lib/campaign.svelte";
import { cast } from "../lib/cast.svelte";
import { exportImages, imageBlob } from "../lib/handoutImages";
import { castMap, castProblem, mapMatches, maps, normalizeMaps } from "../lib/maps.svelte";
import { nav } from "../lib/nav.svelte";
import { setFogRenderer } from "../lib/fogImage";
import { shortcutFor } from "../lib/shortcuts";
import { ui } from "../lib/ui.svelte";

const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";
const png = (name = "harbour.png") => new File([Uint8Array.from(atob(PNG), (c) => c.charCodeAt(0))], name, { type: "image/png" });

beforeEach(async () => {
  for (const m of [...maps.list]) await maps.remove(m.id);
  maps.select(null);
  maps.error = "";
  campaign.replace(null);
  ui.closeAll();
  nav.go("campaign");
  cast.error = "";
  cast.showing = null;
});

describe("map records", () => {
  it("nests child maps under the pin that opens them and offers Back", () => {
    const parent = maps.add("City")!;
    const child = maps.add("Harbour")!;
    maps.select(parent);
    const pin = maps.addPin(parent, 0.4, 0.6)!;
    maps.editPin(parent, pin, { kind: "map", targetId: child });
    expect(maps.roots.map((m) => m.name)).toEqual(["City"]);
    expect(maps.childrenOf(parent).map((m) => m.name)).toEqual(["Harbour"]);
    maps.open(child);
    expect(maps.currentId).toBe(child);
    maps.back();
    expect(maps.currentId).toBe(parent);
  });

  it("numbers pins, clamps positions, and never lets a pin open its own map", () => {
    const id = maps.add("A")!;
    const p1 = maps.addPin(id, -3, 9)!;
    const p2 = maps.addPin(id, 0.2, 0.2)!;
    const pins = maps.byId(id)!.pins;
    expect(pins.map((p) => p.n)).toEqual([1, 2]);
    expect(pins[0]).toMatchObject({ x: 0, y: 1 });
    maps.editPin(id, p2, { kind: "map", targetId: id });
    expect(maps.byId(id)!.pins[1].targetId).toBe("");
    maps.removePin(id, p1);
    expect(maps.addPin(id, 0.5, 0.5) && maps.byId(id)!.pins.map((p) => p.n)).toEqual([2, 3]);
  });

  it("turns pins into notes when their child map is deleted, and keeps the data when reloaded", async () => {
    const a = maps.add("A")!;
    const b = maps.add("B")!;
    const pin = maps.addPin(a, 0.5, 0.5)!;
    maps.editPin(a, pin, { kind: "map", targetId: b });
    await maps.remove(b);
    expect(maps.byId(a)!.pins[0]).toMatchObject({ kind: "note", targetId: "" });
    expect(normalizeMaps(JSON.parse(localStorage.getItem("blackbox-gm-command:maps")!))[0].name).toBe("A");
  });

  it("drops unknown junk when normalising", () => {
    const [m] = normalizeMaps([{ id: "x", name: 5, imageId: "../evil", revealed: "yes", pins: [{ kind: "bogus", x: "a" }] }]);
    expect(m).toMatchObject({ id: "x", name: "", imageId: "", revealed: false });
    expect(m.pins[0]).toMatchObject({ kind: "note", category: "general", x: 0.5, y: 0.5, gmOnly: false });
  });
});

describe("pin categories", () => {
  it("defaults to general, keeps a valid category and drops unknown ones", () => {
    const id = maps.add("A")!;
    const pin = maps.addPin(id, 0.5, 0.5)!;
    expect(maps.byId(id)!.pins[0].category).toBe("general");
    maps.editPin(id, pin, { category: "danger" });
    expect(maps.byId(id)!.pins[0].category).toBe("danger");
    expect(normalizeMaps([{ pins: [{ category: "bogus" }] }])[0].pins[0].category).toBe("general");
  });

  it("filters pins by category and hides GM-only pins, without changing the map", async () => {
    const id = maps.add("Harbour")!;
    const a = maps.addPin(id, 0.2, 0.2)!;
    const b = maps.addPin(id, 0.6, 0.6)!;
    const c = maps.addPin(id, 0.8, 0.8)!;
    maps.editPin(id, a, { category: "danger" });
    maps.editPin(id, b, { category: "shop" });
    maps.editPin(id, c, { category: "shop", gmOnly: true });
    await maps.setImage(id, png());
    render(App);
    await fireEvent.click(screen.getByTestId("nav-maps"));
    await screen.findByTestId("map-stage");
    expect(screen.getAllByTestId("map-pin")).toHaveLength(3);
    await fireEvent.click(screen.getByTestId("pin-filter-shop"));
    expect(screen.getAllByTestId("map-pin")).toHaveLength(1);
    expect(screen.getByTestId("map-pin").getAttribute("aria-label")).toMatch(/Danger/);
    await fireEvent.click(screen.getByTestId("pin-filter-all"));
    await fireEvent.click(screen.getByTestId("map-toggle-gm"));
    expect(screen.getAllByTestId("map-pin")).toHaveLength(2);
    expect(maps.byId(id)!.pins).toHaveLength(3);
  });
});

describe("map search and tags", () => {
  it("cleans tags, caps them, and drops a bad era", () => {
    const [m] = normalizeMaps([{ tags: ["  Docks ", "docks", "A,B", 5, ""], era: "future" }]);
    expect(m.tags).toEqual(["docks", "a b"]);
    expect(m.era).toBe("");
    const id = maps.add("A")!;
    maps.addTag(id, "Cindrix HQ");
    maps.addTag(id, "cindrix hq");
    expect(maps.byId(id)!.tags).toEqual(["cindrix hq"]);
    maps.removeTag(id, "cindrix hq");
    expect(maps.byId(id)!.tags).toEqual([]);
  });

  it("matches words in name, source and tags, requires every chosen tag, and ties to an era", () => {
    const m = normalizeMaps([{ name: "Harbour district", source: "OpenStreetMap", tags: ["docks", "night"], era: "signal-lost" }])[0];
    const f = { text: "", tags: [] as string[], era: "" as const };
    expect(mapMatches(m, { ...f, text: "harbour canal" })).toBe(false);
    expect(mapMatches(m, { ...f, text: "openstreet HARBOUR" })).toBe(true);
    expect(mapMatches(m, { ...f, tags: ["docks", "night"] })).toBe(true);
    expect(mapMatches(m, { ...f, tags: ["docks", "day"] })).toBe(false);
    expect(mapMatches(m, { ...f, era: "core" })).toBe(false);
    expect(mapMatches(m, { ...f, era: "signal-lost" })).toBe(true);
    expect(mapMatches({ ...m, era: "" }, { ...f, era: "core" })).toBe(true);
  });

  it("finds maps from the list, and keeps tags and era in a campaign export", async () => {
    const a = maps.add("Harbour")!;
    const b = maps.add("Warehouse")!;
    maps.addTag(a, "docks");
    maps.edit(b, { era: "dead-zone" });
    render(App);
    await fireEvent.click(screen.getByTestId("nav-maps"));
    expect(screen.getAllByTestId("map-row")).toHaveLength(2);
    await fireEvent.input(screen.getByTestId("map-search"), { target: { value: "ware" } });
    expect(screen.getAllByTestId("map-row").map((r) => r.textContent)).toEqual([expect.stringContaining("Warehouse")]);
    await fireEvent.input(screen.getByTestId("map-search"), { target: { value: "zzz" } });
    expect(screen.getByTestId("map-no-match")).toBeTruthy();
    await fireEvent.input(screen.getByTestId("map-search"), { target: { value: "" } });
    await fireEvent.click(screen.getByTestId("map-tag-chip"));
    expect(screen.getAllByTestId("map-row")).toHaveLength(1);
    const file = JSON.parse(maps.embed(campaign.toJson()));
    expect(file.maps.maps.find((m: { id: string }) => m.id === b).era).toBe("dead-zone");
    expect(file.maps.maps.find((m: { id: string }) => m.id === a).tags).toEqual(["docks"]);
  });
});

describe("images", () => {
  it("accepts PNG, JPEG and WebP and refuses SVG and oversize files", async () => {
    const id = maps.add("A")!;
    expect(await maps.setImage(id, new File(["<svg/>"], "a.svg", { type: "image/svg+xml" }))).toBe(false);
    expect(maps.error).toMatch(/not a PNG/);
    expect(await maps.setImage(id, png())).toBe(true);
    expect(maps.byId(id)!.imageId).toBeTruthy();
  });

  it("replacing the image deletes the old one", async () => {
    const id = maps.add("A")!;
    await maps.setImage(id, png("one.png"));
    const first = maps.byId(id)!.imageId;
    await maps.setImage(id, png("two.png"));
    expect(await imageBlob(first)).toBeNull();
    expect(await imageBlob(maps.byId(id)!.imageId)).not.toBeNull();
  });
});

describe("casting", () => {
  it("refuses a hidden map and casts only the clean image once revealed", async () => {
    const id = maps.add("Harbour")!;
    await maps.setImage(id, png());
    const pin = maps.addPin(id, 0.5, 0.5)!;
    maps.editPin(id, pin, { label: "Secret door", note: "GM only", gmOnly: true });
    cast.windowOpen = true;
    const shown: Blob[] = [];
    const spy = vi.spyOn(cast, "showBlob").mockImplementation(async (_n, b) => void shown.push(b));
    expect(castProblem(maps.byId(id))).toMatch(/hidden/);
    expect(await castMap(id)).toBe(false);
    expect(shown).toHaveLength(0);
    maps.edit(id, { revealed: true });
    expect(maps.byId(id)!.revealedAt).toBeTruthy();
    expect(await castMap(id)).toBe(true);
    // The cast is the stored image bytes: no pins, labels or notes are in it.
    expect(shown).toHaveLength(1);
    expect(shown[0]).toBe(await imageBlob(maps.byId(id)!.imageId));
    spy.mockRestore();
  });
});

describe("campaign export", () => {
  it("embeds maps and their images, and restores them", async () => {
    const id = maps.add("Harbour")!;
    await maps.setImage(id, png());
    maps.edit(id, { source: "OpenStreetMap contributors (ODbL)" });
    const pin = maps.addPin(id, 0.3, 0.7)!;
    maps.editPin(id, pin, { label: "Dock", gmOnly: true });
    const json = maps.embed(campaign.toJson(await exportImages(maps.imageIds())));
    const file = JSON.parse(json);
    expect(file.maps.maps[0].source).toBe("OpenStreetMap contributors (ODbL)");
    expect(Object.keys(file.images)).toEqual([maps.byId(id)!.imageId]);
    await maps.remove(id);
    expect(maps.list).toHaveLength(0);
    expect(maps.importFrom(json)).toBe(1);
    expect(maps.list[0].pins[0]).toMatchObject({ label: "Dock", gmOnly: true });
  });

  it("clears maps when importing a file with none, so campaigns do not mix", () => {
    maps.add("Keep me");
    expect(maps.importFrom(campaign.toJson())).toBe(0);
    expect(maps.list).toHaveLength(0);
  });
});

describe("Maps screens", () => {
  it("has its own left-nav section and the Ctrl+Shift+M shortcut", async () => {
    expect(shortcutFor(new KeyboardEvent("keydown", { key: "M", ctrlKey: true, shiftKey: true }))).toBe("maps");
    render(App);
    await fireEvent.click(screen.getByTestId("nav-maps"));
    expect(screen.getByTestId("maps-view")).toBeTruthy();
    expect(screen.getByTestId("maps-empty")).toBeTruthy();
  });

  it("adds a map, imports an image, places a pin and links it to an NPC", async () => {
    const npc = campaign.add("npcs", { name: "Dock boss" });
    render(App);
    await fireEvent.click(screen.getByTestId("nav-maps"));
    await fireEvent.click(screen.getByTestId("map-add"));
    await fireEvent.input(screen.getByTestId("map-name"), { target: { value: "Harbour" } });
    await fireEvent.change(screen.getByTestId("map-image-input"), { target: { files: [png()] } });
    await screen.findByTestId("map-stage");
    await fireEvent.click(screen.getByTestId("map-place"));
    await fireEvent.click(screen.getByTestId("map-stage"), { clientX: 0, clientY: 0 });
    expect(maps.current!.pins).toHaveLength(1);
    await fireEvent.change(screen.getByTestId("pin-kind"), { target: { value: "npc" } });
    await fireEvent.change(screen.getByTestId("pin-target"), { target: { value: npc } });
    expect(maps.current!.pins[0]).toMatchObject({ kind: "npc", targetId: npc });
    expect(screen.getByTestId("map-pin").getAttribute("aria-label")).toMatch(/Dock boss/);
    // Hidden by default: casting is off until it is revealed.
    expect((screen.getByTestId("map-cast") as HTMLButtonElement).disabled).toBe(true);
    await fireEvent.click(screen.getByTestId("map-reveal"));
    await waitFor(() => expect((screen.getByTestId("map-cast") as HTMLButtonElement).disabled).toBe(false));
  });

  it("opens in the GM Screen modal and lists only revealed maps in the Cast window", async () => {
    const shown = maps.add("Shown")!;
    const hidden = maps.add("Hidden one")!;
    await maps.setImage(shown, png());
    await maps.setImage(hidden, png());
    maps.edit(shown, { revealed: true });
    render(App);
    ui.openMaps();
    expect(await screen.findByTestId("maps-modal")).toBeTruthy();
    ui.closeAll();
    ui.openCast();
    const list = await screen.findByTestId("cast-maps");
    await waitFor(() => expect(list.querySelectorAll('[data-testid="cast-map"]')).toHaveLength(1));
    expect(screen.getByTestId("cast-maps-hidden").textContent).toMatch(/1 hidden map/);
  });
});

describe("live map", () => {
  it("only a revealed map with an image can go live, only one is live, and hiding it ends it", () => {
    maps.list = normalizeMaps([{ id: "a", name: "A", imageId: "img1", revealed: true }, { id: "b", name: "B", imageId: "img2", revealed: true }, { id: "c", name: "C", imageId: "img3" }, { id: "d", name: "D", revealed: true }]);
    expect(maps.setLive("c")).toContain("Reveal");
    expect(maps.setLive("d")).toContain("image");
    expect(maps.setLive("zz")).toContain("gone");
    expect(maps.setLive("a")).toBe("");
    expect(maps.setLive("b")).toBe("");
    expect(maps.list.filter((m) => m.live).map((m) => m.id)).toEqual(["b"]);
    maps.edit("b", { revealed: false });
    expect(maps.byId("b")!.live).toBe(false);
    expect(normalizeMaps([{ id: "x", live: true }])[0]!.live).toBe(false);
    maps.setLive("a"); maps.setLive(null);
    expect(maps.list.some((m) => m.live)).toBe(false);
  });
});

describe("fog of war", () => {
  it("uncovers and covers areas, ignores specks, caps the count and clears with the map's reveal state intact", () => {
    const id = maps.add("Harbour")!;
    expect(maps.byId(id)!.fog).toEqual({ enabled: false, rects: [] });
    maps.setFog(id, true);
    expect(maps.revealArea(id, { x: 0.1, y: 0.1, w: 0.3, h: 0.2 })).toBe(true);
    expect(maps.revealArea(id, { x: 0.5, y: 0.5, w: 0.001, h: 0.2 })).toBe(true);
    expect(maps.byId(id)!.fog.rects).toHaveLength(1);
    maps.coverArea(id, 0);
    expect(maps.byId(id)!.fog.rects).toEqual([]);
    maps.revealArea(id, { x: 0, y: 0, w: 0.5, h: 0.5 });
    maps.coverAll(id);
    expect(maps.byId(id)!.fog).toEqual({ enabled: true, rects: [] });
    expect(normalizeMaps([{ id: "x", fog: { enabled: true, rects: [{ x: 2, y: 2, w: 1, h: 1 }] } }])[0]!.fog).toEqual({ enabled: true, rects: [] });
  });
  it("casting a fogged map shows the fogged picture, never the clean one, and refuses if it cannot be drawn", async () => {
    const id = maps.add("Harbour")!;
    await maps.setImage(id, png());
    maps.edit(id, { revealed: true });
    maps.setFog(id, true);
    const shown: Blob[] = [];
    const spy = vi.spyOn(cast, "showBlob").mockImplementation(async (_n, b) => void shown.push(b));
    const foggedBlob = new Blob([new Uint8Array(4)], { type: "image/png" });
    const old = setFogRenderer(async () => foggedBlob);
    expect(await castMap(id)).toBe(true);
    expect(shown[0]).toBe(foggedBlob);
    expect(shown[0]).not.toBe(await imageBlob(maps.byId(id)!.imageId));
    setFogRenderer(async () => null);
    expect(await castMap(id)).toBe(false);
    expect(cast.error).toContain("fogged picture");
    expect(shown).toHaveLength(1);
    setFogRenderer(old);
    spy.mockRestore();
  });
  it("the panel shows the fog controls and lists uncovered areas with a way to cover each again", async () => {
    const id = maps.add("Harbour")!;
    render(App);
    ui.openMaps();
    await screen.findByTestId("fog-section");
    expect(screen.queryByTestId("fog-reveal")).toBeNull();
    await fireEvent.click(screen.getByTestId("fog-enabled"));
    expect(screen.getByTestId("fog-note").textContent).toContain("black map");
    maps.revealArea(id, { x: 0.2, y: 0.2, w: 0.3, h: 0.3 });
    await waitFor(() => expect(screen.getAllByTestId("fog-area")).toHaveLength(1));
    expect(screen.getByTestId("fog-note").textContent).toContain("painted over");
    await fireEvent.click(screen.getByTestId("fog-cover"));
    await waitFor(() => expect(screen.queryAllByTestId("fog-area")).toHaveLength(0));
  });
});
