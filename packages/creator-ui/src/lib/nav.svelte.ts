/** Which screen the standalone creator shows. The app always opens on the dashboard. */
export type Screen = "dashboard" | "library" | "builder" | "sheet" | "editor" | "notes" | "studio" | "settings";

class Nav {
  screen = $state<Screen>("dashboard");
  /** After Save the builder is closed: it shows the start screen instead of the character just saved. */
  fresh = $state(false);
  savedNote = $state("");
  go(screen: Screen) {
    this.screen = screen;
  }
}
export const nav = new Nav();
