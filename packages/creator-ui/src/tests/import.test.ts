import { beforeEach, describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { blankCharacter, characterFile, compareCopies, parseCharacterFile } from "@blackbox/sheet-ui";
import App from "../Creator.svelte";
import { characters, session, wizard } from "../lib/creator.svelte";
import { rollContext } from "../lib/rollContext.svelte";

beforeEach(() => {
  characters.list = [];
  characters.selectedId = "";
  session.gm = false;
  session.fix = null;
  session.view = "build";
  wizard.go("setting");
  rollContext.reset();
});

const pick = async (text: string) => {
  const file = new File([text], "x.blackbox-character.json", { type: "application/json" });
  await fireEvent.change(screen.getByTestId("import-file"), { target: { files: [file] } });
  await new Promise((r) => setTimeout(r, 10));
  await tick();
};

describe("character files", () => {
  it("round-trip through the file format", () => {
    const c = blankCharacter({ name: "Mara", version: 4 });
    const parsed = parseCharacterFile(characterFile(c));
    expect(parsed.ok && parsed.character.name).toBe("Mara");
    expect(parsed.ok && parsed.character.version).toBe(4);
  });
  it("reject other files, broken JSON and files from a newer app", () => {
    expect(parseCharacterFile("nope").ok).toBe(false);
    expect(parseCharacterFile(JSON.stringify({ format: "other" })).ok).toBe(false);
    expect(parseCharacterFile(JSON.stringify({ format: "blackbox-character", fileVersion: 99, character: {} })).ok).toBe(false);
    expect(parseCharacterFile(JSON.stringify({ format: "blackbox-character", fileVersion: 1 })).ok).toBe(false);
  });
  it("compare copies by version, then save time", () => {
    const a = blankCharacter({ id: "x", version: 3, updatedAt: "2026-12-01T10:00:00.000Z" });
    expect(compareCopies(undefined, a)).toBe("new");
    expect(compareCopies(a, { ...a })).toBe("identical");
    expect(compareCopies(a, { ...a, version: 5 })).toBe("incoming-newer");
    expect(compareCopies(a, { ...a, version: 2 })).toBe("local-newer");
    expect(compareCopies(a, { ...a, updatedAt: "2026-12-02T10:00:00.000Z" })).toBe("diverged");
  });
});

describe("importing", () => {
  it("adds a new character", async () => {
    render(App);
    await pick(characterFile(blankCharacter({ name: "Imported One" })));
    expect(characters.list.map((c) => c.name)).toEqual(["Imported One"]);
  });
  it("shows an error for a file that is not a character", async () => {
    render(App);
    await pick("{}");
    expect(screen.getByTestId("import-error").textContent).toContain("not a Blackbox character file");
    expect(characters.list).toHaveLength(0);
  });
  it("asks before replacing: keep, use the imported copy, or keep both", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("start"));
    const local = characters.list[0];
    const incoming = { ...local, name: "From the GM", version: local.version + 5 };
    await pick(characterFile(incoming));
    expect(screen.getByTestId("import-kind").textContent).toContain("imported copy is newer");
    expect(characters.list[0].name).not.toBe("From the GM"); // nothing replaced yet
    await fireEvent.click(screen.getByTestId("import-keep"));
    expect(characters.list).toHaveLength(1);
    expect(characters.list[0].name).not.toBe("From the GM");

    await pick(characterFile(incoming));
    await fireEvent.click(screen.getByTestId("import-copy"));
    expect(characters.list).toHaveLength(2);
    expect(characters.list[1].name).toBe("From the GM (imported copy)");
    expect(characters.list[1].id).not.toBe(local.id);

    await pick(characterFile(incoming));
    await fireEvent.click(screen.getByTestId("import-replace"));
    expect(characters.list).toHaveLength(2);
    expect(characters.list[0].name).toBe("From the GM");
  });
  it("says so when the exact copy is already here", async () => {
    render(App);
    await fireEvent.click(screen.getByTestId("start"));
    await pick(characterFile(characters.list[0]));
    expect(screen.getByTestId("import-message").textContent).toContain("already here");
    expect(screen.queryByTestId("import-compare")).toBeNull();
  });
});
