import { createCharacterStore } from "@blackbox/sheet-ui";
import { readJson, writeJson } from "@blackbox/shared-ui";
import { STEPS, stepIndex, stepIssues, type StepId } from "./wizard";

export const CHARACTERS_KEY = "blackbox-character-creator:characters";
const STEP_KEY = "blackbox-character-creator:step";

/** Characters saved on this device. Every edit autosaves and stamps a new version. */
export const characters = createCharacterStore(CHARACTERS_KEY);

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
