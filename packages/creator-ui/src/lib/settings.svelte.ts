/** The creator's own settings, kept on this device. Every setting here changes something real. */
import { readJson, writeJson } from "@blackbox/shared-ui";

export const SETTINGS_KEY = "blackbox-character-creator:settings";

export type DefaultSetting = "" | "BP" | "SL" | "DZ";
export interface SettingsValues {
  /** The era a new character starts in ("" keeps the normal start, Blackbox Protocol). */
  defaultSetting: DefaultSetting;
  /** How weights are shown on the steps and the sheets. */
  units: "us" | "metric";
  /** How a saved character file is named. */
  fileNames: "name" | "name-occupation" | "name-date";
  /** How the sheet viewer opens. */
  sheetZoom: "fit" | "100";
  /** How the dashboard lists characters. */
  dashboardView: "grid" | "list";
  /** The paper the sheets print on. */
  paper: "letter" | "a4";
}
export const SETTINGS_DEFAULTS: SettingsValues = { defaultSetting: "", units: "us", fileNames: "name", sheetZoom: "fit", dashboardView: "grid", paper: "letter" };

const pick = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(v as T) ? (v as T) : fallback);

class Settings implements SettingsValues {
  defaultSetting = $state<DefaultSetting>("");
  units = $state<SettingsValues["units"]>("us");
  fileNames = $state<SettingsValues["fileNames"]>("name");
  sheetZoom = $state<SettingsValues["sheetZoom"]>("fit");
  dashboardView = $state<SettingsValues["dashboardView"]>("grid");
  paper = $state<SettingsValues["paper"]>("letter");

  constructor() {
    const raw = readJson<Partial<SettingsValues>>(SETTINGS_KEY) ?? {};
    this.defaultSetting = pick(raw.defaultSetting, ["", "BP", "SL", "DZ"], "");
    this.units = pick(raw.units, ["us", "metric"], "us");
    this.fileNames = pick(raw.fileNames, ["name", "name-occupation", "name-date"], "name");
    this.sheetZoom = pick(raw.sheetZoom, ["fit", "100"], "fit");
    this.dashboardView = pick(raw.dashboardView, ["grid", "list"], "grid");
    this.paper = pick(raw.paper, ["letter", "a4"], "letter");
  }
  set<K extends keyof SettingsValues>(key: K, value: SettingsValues[K]) {
    (this as SettingsValues)[key] = value;
    writeJson(SETTINGS_KEY, this.values());
  }
  values(): SettingsValues {
    return { defaultSetting: this.defaultSetting, units: this.units, fileNames: this.fileNames, sheetZoom: this.sheetZoom, dashboardView: this.dashboardView, paper: this.paper };
  }
  reset() {
    for (const k of Object.keys(SETTINGS_DEFAULTS) as (keyof SettingsValues)[]) (this as SettingsValues)[k] = SETTINGS_DEFAULTS[k] as never;
    writeJson(SETTINGS_KEY, this.values());
  }
}
export const settings = new Settings();
