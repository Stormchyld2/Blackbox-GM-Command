import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import App from "../App.svelte";
import { OsState } from "../lib/os.svelte";
import { queueApplication, loadSubmissions } from "../lib/submit";

const mem = (init: Record<string, string> = {}) => { const m = new Map<string, string>(Object.entries(init)); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), get length() { return m.size; }, key: (i: number) => [...m.keys()][i] ?? null }; };
const go = (hash: string) => { location.hash = hash; window.dispatchEvent(new PopStateEvent("popstate")); };
const key = "tokenAAAAAAAA";
const job = (o: Record<string, unknown> = {}) => ({ id: "m1", title: "Fix the generator", where: "Alder Crossing", client: "Fire captain", summary: "", stakes: "Event on Saturday", approaches: ["Mechanics", "Parts hunt"], pay: "Goods, fair tickets", deadlineDay: 0, status: "open", mine: "none", outcome: "", paid: false, ...o });
const view = (missions?: unknown[], o: Record<string, unknown> = {}) => ({ name: "Ana", campaignId: "c1", characterId: "ana", balances: { bank: 0, cash: 0, accessible: 0 }, sync: { era: "core", day: 3, revision: 1, epoch: "e" }, ...(missions ? { missions } : {}), ...o });
const store = (v: unknown) => mem({ "bb-os-profiles": JSON.stringify([{ token: key, base: "http://x", name: "" }]), ["bb-os-state:" + key]: JSON.stringify(v) });

describe("applications queue", () => {
  it("queues one application per job with a stable envelope, and allows another after a decline", () => {
    const s = store(view([job()]));
    const v = view([job()]);
    expect(queueApplication(s, key, v as never, { id: "m1", title: "Fix" }, "  I can fix it  ", 1000)).toBe("");
    const [a] = loadSubmissions(s, key);
    expect(a).toMatchObject({ kind: "mission-apply", status: "queued", env: { kind: "mission-apply", campaignId: "c1", characterId: "ana", payload: { missionId: "m1", note: "I can fix it" } } });
    expect(queueApplication(s, key, v as never, { id: "m1", title: "Fix" }, "", 2000)).toContain("already applied");
    a!.status = "rejected";
    s.setItem("bb-os-submit:" + key, JSON.stringify([a]));
    expect(queueApplication(s, key, v as never, { id: "m1", title: "Fix" }, "", 3000)).toBe("");
    expect(loadSubmissions(s, key).length).toBe(2);
  });
  it("needs a first sync", () => { expect(queueApplication(mem(), key, null, { id: "m1", title: "x" }, "")).toContain("Connect"); });
});

describe("Missions screen", () => {
  const open = (st: ReturnType<typeof mem>, fetchFn?: unknown) => render(App, { state: new OsState(st, (fetchFn ?? (() => Promise.reject(new TypeError("offline")))) as never) });

  it("asks the player to link when there is no profile", async () => {
    open(mem()); go("#/missions");
    await waitFor(() => expect(screen.getByTestId("missions-unlinked")).toBeTruthy());
  });
  it("says so when GM Command is too old to share jobs", async () => {
    open(store(view())); go("#/missions");
    await waitFor(() => expect(screen.getByTestId("missions-old")).toBeTruthy());
  });
  it("reads the board offline from the last confirmed copy and splits board, my jobs and past", async () => {
    open(store(view([job(), job({ id: "m2", title: "Mine", mine: "assigned" }), job({ id: "m3", title: "Done", status: "closed", mine: "assigned", outcome: "Running by Friday.", paid: true })])));
    go("#/missions");
    await waitFor(() => expect(screen.getAllByTestId("mission-item").length).toBe(1));
    expect(screen.getByTestId("mission-item").textContent).toContain("Fix the generator");
    await fireEvent.click(screen.getByTestId("tab-mine"));
    expect(screen.getByTestId("mission-item").textContent).toContain("You are on this job");
    await fireEvent.click(screen.getByTestId("tab-past"));
    await fireEvent.click(screen.getByTestId("mission-item").querySelector("button")!);
    expect(screen.getByTestId("mission-detail").textContent).toContain("Running by Friday.");
    expect(screen.getByTestId("mission-detail").textContent).toContain("You were paid");
    expect(screen.queryByTestId("mission-apply")).toBeNull();
  });
  it("applies from the detail screen: the request waits on the phone and the board shows it", async () => {
    const st = store(view([job()]));
    open(st); go("#/missions");
    await waitFor(() => expect(screen.getByTestId("mission-item")).toBeTruthy());
    await fireEvent.click(screen.getByTestId("mission-item").querySelector("button")!);
    expect(screen.getByTestId("mission-detail").textContent).toContain("Goods, fair tickets");
    await fireEvent.input(screen.getByTestId("mission-note"), { target: { value: "I can repair it" } });
    await fireEvent.click(screen.getByTestId("mission-apply"));
    await waitFor(() => expect(screen.getByTestId("mission-status").textContent).toContain("waiting to reach GM Command"));
    expect(screen.queryByTestId("mission-apply")).toBeNull();
    expect(loadSubmissions(st, key)[0]!.env.payload).toEqual({ missionId: "m1", note: "I can repair it" });
  });
  it("does not show application requests in the character hand-off list", async () => {
    const st = store(view([job()]));
    queueApplication(st, key, view([job()]) as never, { id: "m1", title: "Fix" }, "");
    open(st); go("#/characters");
    await waitFor(() => expect(screen.getByTestId("characters-section")).toBeTruthy());
    expect(screen.queryByTestId("send-status")).toBeNull();
  });
});
