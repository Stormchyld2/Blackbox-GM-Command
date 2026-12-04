import { beforeAll, describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/svelte";
import App from "../App.svelte";
import { OsState } from "../lib/os.svelte";
import { loadSubmissions, queueMessage, syncSubmissions } from "../lib/submit";
import { MAX_TOTAL_BYTES, prepareAttachments } from "../lib/attachments";
import { assetKey } from "../lib/assets";
import { memoryBlobs } from "../lib/blobs";
import { emptyMailState, folderRows, forwardDraft, loadMailState, markRead, archive, outbox, replyDraft, rows, saveDraft, saveMailState, unreadCount } from "../lib/mailbox";

const mem = (init: Record<string, string> = {}) => { const m = new Map<string, string>(Object.entries(init)); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), get length() { return m.size; }, key: (i: number) => [...m.keys()][i] ?? null }; };
const go = (hash: string) => { location.hash = hash; window.dispatchEvent(new PopStateEvent("popstate")); };
const key = "tokenAAAAAAAA";
const msg = (o: Record<string, unknown> = {}) => ({ id: "m-1", direction: "in", from: "Ben Okoye", fromId: "ben", to: "Ana Reyes", toId: "ana", subject: "Docks", body: "Meet at the docks", day: 3, state: "delivered", replyTo: "", kind: "player", ...o });
const view = (mail?: unknown[], o: Record<string, unknown> = {}) => ({ name: "Ana", campaignId: "c1", characterId: "ana", balances: { bank: 0, cash: 0, accessible: 0 }, sync: { era: "core", day: 3, revision: 1, epoch: "e" }, ...(mail ? { mail, mailTo: [{ id: "ben", name: "Ben Okoye" }] } : {}), ...o });
const store = (v: unknown, extra: Record<string, string> = {}) => mem({ "bb-os-profiles": JSON.stringify([{ token: key, base: "http://x", name: "" }]), ["bb-os-state:" + key]: JSON.stringify(v), ...extra });

describe("mail state", () => {
  it("splits folders, tracks unread, archive and the search", () => {
    const mail = [msg(), msg({ id: "m-2", subject: "Re: Docks", direction: "out", from: "Ana Reyes", to: "Ben Okoye", toId: "ben", fromId: "ana" }), msg({ id: "m-3", subject: "Statement", from: "Cindrix Financial", fromId: "", kind: "npc", body: "Ready." })] as never;
    let st = emptyMailState();
    const all = () => rows(mail, st);
    expect(folderRows(all(), [], st, "inbox", "").map((r) => r.subject)).toEqual(["Statement", "Docks"]);
    expect(folderRows(all(), [], st, "sent", "").map((r) => r.subject)).toEqual(["Re: Docks"]);
    expect(unreadCount(all(), st)).toBe(2);
    st = archive(markRead(st, "m-1"), "m-3");
    expect(unreadCount(all(), st)).toBe(0);
    expect(folderRows(all(), [], st, "archive", "").map((r) => r.subject)).toEqual(["Statement"]);
    expect(folderRows(all(), [], st, "inbox", "dock").map((r) => r.subject)).toEqual(["Docks"]);
  });
  it("replies to a character by id and to the GM or an NPC through the GM; forwards with no recipient", () => {
    const [a, b] = rows([msg(), msg({ id: "m-3", from: "Cindrix", fromId: "", kind: "npc" })] as never, emptyMailState());
    expect(replyDraft(a!)).toMatchObject({ to: "ben", replyTo: "m-1", subject: "Re: Docks" });
    expect(replyDraft(b!).to).toBe("gm");
    expect(forwardDraft(a!)).toMatchObject({ to: "", subject: "Fwd: Docks" });
    expect(forwardDraft(a!).body).toContain("Meet at the docks");
  });
  it("keeps drafts and reader state on the device, and survives garbage", () => {
    const s = mem();
    saveMailState(s, "ana", saveDraft(emptyMailState(), { id: "d1", to: "gm", subject: "S", body: "B", replyTo: "", updated: 1 }));
    expect(loadMailState(s, "ana").drafts).toHaveLength(1);
    s.setItem("bb-os-mail:bad", "{nope");
    expect(loadMailState(s, "bad")).toEqual(emptyMailState());
  });
});

describe("queueing a message", () => {
  const v = view([]);
  it("queues a stable envelope, refuses empty or unaddressed messages, and needs a first sync", () => {
    const s = store(v);
    expect(queueMessage(s, key, v as never, { to: "gm", fromName: "Ana", subject: " Hi ", body: " Can I? " }, 1000)).toBe("");
    const [q] = loadSubmissions(s, key);
    expect(q).toMatchObject({ kind: "message-send", status: "queued", env: { kind: "message-send", campaignId: "c1", characterId: "ana", payload: { to: "gm", subject: "Hi", body: "Can I?" } } });
    expect(queueMessage(s, key, v as never, { to: "", fromName: "", subject: "x", body: "" })).toContain("who");
    expect(queueMessage(s, key, v as never, { to: "gm", fromName: "", subject: "", body: " " })).toContain("Write");
    expect(queueMessage(mem(), key, null, { to: "gm", fromName: "", subject: "x", body: "" })).toContain("Connect");
  });
  it("an Outbox row disappears once GM Command's copy is in the view, and a refusal stays", () => {
    const s = store(v);
    queueMessage(s, key, v as never, { to: "ben", fromName: "Ana", subject: "A", body: "b" }, 1000);
    const subs = loadSubmissions(s, key);
    const names = { ben: "Ben Okoye", gm: "GM" };
    expect(outbox(subs, [], names, "Ana")).toMatchObject([{ subject: "A", to: "Ben Okoye", state: "queued" }]);
    expect(outbox(subs, [{ id: `m-${subs[0]!.id}` }] as never, names, "Ana")).toEqual([]);
    subs[0]!.status = "rejected"; subs[0]!.message = "Choose who the message is for.";
    expect(outbox(subs, [], names, "Ana")[0]).toMatchObject({ state: "rejected", note: "Choose who the message is for." });
  });
});

describe("Mailbox screen", () => {
  const open = (st: ReturnType<typeof mem>) => render(App, { state: new OsState(st, (() => Promise.reject(new TypeError("offline"))) as never) });

  it("asks to link, and says so when GM Command is too old", async () => {
    const r = open(mem()); go("#/mailbox");
    await waitFor(() => expect(screen.getByTestId("mail-unlinked")).toBeTruthy());
    r.unmount();
    open(store(view())); go("#/mailbox");
    await waitFor(() => expect(screen.getByTestId("mail-old")).toBeTruthy());
  });
  it("reads offline, marks read, replies from the detail and queues the reply in the Outbox", async () => {
    const st = store(view([msg()]));
    open(st); go("#/mailbox");
    await waitFor(() => expect(screen.getByTestId("mail-item")).toBeTruthy());
    expect(screen.getByTestId("mail-unread")).toBeTruthy();
    await fireEvent.click(screen.getByTestId("mail-item"));
    expect(screen.getByTestId("mail-text").textContent).toBe("Meet at the docks");
    await fireEvent.click(screen.getByTestId("mail-reply"));
    expect((screen.getByTestId("mail-to") as HTMLSelectElement).value).toBe("ben");
    expect((screen.getByTestId("mail-subject") as HTMLInputElement).value).toBe("Re: Docks");
    await fireEvent.input(screen.getByTestId("mail-body"), { target: { value: "On my way." } });
    await fireEvent.click(screen.getByTestId("mail-send"));
    await waitFor(() => expect(screen.getByTestId("mail-item").textContent).toContain("Waiting to reach GM Command"));
    expect(loadSubmissions(st, key)[0]).toMatchObject({ kind: "message-send", env: { payload: { to: "ben", replyTo: "m-1", body: "On my way." } } });
    expect(loadMailState(st, key).read).toContain("m-1");
  });
  it("saves a draft, archives and removes with a confirm", async () => {
    const st = store(view([msg()]));
    open(st); go("#/mailbox");
    await waitFor(() => expect(screen.getByTestId("mail-new")).toBeTruthy());
    await fireEvent.click(screen.getByTestId("mail-new"));
    await fireEvent.input(screen.getByTestId("mail-subject"), { target: { value: "Later" } });
    await fireEvent.click(screen.getByTestId("mail-save-draft"));
    await waitFor(() => expect(screen.getByTestId("mail-draft-item").textContent).toContain("Later"));
    await fireEvent.click(screen.getByTestId("mail-folder-inbox"));
    await fireEvent.click(screen.getByTestId("mail-item"));
    await fireEvent.click(screen.getByTestId("mail-archive"));
    await waitFor(() => expect(screen.getByTestId("mail-empty")).toBeTruthy());
    await fireEvent.click(screen.getByTestId("mail-folder-archive"));
    await fireEvent.click(screen.getByTestId("mail-item"));
    await fireEvent.click(screen.getByTestId("mail-remove"));
    expect(screen.getByTestId("mail-remove").textContent).toContain("Tap again");
    expect(loadMailState(st, key).removed).toEqual([]);
    await fireEvent.click(screen.getByTestId("mail-remove"));
    await waitFor(() => expect(loadMailState(st, key).removed).toEqual(["m-1"]));
  });
  it("shows a system notice from the software with no Reply button", async () => {
    open(store(view([msg({ id: "sys-order-1-confirmed", kind: "system", from: "Cindrix Market", fromId: "", subject: "Order confirmed", body: "Total: $55.98" })])));
    go("#/mailbox");
    await waitFor(() => expect(screen.getByTestId("mail-item").textContent).toContain("Order confirmed"));
    await fireEvent.click(screen.getByTestId("mail-item"));
    expect(screen.getByTestId("mail-text").textContent).toContain("$55.98");
    expect(screen.queryByTestId("mail-reply")).toBeNull();
    expect(screen.getByTestId("mail-forward")).toBeTruthy();
  });
  it("shows a held message of mine as waiting for the GM", async () => {
    open(store(view([msg({ id: "m-9", direction: "out", from: "Ana Reyes", to: "Ben Okoye", toId: "ben", state: "held", subject: "Held one" })])));
    go("#/mailbox");
    await waitFor(() => expect(screen.getByTestId("mail-folder-sent")).toBeTruthy());
    await fireEvent.click(screen.getByTestId("mail-folder-sent"));
    expect(screen.getByTestId("mail-item").textContent).toContain("Waiting for your GM to release it");
  });
});


describe("attachments", () => {
  const png = (name = "a.png", n = 100) => new File([new Uint8Array(n).fill(5)], name, { type: "image/png" });
  it("prepares pictures for sending, shrinking big ones, and refuses non-pictures, too many and too large", async () => {
    const shrunk: number[] = [];
    const shrink = async (f: Blob, max: number) => { shrunk.push(max); return f.size > 5 * max ? null : new Blob([new Uint8Array(max - 1)], { type: "image/jpeg" }); };
    const small = await prepareAttachments([png("a.png", 100)], shrink);
    expect("items" in small && small.items[0]).toMatchObject({ name: "a.png", mime: "image/png", size: 100 });
    expect(shrunk).toEqual([]);
    const big = await prepareAttachments([png("b.png", MAX_TOTAL_BYTES + 10)], shrink);
    expect("items" in big && big.items[0]).toMatchObject({ mime: "image/jpeg" });
    expect("error" in (await prepareAttachments([new File([new Uint8Array(5)], "x.pdf", { type: "application/pdf" })], shrink))).toBe(true);
    expect("error" in (await prepareAttachments([png(), png(), png(), png()], shrink))).toBe(true);
    expect("error" in (await prepareAttachments([png("c.png", MAX_TOTAL_BYTES * 20)], shrink))).toBe(true);
  });
  it("queues the pictures in the request, and drops their bytes once the request is sent", async () => {
    const v = view([]); const s = store(v);
    const pics = [{ name: "a.png", mime: "image/png", size: 3, data: "AQID" }];
    expect(queueMessage(s, key, v as never, { to: "gm", fromName: "Ana", subject: "Look", body: "x", attachments: pics }, 1000)).toBe("");
    expect((loadSubmissions(s, key)[0]!.env.payload as { attachments: unknown[] }).attachments).toEqual(pics);
    await syncSubmissions(s, key, "http://x", [], (async () => ({ status: 202 })) as never);
    const after = loadSubmissions(s, key)[0]!;
    expect(after.status).toBe("sent");
    expect(after.env.payload.attachments).toEqual([{ name: "a.png", mime: "image/png", size: 3 }]);
    expect(outbox([after], [], { gm: "GM" }, "Ana")[0]!.attachments).toHaveLength(1);
  });
});

describe("Mailbox attachments on screen", () => {
  beforeAll(() => {
    (URL as unknown as { createObjectURL: () => string }).createObjectURL = () => "blob:test";
    (URL as unknown as { revokeObjectURL: () => void }).revokeObjectURL = () => {};
  });
  const FILE = "c".repeat(64);
  const withPic = () => view([msg({ attachments: [{ id: FILE, name: "clue.png", mime: "image/png", size: 4096 }] })]);
  const run = (blobs = memoryBlobs()) => { render(App, { state: new OsState(store(withPic()), (() => Promise.reject(new TypeError("offline"))) as never, blobs) }); go("#/mailbox"); return blobs; };

  it("says a picture is still downloading until the file is on the phone", async () => {
    run();
    await waitFor(() => expect(screen.getByTestId("mail-item").textContent).toContain("1 picture"));
    await fireEvent.click(screen.getByTestId("mail-item"));
    expect(screen.getByTestId("mail-attachment-pending").textContent).toContain("still downloading");
  });
  it("shows the picture and offers Save to phone once it is there", async () => {
    const blobs = memoryBlobs();
    await blobs.put(assetKey(FILE), new Blob([new Uint8Array(4)], { type: "image/png" }));
    run(blobs);
    await waitFor(() => expect(screen.getByTestId("mail-item")).toBeTruthy());
    await fireEvent.click(screen.getByTestId("mail-item"));
    await waitFor(() => expect(screen.getByTestId("mail-attachment-save")).toBeTruthy());
    expect(screen.getByTestId("mail-attachment").querySelector("img")!.getAttribute("alt")).toBe("clue.png");
  });
  it("attaches a picture while writing, and can remove it", async () => {
    run();
    await waitFor(() => expect(screen.getByTestId("mail-new")).toBeTruthy());
    await fireEvent.click(screen.getByTestId("mail-new"));
    const input = screen.getByTestId("mail-pictures") as HTMLInputElement;
    Object.defineProperty(input, "files", { value: [new File([new Uint8Array(500)], "photo.png", { type: "image/png" })], configurable: true });
    await fireEvent.change(input);
    await waitFor(() => expect(screen.getByTestId("mail-picture").textContent).toContain("photo.png"));
    await fireEvent.click(screen.getByTestId("mail-picture-remove"));
    expect(screen.queryByTestId("mail-picture")).toBeNull();
    Object.defineProperty(input, "files", { value: [new File([new Uint8Array(5)], "x.pdf", { type: "application/pdf" })], configurable: true });
    await fireEvent.change(input);
    await waitFor(() => expect(screen.getByTestId("mail-attach-error").textContent).toContain("not a picture"));
  });
});
