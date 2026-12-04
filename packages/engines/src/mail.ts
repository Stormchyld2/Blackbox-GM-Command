/**
 * Mailbox (docs/BLACKBOX-OS-MAILBOX.md): one correspondence system for Core digital messaging, Signal Lost restricted
 * communications and Dead Zone dispatches. GM Command is the hub. Players send over the existing request channel; a message
 * between player characters is delivered automatically with no routine GM approval, unless the GM turns on "hold for release"
 * (the GM controls era delivery restrictions; this module invents none). Visible correspondence is separate from sync envelopes:
 * a message is a record here, a request is only how it travelled. Everything is pure; a player only ever receives what
 * `playerMail` builds for them.
 */
export type MailKind = "player" | "gm" | "npc" | "system";
export type MailStatus = "delivered" | "held" | "discarded";
/** Special recipients: the GM, and the whole party. Anything else is a character id. */
export const TO_GM = "gm";
export const TO_PARTY = "party";
export const MAX_SUBJECT = 120;
export const MAX_BODY = 4000;
export const MAX_MAIL = 5000;
/** Pictures only for now (photos, scans, maps): the sharing server grants them as content-hashed files, like Evidence. */
export const MAX_ATTACHMENTS = 3;
export const MAIL_VIEW_LIMIT = 300;

/** A picture attached to a message. `imageId` is the GM host's own local image id; it never leaves the host. */
export interface MailAttachment { imageId: string; name: string; mime: string; size: number }

export interface MailMessage {
  id: string;
  kind: MailKind;
  /** Character id for a player, "gm" for the GM, or empty for an NPC or organization the GM writes as. */
  from: string;
  fromName: string;
  to: string;
  subject: string;
  body: string;
  /** Campaign calendar day it was sent. */
  day: number;
  status: MailStatus;
  replyTo: string;
  attachments: MailAttachment[];
}

const s = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
function attachmentsOf(raw: unknown): MailAttachment[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_ATTACHMENTS).filter((a) => a && typeof a.imageId === "string" && /^[a-z0-9-]{1,64}$/i.test(a.imageId)).map((a) => ({ imageId: a.imageId as string, name: s(a.name, 120), mime: s(a.mime, 60), size: typeof a.size === "number" && Number.isFinite(a.size) ? Math.max(0, Math.floor(a.size)) : 0 }));
}
export function normalizeMail(raw: unknown): MailMessage[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: MailMessage[] = [];
  for (const r of raw.slice(0, MAX_MAIL) as Record<string, unknown>[]) {
    if (!r || typeof r.id !== "string" || !r.id || seen.has(r.id)) continue;
    seen.add(r.id);
    out.push({
      id: r.id, kind: (["player", "gm", "npc", "system"] as const).includes(r.kind as MailKind) ? (r.kind as MailKind) : "gm",
      from: s(r.from, 80), fromName: s(r.fromName, 80), to: s(r.to, 80), subject: s(r.subject, MAX_SUBJECT), body: s(r.body, MAX_BODY),
      day: typeof r.day === "number" && Number.isFinite(r.day) ? Math.max(0, Math.floor(r.day)) : 0,
      status: (["delivered", "held", "discarded"] as const).includes(r.status as MailStatus) ? (r.status as MailStatus) : "delivered", replyTo: s(r.replyTo, 80),
      attachments: attachmentsOf(r.attachments),
    });
  }
  return out;
}

export interface Outgoing { subject: string; body: string }
/** Returns what is wrong with a message, or "". */
export function checkOutgoing(m: Outgoing): string {
  if (!m.body.trim() && !m.subject.trim()) return "Write a subject or a message first.";
  if (m.subject.length > MAX_SUBJECT) return `The subject is longer than ${MAX_SUBJECT} characters.`;
  if (m.body.length > MAX_BODY) return `The message is longer than ${MAX_BODY} characters.`;
  return "";
}

export interface PlayerSend { id: string; from: string; fromName: string; to: string; subject: string; body: string; replyTo?: string; attachments?: MailAttachment[] }
export type Delivery = { ok: true; held: boolean } | { ok: false; error: string };

/**
 * Add a player's message. `recipients` maps every player character id to its name. A repeat of the same message id changes
 * nothing, so a replay after a crash or a restore never makes a second copy.
 */
export function addPlayerMessage(mail: MailMessage[], m: PlayerSend, ctx: { recipients: Record<string, string>; day: number; hold: boolean }): { mail: MailMessage[]; delivery: Delivery } {
  const id = `m-${m.id}`;
  const existing = mail.find((x) => x.id === id);
  if (existing) return { mail, delivery: { ok: true, held: existing.status === "held" } };
  const bad = checkOutgoing(m);
  if (bad) return { mail, delivery: { ok: false, error: bad } };
  if (mail.length >= MAX_MAIL) return { mail, delivery: { ok: false, error: "The mailbox is full. Ask your GM to clear old messages." } };
  const toGm = m.to === TO_GM;
  // A player can write to the GM, to one other character, or to the whole party (for example to share a map).
  if (!toGm && m.to !== TO_PARTY && (!ctx.recipients[m.to] || m.to === m.from)) return { mail, delivery: { ok: false, error: "Choose who the message is for." } };
  // Mail to the GM is never held; mail to another character is held only when the GM has turned that on.
  const held = !toGm && ctx.hold;
  const msg: MailMessage = { id, kind: "player", from: m.from, fromName: m.fromName, to: m.to, subject: m.subject.trim(), body: m.body.trim(), day: ctx.day, status: held ? "held" : "delivered", replyTo: m.replyTo ?? "", attachments: attachmentsOf(m.attachments) };
  return { mail: [...mail, msg], delivery: { ok: true, held } };
}

export const releaseMessage = (mail: MailMessage[], id: string): MailMessage[] => mail.map((m) => (m.id === id && m.status === "held" ? { ...m, status: "delivered" } : m));
export const discardMessage = (mail: MailMessage[], id: string): MailMessage[] => mail.map((m) => (m.id === id && m.status === "held" ? { ...m, status: "discarded" } : m));

export interface PlayerMail {
  id: string;
  direction: "in" | "out";
  from: string;
  /** The sender's character id when a player wrote it (so a reply can be addressed), otherwise empty. */
  fromId: string;
  to: string;
  /** "gm", "party" or the recipient character id. */
  toId: string;
  subject: string;
  body: string;
  day: number;
  /** For something this character sent: whether it has been delivered or is waiting for the GM to release it. */
  state: "delivered" | "held";
  replyTo: string;
  /** Who it came from: a character, the GM, or an NPC or organization. */
  kind: MailKind;
  /** Pictures on the message, as granted files (never the host's local ids). */
  attachments: { id: string; name: string; mime: string; size: number }[];
}

/**
 * One character's mail: messages sent to them (delivered only) and messages they sent. Other characters' mail, held messages
 * meant for them, discarded messages and the GM's own correspondence with others are never included. Newest last, capped.
 */
export function playerMail(mail: MailMessage[], characterId: string, nameOf: (id: string) => string, assetOf: (imageId: string) => { id: string; mime: string; size: number } | undefined = () => undefined): PlayerMail[] {
  const out: PlayerMail[] = [];
  for (const m of mail) {
    if (m.status === "discarded") continue;
    const incoming = m.status === "delivered" && (m.to === characterId || (m.to === TO_PARTY && m.from !== characterId));
    const outgoing = m.kind === "player" && m.from === characterId;
    if (!incoming && !outgoing) continue;
    const toName = m.to === TO_GM ? "GM" : m.to === TO_PARTY ? "The whole party" : nameOf(m.to);
    out.push({
      id: m.id, direction: incoming && !outgoing ? "in" : "out", fromId: m.kind === "player" ? m.from : "", toId: m.to, from: m.kind === "player" ? nameOf(m.from) || m.fromName : m.fromName || "GM", to: toName,
      subject: m.subject, body: m.body, day: m.day, state: m.status === "held" ? "held" : "delivered", replyTo: m.replyTo, kind: m.kind,
      attachments: m.attachments.map((a) => { const f = assetOf(a.imageId); return f ? { id: f.id, name: a.name, mime: f.mime, size: f.size } : undefined; }).filter((a): a is PlayerMail["attachments"][number] => !!a),
    });
  }
  return out.slice(-MAIL_VIEW_LIMIT);
}

/** The messages waiting for the GM: sent to the GM by players (so the GM can read and answer them). */
export const gmInbox = (mail: MailMessage[]) => mail.filter((m) => m.to === TO_GM && m.status === "delivered");
export const heldMail = (mail: MailMessage[]) => mail.filter((m) => m.status === "held");
