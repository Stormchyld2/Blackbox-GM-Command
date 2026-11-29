/**
 * Fullscreen for the GM Screen. Uses the browser Fullscreen API when it is
 * available; where it is not (an embedded webview, a refused request) the app
 * falls back to its own fullscreen layout, which hides the side columns'
 * chrome but keeps the toolbar, so there is always a visible way back.
 * Escape leaves either mode.
 */
class FullscreenState {
  /** True in browser fullscreen or the fallback layout. */
  active = $state(false);
  /** True when the fallback layout is in use instead of the browser API. */
  fallback = $state(false);
  private listening = false;

  private get native(): boolean {
    return typeof document !== "undefined" && !!document.documentElement.requestFullscreen && !!document.fullscreenEnabled;
  }

  listen() {
    if (this.listening || typeof document === "undefined") return () => {};
    this.listening = true;
    const sync = () => {
      if (!this.fallback) this.active = !!document.fullscreenElement;
    };
    document.addEventListener("fullscreenchange", sync);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      this.listening = false;
    };
  }

  async enter() {
    if (this.active) return;
    if (this.native) {
      try {
        await document.documentElement.requestFullscreen({ navigationUI: "hide" });
        this.fallback = false;
        this.active = true;
        return;
      } catch {
        /* refused: use the fallback layout */
      }
    }
    this.fallback = true;
    this.active = true;
  }

  async exit() {
    if (!this.active) return;
    if (!this.fallback && document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {
        /* already left */
      }
    }
    this.fallback = false;
    this.active = false;
  }

  toggle() {
    return this.active ? this.exit() : this.enter();
  }
}

export const fullscreen = new FullscreenState();
