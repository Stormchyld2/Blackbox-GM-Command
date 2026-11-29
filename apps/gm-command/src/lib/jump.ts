/**
 * Jump to a reference section: scroll only that section's column (and
 * sideways to the column if the screen is wider than the window), then show
 * the landing highlight (3 seconds by default; a setting). The GM Screen itself never scrolls.
 */
import { tick } from "svelte";
import { MODAL_IDS } from "@blackbox/rules";
import { nav } from "./nav.svelte";
import { settings } from "./settings.svelte";
import { ui } from "./ui.svelte";

let landed: { el: HTMLElement; timer: ReturnType<typeof setTimeout> } | null = null;
const reduceMotion = () => globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

export async function jumpTo(panelId: string, sectionId: string): Promise<boolean> {
  // A section that is not on screen is brought up first: a reference modal
  // opens as a modal (unless it is pinned on the GM Screen), and a screen
  // column is shown and the GM Screen entered if needed.
  if (!document.getElementById(`ref-${panelId}-${sectionId}`)) {
    if (MODAL_IDS.includes(panelId)) {
      if (nav.view === "gm-screen" && settings.isPinned(panelId)) await tick();
      else ui.openReference(panelId);
    } else {
      nav.go("gm-screen");
      settings.setPanelVisible(panelId, true);
    }
    await tick();
    await tick();
  }
  const el = document.getElementById(`ref-${panelId}-${sectionId}`);
  if (!el) return false;
  const behavior: ScrollBehavior = reduceMotion() ? "auto" : "smooth";
  const scroller = el.closest<HTMLElement>(".leaf__scroll");
  const column = el.closest<HTMLElement>(".leaf");
  const screen = column?.parentElement;
  if (screen && column) {
    const s = screen.getBoundingClientRect();
    const c = column.getBoundingClientRect();
    if (c.left < s.left || c.right > s.right) {
      screen.scrollTo?.({ left: screen.scrollLeft + c.left - s.left, behavior });
    }
  }
  if (scroller) {
    const top = scroller.scrollTop + el.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 4;
    scroller.scrollTo?.({ top, behavior });
  }
  el.focus({ preventScroll: true });
  if (landed) {
    clearTimeout(landed.timer);
    landed.el.classList.remove("ref--landed");
  }
  el.classList.add("ref--landed");
  landed = { el, timer: setTimeout(() => el.classList.remove("ref--landed"), settings.value.highlightSeconds * 1000) };
  return true;
}
