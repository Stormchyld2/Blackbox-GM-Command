import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { diceTray } from "@blackbox/dice-tray";
import { blankCharacter } from "@blackbox/sheet-ui";
import App from "../Creator.svelte";
import { characters, session, wizard } from "../lib/creator.svelte";
import { characterFileName } from "../lib/files";
import { nav } from "../lib/nav.svelte";
import { rollContext } from "../lib/rollContext.svelte";

beforeEach(() => {
  characters.list = [];
  characters.selectedId = "";
  session.gm = false;
  session.fix = null;
  session.view = "build";
  wizard.go("setting");
  nav.screen = "dashboard";
  nav.fresh = false;
  rollContext.reset();
  diceTray.close();
});

async function openEditor() {
  const id = characters.add({ name: "Zed", occupation: "Pilot" });
  render(App);
  await fireEvent.click(screen.getByTestId(`edit-${id}`));
  await tick();
  return id;
}

describe("editor", () => {
  it("the dashboard's Edit opens the editor with the five sheets editable, and Save returns to the Character Sheet screen", async () => {
    await openEditor();
    expect(nav.screen).toBe("editor");
    const name = screen.getAllByLabelText("Character name", { selector: "input" })[0] as HTMLInputElement;
    await fireEvent.input(name, { target: { value: "Zed Zero" } });
    expect(characters.list[0].name).toBe("Zed Zero");
    await fireEvent.input(screen.getAllByLabelText("hair")[0], { target: { value: "Silver" } });
    expect(characters.list[0].dossier.hair).toBe("Silver");
    await fireEvent.click(screen.getByTestId("editor-save"));
    await tick();
    expect(nav.screen).toBe("sheet");
    expect(screen.getByTestId("sheet-viewer")).toBeTruthy();
    expect(screen.queryByTestId("viewer-edit-note")).toBeNull();
  });

  it("the other tabs take typing and keep the point limits", async () => {
    await openEditor();
    await fireEvent.click(screen.getByTestId("editor-tab-attributes"));
    await tick();
    const str = screen.getByTestId("attr-STR") as HTMLInputElement;
    await fireEvent.input(str, { target: { value: "6" } });
    expect(characters.list[0].attributes.STR).toBe(6);
    await fireEvent.input(str, { target: { value: "65" } });
    expect(characters.list[0].attributes.STR).toBe(65);
    await fireEvent.input(str, { target: { value: "900" } });
    expect(characters.list[0].attributes.STR).toBe(80);
    await fireEvent.click(screen.getByTestId("editor-tab-background"));
    await tick();
    await fireEvent.input(screen.getByTestId("dossier-aliases"), { target: { value: "Ghost" } });
    expect(characters.list[0].dossier.aliases).toBe("Ghost");
  });

  it("the Character Sheet screen has Open editor", async () => {
    characters.add({ name: "Zed" });
    render(App);
    await fireEvent.click(screen.getByTestId("nav-sheet"));
    await tick();
    await fireEvent.click(screen.getByTestId("viewer-open-editor"));
    await tick();
    expect(nav.screen).toBe("editor");
  });

  it("a started character keeps creation choices locked but its sheet text stays editable", async () => {
    const id = characters.add(blankCharacter({ name: "Zed", playStarted: true }));
    render(App);
    await fireEvent.click(screen.getByTestId(`edit-${id}`));
    await tick();
    const name = screen.getAllByLabelText("Character name", { selector: "input" })[0] as HTMLInputElement;
    await fireEvent.input(name, { target: { value: "Zed Two" } });
    expect(characters.list[0].name).toBe("Zed Two");
    await fireEvent.click(screen.getByTestId("editor-tab-attributes"));
    await tick();
    expect(screen.getByTestId("editor").querySelector('section[data-locked="true"]')).toBeTruthy();
  });
});

describe("saved file name", () => {
  it("uses the character's name with its spaces and capitals", () => {
    expect(characterFileName(blankCharacter({ name: "Ethan Bellerose" }))).toBe("Ethan Bellerose.blackbox-character.json");
    expect(characterFileName(blankCharacter({ name: 'A/B: "C"?' }))).toBe("AB C.blackbox-character.json");
    expect(characterFileName(blankCharacter({ name: "  " }))).toContain("character");
  });
});
