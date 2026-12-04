/**
 * Missions and jobs, GM side (docs/BLACKBOX-OS-MISSIONS-JOBS.md). The jobs are the campaign's "missions" collection; the
 * applications players send wait in the finance ledger's pending list like submitted characters do, and change nothing until
 * the GM accepts. Only the GM creates jobs. This module owns the weekly generator hook, applications and payment.
 */
import {
  addNotices, adjustBalance, assignedTo, jobPaymentNotice, generateJobs, resolveApplication, visibleTo, waitingApplications, weekOf,
  type FinanceLedger, type MissionItem, type Template,
} from "@blackbox/engines";
import { reference } from "@blackbox/rules";
import { campaign } from "./campaign.svelte";
import { era, runFinance, toCents } from "./finance.svelte";

const templates = (): Template[] => reference.missionBoards as Template[];
export const missionItems = (): MissionItem[] => $state.snapshot(campaign.value.missions) as unknown as MissionItem[];

/** Adds this week's jobs when the calendar has reached a week that has not run yet. Safe to call as often as you like. */
export function weeklyJobs(): number {
  const c = campaign.value;
  const settings = $state.snapshot(c.missionSettings);
  if (weekOf(c.calendar.day) <= settings.generatedThrough) return 0;
  const r = generateJobs({ campaignId: c.id, day: c.calendar.day, era: era(), settings, templates: templates(), existing: missionItems() });
  // Save the new jobs and the week together, so a failed save repeats the whole step instead of half of it.
  campaign.update({ missions: [...c.missions, ...(r.jobs as never[])], missionSettings: r.settings });
  return r.jobs.length;
}

export interface WaitingJob { id: string; characterId: string; pcName: string; missionId: string; jobTitle: string; note: string }
export function waitingJobs(): WaitingJob[] {
  const l = $state.snapshot(campaign.value.finance) as FinanceLedger;
  return waitingApplications(l).map((a) => ({
    id: a.id, characterId: a.characterId, missionId: a.missionId, note: a.note,
    pcName: String(campaign.value.pcs.find((p) => p.id === a.characterId)?.name || "Unnamed character"),
    jobTitle: String(campaign.value.missions.find((m) => m.id === a.missionId)?.title || "A job that is no longer listed"),
  }));
}

/** Whether a job is on the board for a character, as the sharing server must check before parking an application. */
export function jobOpen(characterId: string, missionId: string): boolean {
  const m = campaign.value.missions.find((x) => x.id === missionId) as MissionItem | undefined;
  if (!m || m.status !== "published") return false;
  const name = String(campaign.value.pcs.find((p) => p.id === characterId)?.name ?? "");
  return visibleTo(m, characterId, name) && !assignedTo(m).includes(characterId);
}

const addTo = (list: string, id: string) => [...new Set([...list.split(",").map((s) => s.trim()).filter(Boolean), id])].join(",");
const without = (list: string, id: string) => list.split(",").map((s) => s.trim()).filter((s) => s && s !== id).join(",");

/** Returns "" on success or what went wrong. The job is updated first; the answer is committed after, and can be retried. */
export function acceptApplication(id: string): string {
  const w = waitingJobs().find((x) => x.id === id);
  if (!w) return "That application is no longer waiting.";
  const m = campaign.value.missions.find((x) => x.id === w.missionId);
  if (!m) return "That job is no longer listed. Decline the application instead.";
  campaign.edit("missions", m.id, { assigned: addTo(String(m.assigned), w.characterId), declined: without(String(m.declined), w.characterId) });
  return answer(id, true, "");
}
export function declineApplication(id: string, reason: string): string {
  const w = waitingJobs().find((x) => x.id === id);
  const m = w && campaign.value.missions.find((x) => x.id === w.missionId);
  if (w && m) campaign.edit("missions", m.id, { declined: addTo(String(m.declined), w.characterId) });
  return answer(id, false, reason);
}
function answer(id: string, accept: boolean, reason: string): string {
  const r = runFinance((led) => {
    const d = resolveApplication(led, id, { accept, reason });
    return "error" in d ? { ok: false as const, error: d.error } : { ok: true as const, ledger: d.ledger, notes: [] };
  });
  return r.ok ? "" : r.error;
}

/**
 * Pays the money the GM entered on a job to every assigned character, once. The amount is whatever the GM typed: nothing is
 * calculated and no rate is assumed. Returns "" on success or what went wrong.
 */
export function payJob(missionId: string): string {
  const m = campaign.value.missions.find((x) => x.id === missionId);
  if (!m) return "That job was not found.";
  if (Number(m.paidCents) > 0) return "This job has already been paid.";
  const cents = toCents(String(m.payAmount));
  if (!cents) return "Enter the amount to pay each assigned character first.";
  const who = assignedTo(m as unknown as MissionItem);
  if (!who.length) return "Nobody is assigned to this job.";
  const account = m.payAccount === "cash" ? "cash" : "bank";
  const r = runFinance((led) => {
    let cur = led;
    for (const cid of who) {
      const out = adjustBalance(cur, { requestId: `mission-pay-${m.id}-${cid}`, characterId: cid, account, delta: cents, note: `Paid for the job: ${String(m.title) || "job"}`, actor: "gm" });
      if (!out.ok) return out;
      cur = out.ledger;
    }
    return { ok: true as const, ledger: cur, notes: [] };
  });
  if (!r.ok) return r.error;
  campaign.edit("missions", m.id, { paidCents: cents });
  // Tell each paid character in the mailbox, with the amount and account the GM entered.
  campaign.update({ mail: addNotices($state.snapshot(campaign.value.mail) as never, who.map((cid) => jobPaymentNotice(m.id, cid, String(m.client), String(m.title), cents, account, campaign.value.calendar.day))) });
  return "";
}
