import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { CREATION, OCCUPATIONS } from "@blackbox/engines";
import App from "../App.svelte";
import { characters, wizard } from "../lib/creator.svelte";

const setNum = async (id: string, v: number) => {
  await fireEvent.input(screen.getByTestId(id), { target: { value: String(v) } });
  await tick();
};

beforeEach(() => {
  characters.list = [];
  characters.selectedId = "";
  wizard.go("setting");
});

describe("Blackbox Character Creator shell", () => {
  it("starts empty and creates a character", async () => {
    render(App);
    expect(screen.getByTestId("start")).toBeTruthy();
    await fireEvent.click(screen.getByTestId("start"));
    expect(characters.list).toHaveLength(1);
    expect(screen.getByTestId("step-panel").textContent).toContain("Setting");
  });

  it("walks setting, occupation and attributes, with Next locked until each step is valid", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("start"));
    // Setting: pick Signal Lost; the summary follows.
    await fireEvent.click(screen.getByTestId("setting-SL"));
    expect(screen.getByTestId("sum-setting").textContent).toContain("Signal Lost");
    await fireEvent.click(screen.getByTestId("next"));

    // Occupation: Next is locked until one is chosen.
    expect((screen.getByTestId("next") as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByTestId("step-issues").textContent).toContain("Choose an occupation");
    const sl = OCCUPATIONS.find((o) => o.setting === "SL" && o.primary.length)!;
    await fireEvent.input(screen.getByTestId("occ-find"), { target: { value: sl.name } });
    await tick();
    await fireEvent.click(screen.getByTestId(`occ-${sl.id}`));
    expect(screen.getByTestId("sum-occupation").textContent).toBe(sl.name);
    expect((screen.getByTestId("next") as HTMLButtonElement).disabled).toBe(false);
    await fireEvent.click(screen.getByTestId("next"));

    // Attributes: locked until the total is exact.
    expect((screen.getByTestId("next") as HTMLButtonElement).disabled).toBe(true);
    let left = CREATION.total - CREATION.start * 7;
    for (const a of ["STR", "CON", "DEX", "INT", "PER", "WIL", "PRE"]) {
      const add = Math.min(left, CREATION.max - CREATION.start);
      await setNum(`attr-${a}`, CREATION.start + add);
      left -= add;
    }
    expect(left).toBe(0);
    expect((screen.getByTestId("next") as HTMLButtonElement).disabled).toBe(false);
    expect(screen.getByTestId("sum-STR").textContent).toBe(String(CREATION.start + Math.min(CREATION.total - CREATION.start * 7, CREATION.max - CREATION.start)));
    expect(screen.getByTestId("derived-health").textContent).toBeTruthy();
    await fireEvent.click(screen.getByTestId("next"));
    expect(screen.getByTestId("step-soon")).toBeTruthy();
  });

  it("changing the setting drops an occupation from another setting", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("start"));
    const bp = OCCUPATIONS.find((o) => o.setting === "BP" && o.primary.length)!;
    characters.edit(characters.list[0].id, { setting: "BP", occupationId: bp.id, occupation: bp.name });
    await tick();
    await fireEvent.click(screen.getByTestId("setting-DZ"));
    expect(characters.list[0].occupationId).toBe("");
    expect(characters.list[0].setting).toBe("DZ");
  });

  it("any step can be opened from the step list, and every edit autosaves with a new version", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("start"));
    const v0 = characters.list[0].version;
    await fireEvent.click(screen.getByTestId("step-attributes"));
    await setNum("attr-DEX", 55);
    expect(characters.list[0].version).toBeGreaterThan(v0);
    expect(JSON.parse(localStorage.getItem("blackbox-character-creator:characters") ?? "[]")[0].attributes.DEX).toBe(55);
    expect(screen.getByTestId("sum-version").textContent).toContain(`version ${characters.list[0].version}`);
  });
});
