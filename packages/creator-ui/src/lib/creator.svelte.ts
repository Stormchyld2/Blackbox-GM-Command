import { createCharacterStore, type CharacterStore } from "@blackbox/sheet-ui";
import { readJson, writeJson } from "@blackbox/shared-ui";
import { STEPS, stepIndex, stepIssues, type StepId } from "./wizard";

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
  armorWorn: "worn armor", armor: "armor value", cash: "cash", contact: "contact", access: "access", effects: "personal effects", concept: "concept",
  background: "background", notes: "notes", health: "current Health", stamina: "current Stamina", stress: "stress", injury: "injury",
};
const SKIP = new Set(["version", "updatedAt", "history", "id", "ledger", "assessments", "advanced", "playStarted", "partyId"]);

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
