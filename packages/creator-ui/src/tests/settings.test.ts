import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import SettingsScreen from "../components/SettingsScreen.svelte";
import { characters, newCharacter } from "../lib/creator.svelte";
import { characterFileName } from "../lib/files";
import { fmtMass } from "../lib/units";
import { settings, SETTINGS_DEFAULTS, SETTINGS_KEY } from "../lib/settings.svelte";

beforeEach(() => {
  characters.list = [];
  characters.selectedId = "";
  settings.reset();
});

describe("settings", () => {
  it("starts new characters in the chosen era", async () => {
    render(SettingsScreen);
    await fireEvent.change(screen.getByTestId("settings-era"), { target: { value: "SL" } });
    newCharacter();
    expect(characters.list[0].setting).toBe("SL");
    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY)!).defaultSetting).toBe("SL");
  });

  it("shows weights in metric when asked", () => {
    expect(fmtMass(16)).toBe("1 lb");
    settings.set("units", "metric");
    expect(fmtMass(16)).toBe("454 g");
    expect(fmtMass(160)).toBe("4.54 kg");
  });

  it("names saved files by the chosen pattern", () => {
    const c = characters.list[characters.list.length - 1] ?? (characters.add({ name: "Ethan Bellerose", occupation: "Medic" }), characters.list[0]);
    expect(characterFileName(c)).toBe("Ethan Bellerose.blackbox-character.json");
    settings.set("fileNames", "name-occupation");
    expect(characterFileName(c)).toBe("Ethan Bellerose - Medic.blackbox-character.json");
    settings.set("fileNames", "name-date");
    expect(characterFileName(c)).toMatch(/^Ethan Bellerose \(\d{4}-\d{2}-\d{2}\)\.blackbox-character\.json$/);
  });

  it("restores a backup without overwriting newer copies, and deletes all only after a confirm", async () => {
    characters.add({ name: "Amy" });
    const backupText = JSON.stringify({ format: "blackbox-character-backup", fileVersion: 1, characters: characters.list });
    const { component } = render(SettingsScreen);
    await fireEvent.click(screen.getByTestId("settings-delete"));
    expect(characters.list.length).toBe(1);
    await fireEvent.click(screen.getByTestId("settings-delete-confirm"));
    await tick();
    expect(characters.list.length).toBe(0);
    (component as unknown as { restoreText: (t: string) => void }).restoreText(backupText);
    await tick();
    expect(characters.list.map((c) => c.name)).toEqual(["Amy"]);
    expect(screen.getByTestId("settings-message").textContent).toContain("1 added");
    (component as unknown as { restoreText: (t: string) => void }).restoreText("nope");
    await tick();
    expect(screen.getByTestId("settings-message").textContent).toContain("not a Blackbox backup");
  });

  it("resets to the defaults", async () => {
    settings.set("paper", "a4");
    settings.set("dashboardView", "list");
    render(SettingsScreen);
    await fireEvent.click(screen.getByTestId("settings-reset"));
    expect(settings.values()).toEqual(SETTINGS_DEFAULTS);
  });
});
