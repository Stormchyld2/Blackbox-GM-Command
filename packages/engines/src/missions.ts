/**
 * Missions & Jobs (docs/BLACKBOX-OS-MISSIONS-JOBS.md). Only the GM creates missions and jobs, including the Dead Zone board
 * (owner ruling 2026-12-03). Players browse what the GM publishes, apply with a short note, and the GM accepts or declines.
 * Everything here is pure. Rewards are text the GM writes ("Fee plus a letter of reference"); this module invents no
 * amounts, no eligibility rules and no outcomes. The weekly generator is a software default (F26: two optional jobs per
 * in-game week, GM can edit, withdraw or disable them); it never runs twice for a week and never reorders the GM's own jobs.
 */
import type { Ack, FinanceLedger, PendingRequest } from "./financeLedger";

export type MissionStatus = "draft" | "published" | "withdrawn" | "closed";
export type MissionItem = { id: string } & Record<string, string | number | boolean>;
export const MISSION_APPLY = "mission-apply";
export const MAX_NOTE = 500;
/** Software default from F26. Zero turns the weekly generator off. */
export const DEFAULT_JOBS_PER_WEEK = 2;
/** After a long jump in time only the most recent weeks are generated, so a skip of a year does not flood the board. */
export const MAX_CATCH_UP_WEEKS = 4;

export interface MissionSettings {
  perWeek: number;
  /** Generated jobs go straight onto the board when true, otherwise they wait as drafts for the GM. */
  autoPublish: boolean;
  /** Dead Zone entries are proposed, not approved: they are used only when the GM turns this on. */
  useProposedDeadZone: boolean;
  /** The last in-game week the generator has run for. Guards reloads, reconnects and replayed calendar days. */
  generatedThrough: number;
}
export const defaultMissionSettings = (): MissionSettings => ({ perWeek: DEFAULT_JOBS_PER_WEEK, autoPublish: true, useProposedDeadZone: false, generatedThrough: 0 });

export function normalizeMissionSettings(raw: unknown): MissionSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = defaultMissionSettings();
  const n = (v: unknown, min: number, max: number, f: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.floor(v))) : f);
  return {
    perWeek: n(r.perWeek, 0, 10, d.perWeek),
    autoPublish: typeof r.autoPublish === "boolean" ? r.autoPublish : d.autoPublish,
    useProposedDeadZone: r.useProposedDeadZone === true,
    generatedThrough: n(r.generatedThrough, 0, 99999, 0),
  };
}

/** In-game week of a day count: days 1 to 7 are week 1. */
export const weekOf = (day: number) => Math.floor((Math.max(1, Math.floor(day) || 1) - 1) / 7) + 1;

export interface Template { id: string; era: string; status: string; where: string; client: string; job: string; stakes: string; approaches: string[]; pay: string }

/** Small seeded generator so a week always yields the same jobs for the same campaign, however often it is asked. */
function seeded(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return () => { h += 0x6d2b79f5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export const fromTemplate = (t: Template, extra: Record<string, string | number | boolean>): MissionItem => ({
  id: "", title: t.job, where: t.where, client: t.client, summary: "", stakes: t.stakes, approaches: t.approaches.join(", "), pay: t.pay,
  deadlineDay: 0, audience: "public", targets: "", status: "draft", source: "generated", templateId: t.id, week: 0, assigned: "", declined: "", outcome: "", gmNotes: "", paidCents: 0, ...extra,
});

/**
 * The jobs the generator adds when the calendar reaches `day`. Returns the new jobs and the settings to store. Weeks already
 * generated are skipped; a template already on the board (any status but withdrawn or closed) is not offered twice.
 */
export function generateJobs(args: { campaignId: string; day: number; era: string; settings: MissionSettings; templates: Template[]; existing: MissionItem[] }): { jobs: MissionItem[]; settings: MissionSettings } {
  const { settings } = args;
  const week = weekOf(args.day);
  if (week <= settings.generatedThrough) return { jobs: [], settings };
  const next: MissionSettings = { ...settings, generatedThrough: week };
  if (settings.perWeek <= 0) return { jobs: [], settings: next };
  const pool = args.templates.filter((t) => t.era === args.era && (t.status === "approved" || (t.era === "dead-zone" && settings.useProposedDeadZone)));
  const jobs: MissionItem[] = [];
  const taken = new Set(args.existing.filter((m) => m.status !== "withdrawn" && m.status !== "closed").map((m) => String(m.templateId)));
  const have = new Set(args.existing.map((m) => m.id));
  for (let w = Math.max(settings.generatedThrough + 1, week - MAX_CATCH_UP_WEEKS + 1); w <= week; w++) {
    const rand = seeded(`${args.campaignId}:${args.era}:${w}`);
    const free = pool.filter((t) => !taken.has(t.id));
    for (let i = 0; i < settings.perWeek && free.length; i++) {
      const t = free.splice(Math.floor(rand() * free.length), 1)[0]!;
      const id = `gen-w${w}-${t.id}`;
      if (have.has(id)) continue;
      taken.add(t.id);
      jobs.push(fromTemplate(t, { id, week: w, status: settings.autoPublish ? "published" : "draft" }));
    }
  }
  return { jobs, settings: next };
}

const ids = (v: unknown) => String(v ?? "").split(",").map((s) => s.trim()).filter(Boolean);
export const assignedTo = (m: MissionItem) => ids(m.assigned);
const declinedFor = (m: MissionItem) => ids(m.declined);

/** Who can see a published job. Targeted jobs name characters (by name or id); the list is never sent to anyone. */
export function visibleTo(m: MissionItem, characterId: string, name: string): boolean {
  if (m.audience !== "targeted") return true;
  const t = ids(m.targets).map((x) => x.toLowerCase());
  return t.includes(characterId.toLowerCase()) || (!!name && t.includes(name.trim().toLowerCase()));
}

export type MyState = "none" | "applied" | "assigned" | "declined";
export interface PlayerMission {
  id: string; title: string; where: string; client: string; summary: string; stakes: string; approaches: string[]; pay: string;
  deadlineDay: number; status: "open" | "closed" | "withdrawn"; mine: MyState; outcome: string; paid: boolean;
}

export function appliedMissionIds(l: FinanceLedger, characterId: string): string[] {
  return l.commerce.pending.filter((p) => p.kind === MISSION_APPLY && p.characterId === characterId).map((p) => String((safeJson(p.payload) as { missionId?: string }).missionId ?? ""));
}
function safeJson(text: string): unknown { try { return JSON.parse(text); } catch { return {}; } }

/**
 * What one character may see: published jobs open to them, plus the history of jobs they applied to or were given.
 * An allow-list: GM notes, the source, target lists, other characters' applications and drafts never appear.
 */
export function playerMissions(items: MissionItem[], l: FinanceLedger, characterId: string, name: string): PlayerMission[] {
  const applied = new Set(appliedMissionIds(l, characterId));
  const out: PlayerMission[] = [];
  for (const m of items) {
    if (m.status === "draft") continue;
    const mine: MyState = assignedTo(m).includes(characterId) ? "assigned" : applied.has(m.id) ? "applied" : declinedFor(m).includes(characterId) ? "declined" : "none";
    const involved = mine !== "none";
    if (m.status !== "published" && !involved) continue;
    if (!involved && !visibleTo(m, characterId, name)) continue;
    out.push({
      id: m.id, title: String(m.title), where: String(m.where), client: String(m.client), summary: String(m.summary), stakes: String(m.stakes),
      approaches: String(m.approaches).split(",").map((a) => a.trim()).filter(Boolean), pay: String(m.pay), deadlineDay: Number(m.deadlineDay) || 0,
      status: m.status === "published" ? "open" : m.status === "withdrawn" ? "withdrawn" : "closed",
      mine, outcome: m.status === "closed" && involved ? String(m.outcome) : "", paid: Number(m.paidCents) > 0 && assignedTo(m).includes(characterId),
    });
  }
  return out;
}

/** The player's application, parked for the GM. A repeat for the same job returns the one already waiting. */
export function parseApplication(e: { payload?: Record<string, unknown> }): { missionId: string; note: string } | null {
  const p = e.payload ?? {};
  const missionId = typeof p.missionId === "string" ? p.missionId : "";
  if (!missionId) return null;
  const note = typeof p.note === "string" ? p.note.trim().slice(0, MAX_NOTE) : "";
  return { missionId, note };
}

export interface WaitingApplication { id: string; characterId: string; missionId: string; note: string; cycle: number }
export function waitingApplications(l: FinanceLedger): WaitingApplication[] {
  return l.commerce.pending.filter((p) => p.kind === MISSION_APPLY).map((p: PendingRequest) => {
    const j = safeJson(p.payload) as { missionId?: string; note?: string };
    return { id: p.id, characterId: p.characterId, missionId: String(j.missionId ?? ""), note: String(j.note ?? ""), cycle: p.cycle };
  });
}

export function applyAck(l: FinanceLedger, p: { id: string; characterId: string }, status: Ack["status"], message: string): FinanceLedger {
  return { ...l, commerce: { ...l.commerce, acks: { ...l.commerce.acks, [p.id]: { id: p.id, characterId: p.characterId, status, message, cycle: l.cycle } } } };
}
