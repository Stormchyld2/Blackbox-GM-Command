import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/svelte";
import { CHARACTERS_KEY, characters, wizard } from "@blackbox/creator-ui";
import { blankCharacter, characterFile, createCharacterStore } from "@blackbox/sheet-ui";
import App from "../App.svelte";
import { OsState } from "../lib/os.svelte";

const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), get length() { return m.size; }, key: (i: number) => [...m.keys()][i] ?? null }; };
const go = (hash: string) => { location.hash = hash; window.dispatchEvent(new PopStateEvent("popstate")); };
const open = () => render(App, { state: new OsState(mem(), (() => Promise.reject(new TypeError("offline"))) as never) });
const pickFile = async (text: string, name = "ana.blackbox-character.json") => {
  const input = within(screen.getByTestId("import-card")).getByTestId("import-file") as HTMLInputElement;
  const file = new File([text], name, { type: "" }); // Android often reports no type at all
  Object.defineProperty(input, "files", { value: [file], configurable: true });
  await fireEvent.change(input);
};

describe("Save", () => {
  it("keeps the character on the device, confirms it, returns home, and the widget shows it after a restart", async () => {
    characters.list = [];
    localStorage.removeItem(CHARACTERS_KEY);
    open();
    go("#/characters");
    await waitFor(() => expect(screen.getByTestId("characters-section")).toBeTruthy());
    await fireEvent.click(screen.getByTestId("pregens-open"));
    await fireEvent.click(within_first_pregen());
    await waitFor(() => expect(characters.list.length).toBe(1));
    const name = characters.list[0].name;
    wizard.step = "review";
    await waitFor(() => expect(screen.getByTestId("save-character")).toBeTruthy());
    await fireEvent.click(screen.getByTestId("save-character"));
    // confirmation and back on the home screen
    await waitFor(() => expect(screen.getByTestId("home")).toBeTruthy());
    expect(screen.getByTestId("home-notice").textContent).toContain(`Saved ${name} on this device`);
    expect(screen.getByTestId("widget-profile").textContent).toContain(name);
    // it really is in storage, and a fresh store (an app restart) reads it back
    const restarted = createCharacterStore(CHARACTERS_KEY);
    expect(restarted.list.map((c) => c.name)).toEqual([name]);
    expect(JSON.parse(localStorage.getItem(CHARACTERS_KEY)!)[0].id).toBe(characters.list[0].id);
  });

  it("says so, and stays in the creator, when the device did not keep the character", async () => {
    characters.list = [];
    open();
    go("#/characters");
    await waitFor(() => expect(screen.getByTestId("characters-section")).toBeTruthy());
    await fireEvent.click(screen.getByTestId("pregens-open"));
    await fireEvent.click(within_first_pregen());
    await waitFor(() => expect(characters.list.length).toBe(1));
    wizard.step = "review";
    await waitFor(() => expect(screen.getByTestId("save-character")).toBeTruthy());
    localStorage.removeItem(CHARACTERS_KEY); // storage that silently dropped the write
    await fireEvent.click(screen.getByTestId("save-character"));
    await waitFor(() => expect(screen.getByTestId("save-note").textContent).toContain("did not keep the character"));
    expect(screen.queryByTestId("home")).toBeNull();
  });
});

function within_first_pregen(): HTMLElement {
  return screen.getByTestId("pregens").querySelector("button:not([aria-label])") as HTMLElement
    ?? (screen.getByTestId("pregens").querySelectorAll("li button")[0] as HTMLElement);
}

describe("Import a character file from the phone", () => {
  const file = (c = blankCharacter({ name: "Ben Okoye", occupation: "Pilot" })) => characterFile(c);

  it("imports a valid file even when the phone gives it no file type, and shows it on home", async () => {
    characters.list = [];
    open();
    go("#/characters");
    await waitFor(() => expect(screen.getByTestId("import-card")).toBeTruthy());
    expect((within(screen.getByTestId("import-card")).getByTestId("import-file") as HTMLInputElement).accept).toBe("");
    await pickFile(file());
    await waitFor(() => expect(screen.getByTestId("import-message").textContent).toContain("Imported Ben Okoye"));
    expect(characters.list.map((c) => c.name)).toEqual(["Ben Okoye"]);
    expect(JSON.parse(localStorage.getItem(CHARACTERS_KEY)!)[0].name).toBe("Ben Okoye");
  });

  it("explains an invalid file and adds nothing", async () => {
    characters.list = [];
    open();
    go("#/characters");
    await waitFor(() => expect(screen.getByTestId("import-card")).toBeTruthy());
    await pickFile("not json at all", "notes.txt");
    await waitFor(() => expect(screen.getByTestId("import-error").textContent).toContain("not valid JSON"));
    await pickFile(JSON.stringify({ hello: "world" }));
    await waitFor(() => expect(screen.getByTestId("import-error").textContent).toContain("not a Blackbox character file"));
    await pickFile(JSON.stringify({ format: "blackbox-character", fileVersion: 99, character: { id: "x" } }));
    await waitFor(() => expect(screen.getByTestId("import-error").textContent).toContain("newer version"));
    expect(characters.list).toEqual([]);
  });

  it("works from pasted text when the phone's file picker is not available", async () => {
    characters.list = [];
    open();
    go("#/characters");
    await waitFor(() => expect(screen.getByTestId("import-paste-toggle")).toBeTruthy());
    await fireEvent.click(screen.getByTestId("import-paste-toggle"));
    await fireEvent.input(screen.getByTestId("import-paste"), { target: { value: file() } });
    await fireEvent.click(screen.getByTestId("import-paste-go"));
    await waitFor(() => expect(screen.getByTestId("import-message").textContent).toContain("Imported Ben Okoye"));
    await fireEvent.click(screen.getByTestId("import-paste-toggle"));
    await fireEvent.input(screen.getByTestId("import-paste"), { target: { value: "garbage" } });
    await fireEvent.click(screen.getByTestId("import-paste-go"));
    await waitFor(() => expect(screen.getByTestId("import-error")).toBeTruthy());
    expect(characters.list).toHaveLength(1);
  });

  it("asks before replacing a character that is already here", async () => {
    characters.list = [];
    const mine = blankCharacter({ name: "Ben Okoye" });
    characters.importCharacter(mine, "copy");
    open();
    go("#/characters");
    await waitFor(() => expect(screen.getByTestId("import-card")).toBeTruthy());
    await pickFile(file({ ...mine, version: mine.version + 1, name: "Ben Okoye (newer)" }));
    await waitFor(() => expect(screen.getByTestId("import-compare")).toBeTruthy());
    expect(characters.list[0].name).toBe("Ben Okoye");
  });
});
