/**
 * Sending a character made on this device to the GM (docs roadmap: standalone creation and handoff). The request is queued on
 * the device with a stable id (sheet id + version), sent when GM Command is reachable, and answered by GM Command's
 * acknowledgment: waiting, accepted or declined with a reason. A resend after a crash or a replay never makes a duplicate.
 */
import type { Store, CachedView } from "./profiles";

export const MAX_SUBMISSION_BYTES = 256 * 1024;
const key = (token: string) => "bb-os-submit:" + token;

export type SubmissionStatus = "queued" | "sent" | "pending" | "accepted" | "rejected" | "stale" | "duplicate";
export interface Submission {
  id: string;
  sheetId: string;
  name: string;
  version: number;
  status: SubmissionStatus;
  message: string;
  /** What this request is. Entries saved before applications existed have none and are characters. */
  kind?: "character-submit" | "mission-apply" | "message-send";
  /** The envelope to (re)send until GM Command has received it. */
  env: { id: string; campaignId: string; characterId: string; kind: "character-submit" | "mission-apply" | "message-send"; payload: Record<string, unknown> };
}
export interface Ack { id: string; status: string; message: string }
type Post = (url: string, init: { method: "POST"; headers: Record<string, string>; body: string }) => Promise<{ status: number }>;

export function loadSubmissions(store: Store, token: string): Submission[] {
  try {
    const raw = JSON.parse(store.getItem(key(token)) ?? "[]");
    return Array.isArray(raw) ? (raw as Submission[]) : [];
  } catch {
    return [];
  }
}
const save = (store: Store, token: string, list: Submission[]): string => {
  try { store.setItem(key(token), JSON.stringify(list.slice(-40))); return ""; } catch { return "This device could not save the request. Free some space and try again."; }
};

/** Queue a character. The link must have synced once, because that is where the campaign and character slot come from. */
export function queueSubmission(store: Store, token: string, view: CachedView | null, character: { id: string; name: string; version: number }): string {
  const v = view as (CachedView & { campaignId?: string; characterId?: string }) | null;
  if (!v?.campaignId || !v.characterId) return "Connect to GM Command once first, so your GM knows which character slot this is for.";
  const body = JSON.parse(JSON.stringify(character));
  const text = JSON.stringify({ sheetId: character.id, version: character.version, sheet: body });
  if (text.length > MAX_SUBMISSION_BYTES) return "This character is too large to send. Remove or shrink the portrait and try again.";
  const id = `cs-${character.id}-v${character.version}`;
  const list = loadSubmissions(store, token);
  if (list.some((s) => s.id === id && s.status !== "rejected")) return "This version was already sent. Change the character to send a new version.";
  const entry: Submission = { id, sheetId: character.id, name: character.name || "Unnamed", version: character.version, status: "queued", message: "Waiting to reach GM Command.",
    env: { id, campaignId: v.campaignId, characterId: v.characterId, kind: "character-submit", payload: { sheetId: character.id, version: character.version, sheet: body } } };
  return save(store, token, [...list.filter((s) => s.id !== id), entry]);
}

/** Queue an application for a job on the GM's board. One waiting application per job; a declined one can be sent again. */
export function queueApplication(store: Store, token: string, view: CachedView | null, job: { id: string; title: string }, note: string, now = Date.now()): string {
  const v = view as (CachedView & { campaignId?: string; characterId?: string }) | null;
  if (!v?.campaignId || !v.characterId) return "Connect to GM Command once first, so your GM knows which character this is.";
  const list = loadSubmissions(store, token);
  if (list.some((s) => s.kind === "mission-apply" && s.env.payload.missionId === job.id && s.status !== "rejected")) return "You already applied for this job.";
  const id = `ap-${job.id}-${now.toString(36)}`;
  const entry: Submission = { id, kind: "mission-apply", sheetId: "", name: job.title, version: 0, status: "queued", message: "Waiting to reach GM Command.",
    env: { id, campaignId: v.campaignId, characterId: v.characterId, kind: "mission-apply", payload: { missionId: job.id, note: note.trim().slice(0, 500) } } };
  return save(store, token, [...list, entry]);
}

/** Queue a message for the GM or another character. The id is stable, so a resend never makes a second copy. */
export function queueMessage(store: Store, token: string, view: CachedView | null, m: { to: string; fromName: string; subject: string; body: string; replyTo?: string; attachments?: { name: string; mime: string; size: number; data: string }[] }, now = Date.now()): string {
  const v = view as (CachedView & { campaignId?: string; characterId?: string }) | null;
  if (!v?.campaignId || !v.characterId) return "Connect to GM Command once first, so your messages know where to go.";
  if (!m.to) return "Choose who the message is for.";
  if (!m.subject.trim() && !m.body.trim()) return "Write a subject or a message first.";
  if (m.subject.length > 120) return "The subject is longer than 120 characters.";
  if (m.body.length > 4000) return "The message is longer than 4000 characters.";
  const list = loadSubmissions(store, token);
  const id = `ms-${now.toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const entry: Submission = { id, kind: "message-send", sheetId: "", name: m.subject.trim() || "(no subject)", version: 0, status: "queued", message: "Waiting to reach GM Command.",
    env: { id, campaignId: v.campaignId, characterId: v.characterId, kind: "message-send", payload: { to: m.to, fromName: m.fromName, subject: m.subject.trim(), body: m.body.trim(), replyTo: m.replyTo ?? "", attachments: (m.attachments ?? []).slice(0, 3) } } };
  return save(store, token, [...list, entry]);
}
/** Forget one queued request (for example a rejected message moved back to drafts). */
export function dropSubmission(store: Store, token: string, id: string): void {
  save(store, token, loadSubmissions(store, token).filter((s) => s.id !== id));
}

/** Send what has not been received yet, then take GM Command's answers from the confirmed view. Offline just leaves it queued. */
export async function syncSubmissions(store: Store, token: string, base: string, acks: Ack[], post: Post): Promise<Submission[]> {
  let list = loadSubmissions(store, token);
  for (const s of list) {
    if (s.status !== "queued") continue;
    try {
      const res = await post(base.replace(/\/+$/, "") + "/api/request", { method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify(s.env) });
      if (res.status === 202) { s.status = "sent"; s.message = "Sent. Waiting for GM Command."; if (Array.isArray(s.env.payload.attachments)) s.env.payload.attachments = (s.env.payload.attachments as { name: string; mime: string; size: number }[]).map((a) => ({ name: a.name, mime: a.mime, size: a.size })); }
    } catch { /* still queued; tried again at the next sync */ }
  }
  const byId = new Map(acks.map((a) => [a.id, a]));
  list = list.map((s) => {
    const a = byId.get(s.id);
    if (!a || s.status === "queued") return s;
    const status = (["pending", "accepted", "rejected", "stale", "duplicate"].includes(a.status) ? a.status : s.status) as SubmissionStatus;
    return { ...s, status, message: a.message };
  });
  save(store, token, list);
  return list;
}
