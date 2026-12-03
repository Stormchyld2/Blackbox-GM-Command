/**
 * Mailbox, GM side (docs/BLACKBOX-OS-MAILBOX.md). The mail lives in the campaign. A player's message arrives through the
 * sharing server and is stored here; it is delivered automatically unless the GM has turned on "hold for release".
 */
import { addPlayerMessage, discardMessage, gmInbox, heldMail, releaseMessage, TO_GM, TO_PARTY, checkOutgoing, MAX_MAIL, type Delivery, type MailMessage, type PlayerSend } from "@blackbox/engines";
import { campaign } from "./campaign.svelte";
import { pcRows } from "./finance.svelte";

export const mailList = (): MailMessage[] => $state.snapshot(campaign.value.mail) as MailMessage[];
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
export function composeFromGm(d: { to: string; asName: string; npc: boolean; subject: string; body: string; replyTo?: string }): string {
  const bad = checkOutgoing(d);
  if (bad) return bad;
  if (d.to !== TO_PARTY && !recipients()[d.to]) return "Choose who the message is for.";
  const mail = mailList();
  if (mail.length >= MAX_MAIL) return "The mailbox is full. Clear old messages first.";
  const msg: MailMessage = {
    id: `g-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`, kind: d.npc ? "npc" : "gm", from: "", fromName: d.asName.trim().slice(0, 80) || (d.npc ? "Unknown sender" : "GM"),
    to: d.to, subject: d.subject.trim(), body: d.body.trim(), day: campaign.value.calendar.day, status: "delivered", replyTo: d.replyTo ?? "",
  };
  campaign.update({ mail: [...mail, msg] });
  return "";
}
export const clearMail = () => campaign.update({ mail: [] });
export { TO_GM, TO_PARTY };
