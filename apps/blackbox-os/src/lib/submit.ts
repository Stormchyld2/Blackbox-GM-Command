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
  /** The envelope to (re)send until GM Command has received it. */
  env: { id: string; campaignId: string; characterId: string; kind: "character-submit"; payload: { sheetId: string; version: number; sheet: unknown } };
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
  try { store.setItem(key(token), JSON.stringify(list.slice(-10))); return ""; } catch { return "This device could not save the request. Free some space and try again."; }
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

/** Send what has not been received yet, then take GM Command's answers from the confirmed view. Offline just leaves it queued. */
export async function syncSubmissions(store: Store, token: string, base: string, acks: Ack[], post: Post): Promise<Submission[]> {
  let list = loadSubmissions(store, token);
  for (const s of list) {
    if (s.status !== "queued") continue;
    try {
      const res = await post(base.replace(/\/+$/, "") + "/api/request", { method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify(s.env) });
      if (res.status === 202) { s.status = "sent"; s.message = "Sent. Waiting for GM Command."; }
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
