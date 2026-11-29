/**
 * The campaign: one short record (name, era, dates, premise, PCs, sessions).
 * Saved on this device only; export and import use a plain JSON file.
 */
import { isEra, type EraId } from "./era";
import { readJson, writeJson } from "./storage";

export const CAMPAIGN_KEY = "blackbox-gm-command:campaign";

export interface Pc {
  id: string;
  name: string;
  player: string;
  notes: string;
}
export interface SessionEntry {
  id: string;
  title: string;
  date: string;
  summary: string;
}
export interface Campaign {
  name: string;
  era: EraId;
  eraLabel: string;
  startDate: string;
  location: string;
  premise: string;
  optionalRules: string;
  pcs: Pc[];
  sessions: SessionEntry[];
}

const uid = () => Math.random().toString(36).slice(2, 10);
const str = (v: unknown) => (typeof v === "string" ? v : "");

export function emptyCampaign(): Campaign {
  return { name: "", era: "core", eraLabel: "", startDate: "", location: "", premise: "", optionalRules: "", pcs: [], sessions: [] };
}

/** Accept anything saved or imported, keeping only known fields. */
export function normalizeCampaign(raw: unknown): Campaign {
  const base = emptyCampaign();
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Record<string, unknown>;
  const list = <T>(v: unknown, f: (o: Record<string, unknown>) => T): T[] =>
    Array.isArray(v) ? v.filter((o) => o && typeof o === "object").map((o) => f(o as Record<string, unknown>)) : [];
  return {
    name: str(r.name),
    era: isEra(r.era) ? r.era : base.era,
    eraLabel: str(r.eraLabel),
    startDate: str(r.startDate),
    location: str(r.location),
    premise: str(r.premise),
    optionalRules: str(r.optionalRules),
    pcs: list(r.pcs, (o) => ({ id: str(o.id) || uid(), name: str(o.name), player: str(o.player), notes: str(o.notes) })),
    sessions: list(r.sessions, (o) => ({ id: str(o.id) || uid(), title: str(o.title), date: str(o.date), summary: str(o.summary) })),
  };
}

class CampaignStore {
  value = $state<Campaign>(normalizeCampaign(readJson(CAMPAIGN_KEY)));
  savedAt = $state<number | null>(null);

  update(patch: Partial<Campaign>) {
    this.value = { ...this.value, ...patch };
    this.save();
  }
  addPc() {
    this.update({ pcs: [...this.value.pcs, { id: uid(), name: "", player: "", notes: "" }] });
  }
  editPc(id: string, patch: Partial<Pc>) {
    this.update({ pcs: this.value.pcs.map((p) => (p.id === id ? { ...p, ...patch } : p)) });
  }
  removePc(id: string) {
    this.update({ pcs: this.value.pcs.filter((p) => p.id !== id) });
  }
  addSession() {
    const date = new Date().toISOString().slice(0, 10);
    this.update({ sessions: [...this.value.sessions, { id: uid(), title: `Session ${this.value.sessions.length + 1}`, date, summary: "" }] });
  }
  editSession(id: string, patch: Partial<SessionEntry>) {
    this.update({ sessions: this.value.sessions.map((s) => (s.id === id ? { ...s, ...patch } : s)) });
  }
  removeSession(id: string) {
    this.update({ sessions: this.value.sessions.filter((s) => s.id !== id) });
  }
  replace(raw: unknown) {
    this.value = normalizeCampaign(raw);
    this.save();
  }
  clear() {
    this.replace(null);
  }
  toJson() {
    return JSON.stringify({ app: "blackbox-gm-command", version: 1, campaign: this.value }, null, 2);
  }
  /** Parse an exported file. Throws a readable error when it is not one. */
  static parse(text: string): Campaign {
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error("That file is not a campaign file.");
    }
    const d = data as { app?: unknown; campaign?: unknown };
    if (!d || d.app !== "blackbox-gm-command" || !d.campaign) throw new Error("That file is not a Blackbox GM Command campaign.");
    return normalizeCampaign(d.campaign);
  }
  private save() {
    writeJson(CAMPAIGN_KEY, this.value);
    this.savedAt = Date.now();
  }
}
export const campaign = new CampaignStore();
export const parseCampaign = CampaignStore.parse;
