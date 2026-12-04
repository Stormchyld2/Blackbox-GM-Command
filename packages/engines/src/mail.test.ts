import { describe, expect, it } from "vitest";
import { marketProduct } from "@blackbox/rules";
import {
  MAX_BODY, MAX_MAIL, TO_GM, TO_PARTY, addPlayerMessage, applyRequest, checkOutgoing, discardMessage, emptyLedger, gmInbox, heldMail, normalizeMail,
  playerMail, releaseMessage, type Envelope, type MailMessage, type PlayerSend,
} from "./index";

const names: Record<string, string> = { ana: "Ana Reyes", ben: "Ben Okoye", cy: "Cy Park" };
const nameOf = (id: string) => names[id] ?? "";
const send = (o: Partial<PlayerSend> = {}): PlayerSend => ({ id: "q1", from: "ana", fromName: "Ana Reyes", to: "ben", subject: "Tonight", body: "Meet at the pier.", ...o });
const ctx = (hold = false) => ({ recipients: names, day: 3, hold });

describe("adding a player's message", () => {
  it("delivers a message to another character automatically", () => {
    const r = addPlayerMessage([], send(), ctx());
    expect(r.delivery).toEqual({ ok: true, held: false });
    expect(r.mail[0]).toMatchObject({ id: "m-q1", kind: "player", from: "ana", to: "ben", status: "delivered", day: 3 });
  });
  it("holds it for the GM only when the GM turned holding on, and never holds mail to the GM", () => {
    expect(addPlayerMessage([], send(), ctx(true)).delivery).toEqual({ ok: true, held: true });
    expect(addPlayerMessage([], send({ to: TO_GM }), ctx(true)).delivery).toEqual({ ok: true, held: false });
  });
  it("a replay of the same message adds nothing", () => {
    const a = addPlayerMessage([], send(), ctx());
    expect(addPlayerMessage(a.mail, send(), ctx()).mail).toBe(a.mail);
  });
  it("refuses unknown recipients, yourself, empty, oversized, and a full mailbox", () => {
    for (const bad of [send({ to: "nobody" }), send({ to: "ana" }), send({ subject: "", body: " " }), send({ body: "x".repeat(MAX_BODY + 1) })]) expect(addPlayerMessage([], bad, ctx()).delivery.ok).toBe(false);
    expect(checkOutgoing({ subject: "a".repeat(500), body: "" })).toContain("subject");
    const full = Array.from({ length: MAX_MAIL }, (_, i) => ({ id: "x" + i, kind: "gm", from: "gm", fromName: "GM", to: "ana", subject: "", body: "", day: 0, status: "delivered", replyTo: "" }) as MailMessage);
    expect(addPlayerMessage(full, send(), ctx()).delivery.ok).toBe(false);
  });
  it("the GM releases or discards held mail, once", () => {
    const held = addPlayerMessage([], send(), ctx(true)).mail;
    expect(heldMail(held).length).toBe(1);
    expect(releaseMessage(held, "m-q1")[0]!.status).toBe("delivered");
    expect(discardMessage(held, "m-q1")[0]!.status).toBe("discarded");
    expect(discardMessage(releaseMessage(held, "m-q1"), "m-q1")[0]!.status).toBe("delivered");
  });
});

describe("what a player can see", () => {
  const mail = (): MailMessage[] => {
    let m: MailMessage[] = [];
    m = addPlayerMessage(m, send({ id: "1", to: "ben", subject: "A to B" }), ctx()).mail;
    m = addPlayerMessage(m, send({ id: "2", from: "cy", fromName: "Cy Park", to: "ben", subject: "C to B" }), ctx()).mail;
    m = addPlayerMessage(m, send({ id: "3", to: TO_GM, subject: "A to GM" }), ctx()).mail;
    m = addPlayerMessage(m, send({ id: "4", to: "cy", subject: "Held A to C" }), ctx(true)).mail;
    m.push({ id: "g1", kind: "gm", from: "gm", fromName: "Fixer Mara", to: "ana", subject: "From an NPC", body: "Pier 3.", day: 2, status: "delivered", replyTo: "", attachments: [] });
    m.push({ id: "g2", kind: "gm", from: "gm", fromName: "GM", to: "ben", subject: "Only Ben", body: "x", day: 2, status: "delivered", replyTo: "", attachments: [] });
    m.push({ id: "g3", kind: "gm", from: "gm", fromName: "GM", to: TO_PARTY, subject: "To everyone", body: "y", day: 2, status: "delivered", replyTo: "", attachments: [] });
    return m;
  };
  it("shows a character only their own mail and what is addressed to them or the party", () => {
    const a = playerMail(mail(), "ana", nameOf);
    expect(a.map((m) => m.subject)).toEqual(["A to B", "A to GM", "Held A to C", "From an NPC", "To everyone"]);
    expect(playerMail(mail(), "ben", nameOf).map((m) => m.subject)).toEqual(["A to B", "C to B", "Only Ben", "To everyone"]);
    expect(playerMail(mail(), "cy", nameOf).map((m) => m.subject)).toEqual(["C to B", "To everyone"]);
  });
  it("marks direction and shows held mail only to its sender, as waiting", () => {
    const a = playerMail(mail(), "ana", nameOf);
    expect(a.find((m) => m.subject === "Held A to C")).toMatchObject({ direction: "out", state: "held" });
    expect(a.find((m) => m.subject === "From an NPC")).toMatchObject({ direction: "in", from: "Fixer Mara", kind: "gm" });
    expect(playerMail(mail(), "cy", nameOf).some((m) => m.subject === "Held A to C")).toBe(false);
    const toParty = a.find((m) => m.subject === "To everyone")!;
    expect(toParty).toMatchObject({ direction: "in", to: "The whole party" });
  });
  it("never shows discarded mail, and sends only allow-listed fields", () => {
    const m = discardMessage(mail(), "m-4");
    expect(playerMail(m, "ana", nameOf).some((x) => x.subject === "Held A to C")).toBe(false);
    expect(Object.keys(playerMail(mail(), "ana", nameOf)[0]!).sort()).toEqual(["attachments", "body", "day", "direction", "from", "fromId", "id", "kind", "replyTo", "state", "subject", "to", "toId"]);
  });
  it("the GM's inbox is what players sent to the GM", () => {
    expect(gmInbox(mail()).map((m) => m.subject)).toEqual(["A to GM"]);
  });
  it("cleans up stored mail it did not write", () => {
    expect(normalizeMail([{ id: "a", kind: "x", status: "weird", body: 5 }, { id: "a" }, null, { nope: 1 }]).length).toBe(1);
    expect(normalizeMail("x")).toEqual([]);
  });
});

describe("message requests", () => {
  const cat = marketProduct;
  const env = (o: Partial<Envelope> = {}): Envelope => ({ id: "q1", campaignId: "camp1", characterId: "ana", kind: "message-send", payload: { to: "ben", subject: "Hi", body: "Hello", fromName: "Ana Reyes" }, ...o });
  const deliver = (hold = false) => { const box: MailMessage[] = []; return { box, fn: (m: PlayerSend) => { const r = addPlayerMessage(box, m, ctx(hold)); box.splice(0, box.length, ...r.mail); return r.delivery; } }; };
  it("answers delivered, or waiting for release", () => {
    const d = deliver();
    expect(applyRequest(emptyLedger("camp1"), cat, env(), { authenticated: "ana", era: "core", deliver: d.fn }).ack).toMatchObject({ status: "accepted", message: "Delivered." });
    const h = deliver(true);
    expect(applyRequest(emptyLedger("camp1"), cat, env(), { authenticated: "ana", era: "core", deliver: h.fn }).ack.message).toContain("release");
  });
  it("a replay gets the stored answer and adds no second message", () => {
    const d = deliver();
    const first = applyRequest(emptyLedger("camp1"), cat, env(), { authenticated: "ana", era: "core", deliver: d.fn });
    const again = applyRequest(first.ledger, cat, env(), { authenticated: "ana", era: "core", deliver: d.fn });
    expect(again.ack.status).toBe("duplicate");
    expect(d.box.length).toBe(1);
  });
  it("rejects someone else's character and an unavailable mailbox", () => {
    expect(applyRequest(emptyLedger("camp1"), cat, env({ characterId: "ben" }), { authenticated: "ana", era: "core", deliver: deliver().fn }).ack.status).toBe("rejected");
    expect(applyRequest(emptyLedger("camp1"), cat, env(), { authenticated: "ana", era: "core" }).ack.status).toBe("rejected");
    expect(applyRequest(emptyLedger("camp1"), cat, env({ payload: { to: "ben" } }), { authenticated: "ana", era: "core", deliver: deliver().fn }).ack.status).toBe("rejected");
  });
});

describe("attachments", () => {
  const ref = { imageId: "img1", name: "photo.jpg", mime: "image/jpeg", size: 9 };
  const file = (id: string) => (id === "img1" ? { id: "f".repeat(64), mime: "image/jpeg", size: 9 } : undefined);
  it("stores at most three pictures on a message and only well-formed references", () => {
    const m = addPlayerMessage([], { ...send({ id: "a", to: "ben" }), attachments: [ref, ref, ref, ref, { imageId: "../x", name: "bad", mime: "", size: 1 } as never] }, ctx()).mail[0]!;
    expect(m.attachments).toHaveLength(3);
    expect(normalizeMail([{ id: "x", attachments: [{ imageId: "../evil" }, ref] }])[0]!.attachments).toEqual([ref]);
  });
  it("gives the recipient granted files, never the host's local id, and nothing for a picture that cannot be sent", () => {
    const msg = addPlayerMessage([], { ...send({ id: "a", to: "ben" }), attachments: [ref, { ...ref, imageId: "gone" }] }, ctx()).mail;
    const seen = playerMail(msg, "ben", nameOf, file)[0]!;
    expect(seen.attachments).toEqual([{ id: "f".repeat(64), name: "photo.jpg", mime: "image/jpeg", size: 9 }]);
    expect(JSON.stringify(seen)).not.toContain("img1");
    expect(playerMail(msg, "cy", nameOf, file)).toEqual([]);
  });
  it("a request whose pictures were refused is rejected with the reason", () => {
    const e = { id: "r1", campaignId: "camp1", characterId: "ana", kind: "message-send" as const, payload: { to: "gm", subject: "x", body: "y", attachError: "A picture is too large." } };
    expect(applyRequest(emptyLedger("camp1"), marketProduct, e as never, { authenticated: "ana", era: "core", deliver: () => ({ ok: true, held: false }) }).ack).toMatchObject({ status: "rejected", message: "A picture is too large." });
  });
});

describe("a player writing to the whole party", () => {
  it("delivers to every other character, not back to the sender, and is held only when the GM holds mail", () => {
    const m = addPlayerMessage([], send({ id: "p1", to: TO_PARTY, subject: "Map" }), ctx()).mail;
    expect(playerMail(m, "ben", nameOf).map((x) => x.subject)).toEqual(["Map"]);
    expect(playerMail(m, "cy", nameOf).map((x) => x.subject)).toEqual(["Map"]);
    expect(playerMail(m, "ana", nameOf)[0]).toMatchObject({ direction: "out", to: "The whole party" });
    expect(addPlayerMessage([], send({ id: "p2", to: TO_PARTY }), ctx()).delivery).toEqual({ ok: true, held: false });
    const held = addPlayerMessage([], send({ id: "p3", to: TO_PARTY }), ctx(true));
    expect(held.delivery).toEqual({ ok: true, held: true });
    expect(playerMail(held.mail, "ben", nameOf)).toEqual([]);
  });
});
