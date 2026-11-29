<script lang="ts">
  import type { ReferencePanel } from "@blackbox/rules";
  import { scrollCue } from "../lib/scrollCue";

  let { panels }: { panels: ReferencePanel[] } = $props();
  let current = $state<string | null>(null);
  let landed: { el: HTMLElement; timer: ReturnType<typeof setTimeout> } | null = null;
  const reduceMotion = () => globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

  function jump(panelId: string, sectionId: string) {
    const el = document.getElementById(`ref-${panelId}-${sectionId}`);
    if (!el) return;
    current = `${panelId}/${sectionId}`;
    const behavior: ScrollBehavior = reduceMotion() ? "auto" : "smooth";
    // Scroll only inside the block (and sideways to it if the screen is
    // wider than the window); the GM Screen itself never moves.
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
    // Hold the highlight for 3 s, then let CSS fade it out.
    if (landed) {
      clearTimeout(landed.timer);
      landed.el.classList.remove("ref--landed");
    }
    el.classList.add("ref--landed");
    landed = { el, timer: setTimeout(() => el.classList.remove("ref--landed"), 3000) };
  }
</script>

<div class="index-host scroll-host">
<nav class="index no-scrollbar" aria-label="Reference index" use:scrollCue>
  <h2 class="index__title">Reference</h2>
  {#each panels as panel (panel.id)}
    <div class="index__group">
      <h3>{panel.title}</h3>
      <ul>
        {#each panel.sections as section (section.id)}
          <li>
            <button
              type="button"
              aria-current={current === `${panel.id}/${section.id}` ? "location" : undefined}
              onclick={() => jump(panel.id, section.id)}>{section.title}</button
            >
          </li>
        {/each}
      </ul>
    </div>
  {:else}
    <p class="index__empty">All panels are hidden. Show them in Settings.</p>
  {/each}
</nav>
</div>

<style>
  .index-host {
    display: flex;
    min-height: 0;
  }
  .index {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: var(--space-3) var(--space-2) var(--space-4);
    border: 1px solid var(--color-line);
    border-radius: var(--radius-m);
    background: var(--color-panel);
  }
  .index__title {
    margin: 0 var(--space-2) var(--space-2);
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .index__group + .index__group {
    margin-top: var(--space-3);
  }
  h3 {
    margin: 0 var(--space-2) 2px;
    padding-bottom: 4px;
    border-bottom: 1px solid var(--color-line);
    font-size: var(--text-sm);
    font-weight: 700;
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  button {
    display: block;
    width: 100%;
    padding: 4px var(--space-2);
    border: 0;
    border-radius: var(--radius-s);
    background: transparent;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    text-align: left;
    cursor: pointer;
  }
  button:hover {
    background: var(--color-panel-raised);
    color: var(--color-text);
  }
  button[aria-current="location"] {
    color: var(--color-text);
    box-shadow: inset 2px 0 0 var(--accent);
  }
  .index__empty {
    margin: var(--space-2);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
