import { createCharacterStore, parseCampaignShareFile, seedFromCampaign, type CampaignFile, type CharacterStore } from "@blackbox/sheet-ui";
import { readJson, writeJson } from "@blackbox/shared-ui";
import { STEPS, stepIndex, stepIssues, type StepId } from "./wizard";
import { nav } from "./nav.svelte";
import { settings } from "./settings.svelte";

export const CHARACTERS_KEY = "blackbox-character-creator:characters";
const STEP_KEY = "blackbox-character-creator:step";

let current: CharacterStore | null = null;
/**
 * Use a host's character store instead of the creator's own, so the GM Command
 * tab and Characters tab show the same characters. Call before the creator renders.
 */
export function useCharacterStore(store: CharacterStore) {
  current = store;
}
/** Characters saved on this device. Every edit autosaves and stamps a new version. */
export const characters: CharacterStore = new Proxy({} as CharacterStore, {
  get(_, key) {
    current ??= createCharacterStore(CHARACTERS_KEY);
    const value = Reflect.get(current, key, current);
    return typeof value === "function" ? value.bind(current) : value;
  },
  set(_, key, value) {
    current ??= createCharacterStore(CHARACTERS_KEY);
    return Reflect.set(current, key, value, current);
  },
});

const saved = readJson<string>(STEP_KEY);

class Wizard {
  step = $state<StepId>(STEPS.some((s) => s.id === saved) ? (saved as StepId) : "setting");

  go(id: StepId) {
    // Moving to a step always means building, so leave the dashboard, library and other screens.
    nav.screen = "builder";
    nav.fresh = false;
    nav.savedNote = "";
    this.step = id;
    writeJson(STEP_KEY, id);
  }
  /** Next is locked until the current step has no issues. */
  canNext(): boolean {
    const c = characters.selected;
    return !!c && stepIssues(c, this.step).length === 0 && stepIndex(this.step) < STEPS.length - 1;
  }
  next() {
    if (this.canNext()) this.go(STEPS[stepIndex(this.step) + 1].id);
  }
  back() {
    const i = stepIndex(this.step);
    if (i > 0) this.go(STEPS[i - 1].id);
  }
}
export const wizard = new Wizard();

/** Play-time state that is about the person using the app, not the character: GM mode and the open fix. */
const GM_KEY = "blackbox-character-creator:gm";
const FIELD_LABELS: Record<string, string> = {
  name: "name", player: "player", occupation: "occupation", occupationId: "occupation", setting: "setting", attributes: "attributes", skills: "skills",
  competencies: "competencies", excluded: "omitted grants", tier: "resource tier", omitted: "left-out items", extraItems: "extra items", approved: "approvals",
  armorWorn: "worn armor", gmBuild: "GM build", armor: "armor value", cash: "cash", contact: "contact", access: "access", effects: "personal effects", concept: "concept",
  background: "background", notes: "notes", health: "current Health", stamina: "current Stamina", stress: "stress", injury: "injury", conditions: "conditions", startingAge: "starting age", portrait: "portrait", startingFunds: "starting funds", dossier: "dossier details", sheetTables: "sheet tables", origin: "origin", ageTrade: "age trade",
};
const SKIP = new Set(["tierSource", "campaignId", "campaignName", "version", "updatedAt", "history", "id", "ledger", "assessments", "advanced", "playStarted", "partyId"]);

class Session {
  gm = $state(readJson<boolean>(GM_KEY) === true);
  view = $state<"build" | "play">("build");
  /** An open GM fix: a snapshot to compare against (and restore on cancel). */
  fix = $state.raw<{ id: string; snapshot: Record<string, unknown> } | null>(null);

  setGm(on: boolean) {
    this.gm = on;
    writeJson(GM_KEY, on);
    if (!on) this.cancelFix();
  }
  /** Creation choices can change before play, or by the GM during an open fix. */
  get editable(): boolean {
    const c = characters.selected;
    return !!c && (!c.playStarted || (this.gm && this.fix?.id === c.id));
  }
  beginFix() {
    const c = characters.selected;
    if (c && this.gm && c.playStarted) this.fix = { id: c.id, snapshot: structuredClone($state.snapshot(c)) as Record<string, unknown> };
  }
  /** What differs from the snapshot, in words. */
  changes(): string[] {
    const c = characters.selected;
    if (!c || !this.fix || this.fix.id !== c.id) return [];
    const now = $state.snapshot(c) as unknown as Record<string, unknown>;
    const out = new Set<string>();
    for (const k of Object.keys(now)) {
      if (SKIP.has(k)) continue;
      if (JSON.stringify(now[k]) !== JSON.stringify(this.fix.snapshot[k])) out.add(FIELD_LABELS[k] ?? k);
    }
    return [...out];
  }
  /** Save the fix: a note is required, and the history records what changed. */
  saveFix(note: string): string[] {
    const c = characters.selected;
    if (!c || !this.fix) return ["No fix is open."];
    const changes = this.changes();
    if (!changes.length) return ["Nothing has changed yet."];
    const errors = characters.gmFix(c.id, note, {}, changes);
    if (!errors.length) this.fix = null;
    return errors;
  }
  cancelFix() {
    const c = characters.selected;
    if (c && this.fix && this.fix.id === c.id) {
      const { version, updatedAt, history, ...rest } = this.fix.snapshot as Record<string, unknown> & { version: number; updatedAt: string; history: unknown };
      void version; void updatedAt; void history;
      characters.edit(c.id, rest as never);
    }
    this.fix = null;
  }
}
export const session = new Session();

/**
 * The GM's campaign file (era, resource tier, optional rules). A player imports
 * it once; GM Command's tab supplies the GM's own campaign instead, so there
 * `managed` is true and nothing is stored or removable here. A character is only
 * seeded from it when created, or when the person applies it, never silently.
 */
const CAMPAIGN_KEY = "blackbox-character-creator:campaign-file";
class CampaignContext {
  file = $state.raw<CampaignFile | null>(null);
  managed = $state(false);

  constructor() {
    const saved = readJson<unknown>(CAMPAIGN_KEY);
    const parsed = saved ? parseCampaignShareFile(JSON.stringify(saved)) : null;
    if (parsed?.ok) this.file = parsed.file;
  }
  /** Import the text of a campaign file. Returns an error message, or null on success. */
  importText(text: string): string | null {
    const parsed = parseCampaignShareFile(text);
    if (!parsed.ok) return parsed.error;
    const cur = this.file;
    if (cur && cur.id === parsed.file.id && cur.issuedAt && parsed.file.issuedAt && parsed.file.issuedAt < cur.issuedAt) {
      return "That campaign file is older than the one already imported. Ask the GM for the latest one.";
    }
    this.file = parsed.file;
    writeJson(CAMPAIGN_KEY, { format: "blackbox-campaign-file", version: 1, ...parsed.file });
    return null;
  }
  clear() {
    this.file = null;
    try { localStorage.removeItem(CAMPAIGN_KEY); } catch { /* storage may be blocked */ }
  }
  /** The host app (GM Command) supplies the campaign directly. */
  host(file: CampaignFile | null) {
    this.managed = true;
    this.file = file;
  }
  /** What a new character takes from the file, if there is one. */
  seed() {
    return this.file ? seedFromCampaign(this.file) : {};
  }
}
export const campaignContext = new CampaignContext();

/** Create a character and open the wizard at the first step, taking era and tier from the campaign file if there is one. */
export function newCharacter() {
  characters.add({ ...(settings.defaultSetting ? { setting: settings.defaultSetting } : {}), ...campaignContext.seed() });
  wizard.go("setting");
}
