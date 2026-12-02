/** Which screen the standalone creator shows. The app always opens on the dashboard. */
export type Screen = "dashboard" | "library" | "builder" | "sheet" | "notes" | "studio" | "settings";

class Nav {
  screen = $state<Screen>("dashboard");
  go(screen: Screen) {
    this.screen = screen;
  }
}
export const nav = new Nav();
