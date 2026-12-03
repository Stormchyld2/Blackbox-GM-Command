/**
 * Mailbox, GM side (docs/BLACKBOX-OS-MAILBOX.md). The mail lives in the campaign. A player's message arrives through the
 * sharing server and is stored here; it is delivered automatically unless the GM has turned on "hold for release".
 */
import { addPlayerMessage, MAX_ATTACHMENTS, type MailAttachment, discardMessage, gmInbox, heldMail, releaseMessage, TO_GM, TO_PARTY, checkOutgoing, MAX_MAIL, type Delivery, type MailMessage, type PlayerSend } from "@blackbox/engines";
import { campaign } from "./campaign.svelte";
import { pcRows, ledger } from "./finance.svelte";
import { addImage } from "./handoutImages";

export const mailList = (): MailMessage[] => $state.snapshot(campaign.value.mail) as MailMessage[];
/** Local ids of every picture attached to a message (for campaign export and for granting files to recipients). */
export const mailImageIds = (): string[] => [...new Set(campaign.value.mail.flatMap((m) => m.attachments.map((a) => a.imageId)))];
export const holdOn = (): boolean => campaign.value.mailSettings.hold;
export const setHold = (hold: boolean) => campaign.update({ mailSettings: { hold } });

const recipients = (): Record<string, string> => Object.fromEntries(pcRows().map((r) => [r.id, r.name]));
const nameOf = (id: string) => recipients()[id] ?? "";

/**
 * Stores a player's message. The campaign is saved here, before the ledger commits the acknowledgement, so a failed save
 * rejects the request and the phone sends it again; a repeat of the same message id never makes a second copy.
 */
export function deliverFromPlayer(m: PlayerSend): Delivery {
  const r = addPlayerMessage(mailList(), { ...m, fromName: nameOf(m.from) || m.fromName }, { recipients: recipients(), day: campaign.value.calendar.day, hold: holdOn() });
  if (!r.delivery.ok) return r.delivery;
  const before = mailList();
  if (r.mail.length !== before.length) {
    campaign.update({ mail: r.mail });
    // A failed save is undone in memory too, so the phone's repeat is stored afresh instead of being taken for a duplicate.
    if (campaign.saveFailed) { campaign.update({ mail: before }); return { ok: false, error: "The GM's device could not save the message. Try again." }; }
  }
  return r.delivery;
}

/** What the GM sees: mail sent to the GM, and messages held for release. Other characters' mail is not shown. */
export const inbox = () => gmInbox(mailList());
export const held = () => heldMail(mailList());

export const release = (id: string) => campaign.update({ mail: releaseMessage(mailList(), id) });
export const discard = (id: string) => campaign.update({ mail: discardMessage(mailList(), id) });

/** The GM (or an NPC or organization the GM writes as) sends to one character or the whole party. Returns "" or what is wrong. */
export function composeFromGm(d: { to: string; asName: string; npc: boolean; subject: string; body: string; replyTo?: string; attachments?: MailAttachment[] }): string {
  const bad = checkOutgoing(d);
  if (bad) return bad;
  if (d.to !== TO_PARTY && !recipients()[d.to]) return "Choose who the message is for.";
  const mail = mailList();
  if (mail.length >= MAX_MAIL) return "The mailbox is full. Clear old messages first.";
  const msg: MailMessage = {
    id: `g-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, kind: d.npc ? "npc" : "gm", from: "", fromName: d.asName.trim().slice(0, 80) || (d.npc ? "Unknown sender" : "GM"),
    to: d.to, subject: d.subject.trim(), body: d.body.trim(), day: campaign.value.calendar.day, status: "delivered", replyTo: d.replyTo ?? "",
    attachments: (d.attachments ?? []).slice(0, MAX_ATTACHMENTS),
  };
  campaign.update({ mail: [...mail, msg] });
  return "";
}
export const clearMail = () => campaign.update({ mail: [] });
export { TO_GM, TO_PARTY };

/** Stores the pictures the GM picked and returns references for composeFromGm, or what went wrong. */
export async function storeGmAttachments(files: File[]): Promise<{ refs: MailAttachment[] } | { error: string }> {
  if (files.length > MAX_ATTACHMENTS) return { error: `A message carries at most ${MAX_ATTACHMENTS} pictures.` };
  const refs: MailAttachment[] = [];
  for (const f of files) {
    const r = await addImage(f);
    if ("error" in r) return { error: r.error };
    refs.push({ imageId: r.id, name: f.name.slice(0, 120), mime: f.type, size: f.size });
  }
  return { refs };
}

const MAX_PHONE_PICTURE_TOTAL = 200 * 1024;
const PHONE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];
const fromBase64 = (data: string, type: string, name: string): File | null => {
  try {
    const bin = atob(data);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new File([bytes], name, { type });
  } catch { return null; }
};
/**
 * A phone sends its pictures inside the request. Before the request is applied, this stores them as the host's own images and
 * replaces them with references. Anything a phone claims about the host's ids is discarded: the references come only from here.
 * A refused picture makes the request fail with a reason (attachError) and stores nothing from that message.
 */
export async function prepareIncomingMail(envelope: { id: string; kind: string; payload?: Record<string, unknown> }): Promise<void> {
  if (envelope.kind !== "message-send") return;
  const p = (envelope.payload ??= {});
  const raw = p.attachments;
  p.attachments = [];
  delete p.attachError;
  if (raw === undefined || (Array.isArray(raw) && !raw.length)) return;
  // A repeat of a request that was already answered stores nothing again.
  if (ledger().commerce.acks[envelope.id]) return;
  const fail = (m: string) => { p.attachError = m; };
  if (!Array.isArray(raw)) return fail("The pictures could not be read.");
  if (raw.length > MAX_ATTACHMENTS) return fail(`A message carries at most ${MAX_ATTACHMENTS} pictures.`);
  const files: File[] = [];
  let total = 0;
  for (const a of raw as Record<string, unknown>[]) {
    const mime = typeof a?.mime === "string" ? a.mime : "";
    const name = typeof a?.name === "string" ? a.name.slice(0, 120) : "picture";
    if (!PHONE_TYPES.includes(mime)) return fail("Only pictures (PNG, JPEG, WebP or GIF) can be attached.");
    const f = typeof a?.data === "string" ? fromBase64(a.data, mime, name) : null;
    if (!f || !f.size) return fail("A picture could not be read.");
    total += f.size;
    files.push(f);
  }
  if (total > MAX_PHONE_PICTURE_TOTAL) return fail("The pictures are too large to send. Attach smaller ones.");
  const stored = await storeGmAttachments(files);
  if ("error" in stored) return fail(stored.error);
  p.attachments = stored.refs;
}
