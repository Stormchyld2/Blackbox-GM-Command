import type { PlayerMail } from "@blackbox/engines";
import type { Store } from "./profiles";
import type { Submission } from "./submit";

/**
 * Mailbox (docs/BLACKBOX-OS-MAILBOX.md), phone side. The messages themselves are GM Command's record and arrive in the
 * confirmed view, so reading works offline from the last copy. What lives here is only this reader's own state: which
 * messages are read, archived or removed from view, and unsent drafts. Removing a message hides it on this phone; it does
 * not recall anything already sent.
 */
export const MAIL_PREFIX = "bb-os-mail:";
export const mailKey = (scope: string) => MAIL_PREFIX + scope;
export type Folder = "inbox" | "sent" | "outbox" | "drafts" | "archive";
export const FOLDERS: { id: Folder; label: string }[] = [
  { id: "inbox", label: "Inbox" }, { id: "sent", label: "Sent" }, { id: "outbox", label: "Outbox" }, { id: "drafts", label: "Drafts" }, { id: "archive", label: "Archive" },
];

export interface Draft { id: string; to: string; subject: string; body: string; replyTo: string; updated: number }
export interface MailState { version: 1; read: string[]; archived: string[]; removed: string[]; drafts: Draft[] }
export const emptyMailState = (): MailState => ({ version: 1, read: [], archived: [], removed: [], drafts: [] });
const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(-5000) : []);
const str = (v: unknown) => (typeof v === "string" ? v : "");

export function loadMailState(store: Store, scope: string): MailState {
  try {
    const raw = JSON.parse(store.getItem(mailKey(scope)) ?? "null") as Partial<MailState> | null;
    if (!raw || typeof raw !== "object") return emptyMailState();
    return {
      version: 1, read: strs(raw.read), archived: strs(raw.archived), removed: strs(raw.removed),
      drafts: (Array.isArray(raw.drafts) ? raw.drafts : []).filter((d) => d && typeof d.id === "string").slice(0, 200)
        .map((d) => ({ id: d.id, to: str(d.to), subject: str(d.subject), body: str(d.body), replyTo: str(d.replyTo), updated: Number(d.updated) || 0 })),
    };
  } catch { return emptyMailState(); }
}
export function saveMailState(store: Store, scope: string, s: MailState): boolean {
  try { store.setItem(mailKey(scope), JSON.stringify(s)); return true; } catch { return false; }
}

let counter = 0;
export const newDraft = (init: Partial<Draft> = {}, now = Date.now()): Draft => ({ id: `d${now.toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 5)}`, to: "", subject: "", body: "", replyTo: "", updated: now, ...init });

const toggle = (list: string[], id: string, on: boolean) => (on ? [...new Set([...list, id])] : list.filter((x) => x !== id));
export const markRead = (s: MailState, id: string, on = true): MailState => ({ ...s, read: toggle(s.read, id, on) });
export const archive = (s: MailState, id: string, on = true): MailState => ({ ...s, archived: toggle(s.archived, id, on) });
export const removeFromView = (s: MailState, id: string): MailState => ({ ...s, removed: toggle(s.removed, id, true) });
export const saveDraft = (s: MailState, d: Draft): MailState => ({ ...s, drafts: [d, ...s.drafts.filter((x) => x.id !== d.id)] });
export const deleteDraft = (s: MailState, id: string): MailState => ({ ...s, drafts: s.drafts.filter((x) => x.id !== id) });

export interface Row {
  id: string; direction: "in" | "out"; from: string; to: string; toId: string; fromId: string; subject: string; body: string; day: number; replyTo: string;
  kind: PlayerMail["kind"]; unread: boolean;
  /** For outgoing mail: delivered, waiting for the GM to release it, or not yet received by GM Command. */
  state: "delivered" | "held" | "queued" | "sent" | "rejected";
  note: string;
  /** The queued request behind an outbox row. */
  requestId: string;
  /** Pictures on the message: granted files to view or save. For an Outbox row, only their names. */
  attachments: { id: string; name: string; mime: string; size: number }[];
}

/** Messages this character has written that GM Command has not stored yet (or refused). */
export function outbox(subs: Submission[], mail: PlayerMail[], names: Record<string, string>, me: string): Row[] {
  const stored = new Set(mail.map((m) => m.id));
  return subs.filter((s) => s.kind === "message-send" && !stored.has(`m-${s.id}`)).map((s) => {
    const p = s.env.payload as { to?: string; subject?: string; body?: string; replyTo?: string; attachments?: { name?: string; mime?: string; size?: number }[] };
    const to = String(p.to ?? "");
    return {
      id: `m-${s.id}`, direction: "out" as const, from: me, fromId: "", to: to === "gm" ? "GM" : names[to] || "Unknown", toId: to, subject: String(p.subject ?? ""), body: String(p.body ?? ""), day: 0, replyTo: String(p.replyTo ?? ""),
      kind: "player" as const, unread: false, state: s.status === "rejected" ? "rejected" as const : s.status === "queued" ? "queued" as const : "sent" as const, note: s.message, requestId: s.id,
      attachments: (Array.isArray(p.attachments) ? p.attachments : []).map((a, i) => ({ id: `out-${s.id}-${i}`, name: String(a.name ?? ""), mime: String(a.mime ?? ""), size: Number(a.size) || 0 })),
    };
  });
}

export function rows(mail: PlayerMail[], st: MailState): Row[] {
  return mail.filter((m) => !st.removed.includes(m.id)).map((m) => ({
    id: m.id, direction: m.direction, from: m.from, fromId: m.fromId, to: m.to, toId: m.toId, subject: m.subject, body: m.body, day: m.day, replyTo: m.replyTo, kind: m.kind,
    unread: m.direction === "in" && !st.read.includes(m.id), state: m.state, note: m.state === "held" ? "Waiting for your GM to release it." : "", requestId: "", attachments: m.attachments ?? [],
  }));
}

/** One folder's messages, newest first, filtered by a search over sender, recipient, subject and text. */
export function folderRows(all: Row[], out: Row[], st: MailState, folder: Folder, query: string): Row[] {
  const q = query.trim().toLowerCase();
  const hit = (r: Row) => !q || [r.from, r.to, r.subject, r.body].some((t) => t.toLowerCase().includes(q));
  const arch = (r: Row) => st.archived.includes(r.id);
  const base = folder === "inbox" ? all.filter((r) => r.direction === "in" && !arch(r))
    : folder === "sent" ? all.filter((r) => r.direction === "out" && !arch(r))
    : folder === "archive" ? all.filter(arch)
    : folder === "outbox" ? out.filter((r) => !st.removed.includes(r.id)) : [];
  return base.filter(hit).slice().reverse();
}
export const unreadCount = (all: Row[], st: MailState) => all.filter((r) => r.unread && !st.archived.includes(r.id)).length;

/** Who a reply to this message goes to: the sending character, or the GM for the GM, an NPC or an organization. */
export const replyTarget = (r: Row): string => (r.kind === "player" && r.direction === "in" && r.fromId ? r.fromId : "gm");
export const replyDraft = (r: Row): Draft => newDraft({ to: replyTarget(r), replyTo: r.id, subject: /^re:\s/i.test(r.subject) ? r.subject : `Re: ${r.subject}`.trim() });
export const forwardDraft = (r: Row): Draft => newDraft({ subject: /^fwd:\s/i.test(r.subject) ? r.subject : `Fwd: ${r.subject}`.trim(), body: `\n\n--- Forwarded from ${r.from} ---\n${r.body}`.slice(0, 4000) });
