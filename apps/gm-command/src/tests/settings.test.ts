import { describe, expect, it } from "vitest";
import { SETTINGS_KEY, defaultSettings, normalize, settings } from "../lib/settings.svelte";

describe("settings", () => {
  it("defaults to crimson, normal text, shortcuts on and all four panels in screen order", () => {
    const s = defaultSettings();
    expect(s.accent).toBe("crimson");
    expect(s.textSize).toBe("normal");
    expect(s.shortcuts).toBe(true);
    expect(s.panels.map((p) => p.id)).toEqual(["checks", "combat", "injury", "stress"]);
  });

  it("keeps saved order, drops unknown panels and adds new ones at the end", () => {
    const s = normalize({
      accent: "frost",
      panels: [
        { id: "stress", visible: false },
        { id: "bogus", visible: true },
        { id: "checks", visible: true },
        { id: "checks", visible: false },
      ],
    });
    expect(s.accent).toBe("frost");
    expect(s.panels).toEqual([
      { id: "stress", visible: false },
      { id: "checks", visible: true },
      { id: "combat", visible: true },
      { id: "injury", visible: true },
    ]);
  });

  it("defaults the highlight to 3 seconds and only accepts 3, 5, 8 or 10", () => {
    expect(defaultSettings().highlightSeconds).toBe(3);
    expect(normalize({ highlightSeconds: 8 }).highlightSeconds).toBe(8);
    expect(normalize({ highlightSeconds: 4 as never }).highlightSeconds).toBe(3);
  });

  it("ignores values it does not know", () => {
    const s = normalize({ accent: "neon" as never, textSize: "huge" as never, shortcuts: "yes" as never });
    expect(s.accent).toBe("crimson");
    expect(s.textSize).toBe("normal");
    expect(s.shortcuts).toBe(true);
  });

  it("moves panels, saves them and survives a reload", () => {
    settings.resetLayout();
    settings.movePanel("combat", -1);
    settings.movePanel("checks", -1); // and back again
    expect(settings.value.panels.map((p) => p.id)).toEqual(["checks", "combat", "injury", "stress"]);
    settings.movePanel("stress", 1); // last: no-op
    settings.setPanelVisible("injury", false);
    expect(JSON.parse(localStorage.getItem(SETTINGS_KEY)!).panels[2]).toEqual({ id: "injury", visible: false });
    settings.reload();
    expect(settings.value.panels[2]).toEqual({ id: "injury", visible: false });
  });

  it("puts accent and text size on <html>", () => {
    settings.update({ accent: "silver", textSize: "large" });
    settings.apply();
    expect(document.documentElement.dataset.accent).toBe("silver");
    expect(document.documentElement.dataset.textSize).toBe("large");
    settings.update(defaultSettings());
  });
});
