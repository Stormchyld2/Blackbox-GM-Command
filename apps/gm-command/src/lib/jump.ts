/**
 * Jump to a reference section: scroll only that section's column (and
 * sideways to the column if the screen is wider than the window), then show
 * the landing highlight (3 seconds by default; a setting). The GM Screen itself never scrolls.
 */
import { tick } from "svelte";
import { settings } from "./settings.svelte";

let landed: { el: HTMLElement; timer: ReturnType<typeof setTimeout> } | null = null;
const reduceMotion = () => globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

export async function jumpTo(panelId: string, sectionId: string): Promise<boolean> {
  // A hidden column has to be shown before it can be jumped to.
  if (!document.getElementById(`ref-${panelId}-${sectionId}`)) {
    settings.setPanelVisible(panelId, true);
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
