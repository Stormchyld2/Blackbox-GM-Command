<script lang="ts">
  import type { ReferencePanel } from "@blackbox/rules";

  let { panels }: { panels: ReferencePanel[] } = $props();

  function jump(panelId: string, sectionId: string) {
    const el = document.getElementById(`ref-${panelId}-${sectionId}`);
    if (!el) return;
    el.scrollIntoView?.({ block: "start", behavior: "smooth" });
    el.focus({ preventScroll: true });
    el.classList.add("ref--flash");
    setTimeout(() => el.classList.remove("ref--flash"), 1200);
  }
</script>

<nav class="index" aria-label="Reference index">
  <h2 class="index__title">Reference</h2>
  {#each panels as panel (panel.id)}
    <div class="index__group">
      <h3>{panel.title}</h3>
      <ul>
        {#each panel.sections as section (section.id)}
          <li>
            <button type="button" onclick={() => jump(panel.id, section.id)}>{section.title}</button>
          </li>
        {/each}
      </ul>
    </div>
  {:else}
    <p class="index__empty">All panels are hidden. Show them in Settings.</p>
  {/each}
</nav>

<style>
  .index {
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
  .index__empty {
    margin: var(--space-2);
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
