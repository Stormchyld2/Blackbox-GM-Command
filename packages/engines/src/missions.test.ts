import { describe, expect, it } from "vitest";
import { reference, marketProduct } from "@blackbox/rules";
import {
  MAX_CATCH_UP_WEEKS, applyRequest, defaultMissionSettings, emptyLedger, generateJobs, normalizeMissionSettings, playerMissions, resolveApplication,
  waitingApplications, weekOf, type Envelope, type MissionItem, type Template,
} from "./index";

const templates = reference.missionBoards as Template[];
const job = (o: Partial<MissionItem> = {}): MissionItem => ({
  id: "m1", title: "Fix the generator", where: "Alder Crossing", client: "Fire captain", summary: "", stakes: "Event on Saturday", approaches: "Mechanics, Parts hunt",
  pay: "Goods, fair tickets", deadlineDay: 0, audience: "public", targets: "", status: "published", source: "gm", templateId: "", week: 0, assigned: "", declined: "",
  outcome: "", gmNotes: "SECRET: the captain is skimming", paidCents: 0, ...o,
});
const env = (o: Partial<Envelope> = {}): Envelope => ({ id: "r1", campaignId: "camp1", characterId: "ana", kind: "mission-apply", payload: { missionId: "m1", note: "I can repair it" }, ...o });
const ctx = (open = true) => ({ authenticated: "ana", era: "core" as const, jobOpen: () => open });

describe("mission boards from the rules repository", () => {
  it("has ten per era, Core and Signal Lost approved, Dead Zone still proposed, and no amounts", () => {
    for (const era of ["core", "signal-lost", "dead-zone"]) expect(templates.filter((t) => t.era === era).length).toBe(10);
    expect(new Set(templates.filter((t) => t.era !== "dead-zone").map((t) => t.status))).toEqual(new Set(["approved"]));
    expect(new Set(templates.filter((t) => t.era === "dead-zone").map((t) => t.status))).toEqual(new Set(["proposed"]));
    expect(templates.some((t) => /\$\s?\d/.test(t.pay))).toBe(false);
  });
});

describe("weekly generation", () => {
  const run = (day: number, over: Partial<ReturnType<typeof defaultMissionSettings>> = {}, existing: MissionItem[] = [], era = "core") =>
    generateJobs({ campaignId: "camp1", day, era, settings: { ...defaultMissionSettings(), ...over }, templates, existing });

  it("weeks run from day 1", () => { expect([1, 7, 8, 14, 15].map(weekOf)).toEqual([1, 1, 2, 2, 3]); });
  it("adds two approved, published jobs for the current week and remembers the week", () => {
    const r = run(1);
    expect(r.jobs.length).toBe(2);
    expect(r.jobs.every((j) => j.status === "published" && j.source === "generated" && j.week === 1 && /^B-/.test(String(j.templateId)))).toBe(true);
    expect(r.settings.generatedThrough).toBe(1);
  });
  it("never repeats a week: reload, reconnect and replayed days add nothing", () => {
    const r = run(1);
    expect(generateJobs({ campaignId: "camp1", day: 3, era: "core", settings: r.settings, templates, existing: r.jobs }).jobs).toEqual([]);
    expect(generateJobs({ campaignId: "camp1", day: 1, era: "core", settings: r.settings, templates, existing: r.jobs }).jobs).toEqual([]);
  });
  it("gives the same jobs for the same campaign and week every time", () => {
    expect(run(1).jobs.map((j) => j.id)).toEqual(run(2).jobs.map((j) => j.id));
  });
  it("does not offer a template that is already on the board, and the GM can withdraw it to free it", () => {
    const first = run(1).jobs;
    const second = generateJobs({ campaignId: "camp1", day: 8, era: "core", settings: { ...defaultMissionSettings(), generatedThrough: 1 }, templates, existing: first });
    expect(second.jobs.length).toBe(2);
    const all = [...first, ...second.jobs].map((j) => j.templateId);
    expect(new Set(all).size).toBe(all.length);
  });
  it("after a long skip adds only the most recent weeks", () => {
    const r = run(400);
    expect(r.jobs.length).toBe(2 * MAX_CATCH_UP_WEEKS);
    expect(Math.min(...r.jobs.map((j) => Number(j.week)))).toBe(weekOf(400) - MAX_CATCH_UP_WEEKS + 1);
    expect(r.settings.generatedThrough).toBe(weekOf(400));
  });
  it("respects the setting: zero turns it off, drafts when not auto-published, count is configurable", () => {
    expect(run(1, { perWeek: 0 }).jobs).toEqual([]);
    expect(run(1, { perWeek: 0 }).settings.generatedThrough).toBe(1);
    expect(run(1, { autoPublish: false }).jobs.every((j) => j.status === "draft")).toBe(true);
    expect(run(1, { perWeek: 3 }).jobs.length).toBe(3);
  });
  it("uses the Dead Zone board only when the GM turns the proposed entries on", () => {
    expect(run(1, {}, [], "dead-zone").jobs).toEqual([]);
    const on = run(1, { useProposedDeadZone: true }, [], "dead-zone").jobs;
    expect(on.length).toBe(2);
    expect(on.every((j) => /^D-/.test(String(j.templateId)))).toBe(true);
  });
  it("cleans up settings it did not write", () => {
    expect(normalizeMissionSettings({ perWeek: -4, autoPublish: "x", useProposedDeadZone: 1, generatedThrough: "a" })).toEqual({ perWeek: 0, autoPublish: true, useProposedDeadZone: false, generatedThrough: 0 });
  });
});

describe("what a player sees", () => {
  const l = emptyLedger("camp1");
  it("shows published jobs without GM-only fields, drafts never", () => {
    const v = playerMissions([job(), job({ id: "m2", status: "draft" })], l, "ana", "Ana");
    expect(v.map((m) => m.id)).toEqual(["m1"]);
    expect(JSON.stringify(v)).not.toContain("SECRET");
    expect(Object.keys(v[0]!).sort()).toEqual(["approaches", "client", "deadlineDay", "id", "mine", "outcome", "paid", "pay", "stakes", "status", "summary", "title", "where"]);
  });
  it("targeted jobs reach only the named characters, and the target list is not sent", () => {
    const m = job({ audience: "targeted", targets: "Ben, ana" });
    expect(playerMissions([m], l, "ana", "Someone").length).toBe(1);
    expect(playerMissions([m], l, "ben", "Ben").length).toBe(1);
    expect(playerMissions([m], l, "cy", "Cy")).toEqual([]);
    expect(JSON.stringify(playerMissions([m], l, "ben", "Ben"))).not.toContain("targets");
  });
  it("keeps jobs a character took part in after they close, with the outcome, and hides others' history", () => {
    const closed = job({ status: "closed", assigned: "ana", outcome: "Generator running by Friday.", paidCents: 5000 });
    expect(playerMissions([closed], l, "ana", "Ana")[0]).toMatchObject({ status: "closed", mine: "assigned", outcome: "Generator running by Friday.", paid: true });
    expect(playerMissions([closed], l, "ben", "Ben")).toEqual([]);
    expect(playerMissions([job({ status: "withdrawn" })], l, "ben", "Ben")).toEqual([]);
  });
});

describe("applications", () => {
  const cat = marketProduct;
  it("parks an application for the GM and tells the player it is waiting", () => {
    const r = applyRequest(emptyLedger("camp1"), cat, env(), ctx());
    expect(r.ack.status).toBe("pending");
    expect(waitingApplications(r.ledger)).toMatchObject([{ id: "r1", characterId: "ana", missionId: "m1", note: "I can repair it" }]);
    expect(playerMissions([job()], r.ledger, "ana", "Ana")[0]!.mine).toBe("applied");
    expect(playerMissions([job()], r.ledger, "ben", "Ben")[0]!.mine).toBe("none");
  });
  it("refuses a job that is not open to the character, and someone else's character", () => {
    expect(applyRequest(emptyLedger("camp1"), cat, env(), ctx(false)).ack.status).toBe("rejected");
    expect(applyRequest(emptyLedger("camp1"), cat, env({ characterId: "ben" }), ctx()).ack.status).toBe("rejected");
    expect(applyRequest(emptyLedger("camp1"), cat, env({ payload: {} }), ctx()).ack.status).toBe("rejected");
  });
  it("a replayed request and a second application for the same job add nothing", () => {
    const a = applyRequest(emptyLedger("camp1"), cat, env(), ctx());
    expect(applyRequest(a.ledger, cat, env(), ctx()).ack.status).toBe("pending");
    const b = applyRequest(a.ledger, cat, env({ id: "r2" }), ctx());
    expect(waitingApplications(b.ledger).length).toBe(1);
  });
  it("the GM accepts or declines once, and the player gets the answer", () => {
    const a = applyRequest(emptyLedger("camp1"), cat, env(), ctx());
    const acc = resolveApplication(a.ledger, "r1", { accept: true });
    if ("error" in acc) throw new Error(acc.error);
    expect(acc.ack).toMatchObject({ status: "accepted" });
    expect(waitingApplications(acc.ledger)).toEqual([]);
    expect("error" in resolveApplication(acc.ledger, "r1", { accept: true })).toBe(true);
    const dec = resolveApplication(a.ledger, "r1", { accept: false, reason: "Already staffed" });
    if ("error" in dec) throw new Error(dec.error);
    expect(dec.ack.message).toContain("Already staffed");
  });
});
