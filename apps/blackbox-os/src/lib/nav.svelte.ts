import { sectionById, type SectionId } from "./sections";

/**
 * Where the player is. Browser history carries it, so the system Back button or gesture (Android WebView and browsers
 * alike) steps back to the home screen and the in-app Home button does the same.
 */
class Nav {
  current = $state<SectionId | "home">("home");
  /** A section can ask the shell to open a sub-screen, e.g. Settings > profiles. */
  panel = $state("");

  constructor() {
    if (typeof window === "undefined") return;
    this.read();
    window.addEventListener("popstate", () => this.read());
  }
  private read() {
    const h = location.hash.replace(/^#\/?/, "");
    const [id, panel = ""] = h.split("/");
    this.current = sectionById(id) ? (id as SectionId) : "home";
    this.panel = panel;
  }
  open(id: SectionId, panel = "") {
    location.hash = `/${id}${panel ? "/" + panel : ""}`;
    this.read();
  }
  home() {
    if (this.current === "home") return;
    history.pushState(null, "", location.pathname + location.search);
    this.read();
  }
}
export const nav = new Nav();
