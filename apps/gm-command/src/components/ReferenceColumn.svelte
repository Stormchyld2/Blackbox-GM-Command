<script lang="ts">
  import { sourceUrl, type ReferencePanel } from "@blackbox/rules";
  import ReferenceTable from "./ReferenceTable.svelte";
  import { scrollCue } from "../lib/scrollCue";

  let { panel }: { panel: ReferencePanel } = $props();
  const docId = $derived(panel.source.title.split(" ")[0]);
</script>

<section class="leaf scroll-host" aria-labelledby="leaf-{panel.id}" data-testid="panel-{panel.id}">
  <header class="leaf__head">
    <h2 id="leaf-{panel.id}"><span class="leaf__mark" aria-hidden="true"></span>{panel.title}</h2>
    <a
      class="leaf__source"
      href={sourceUrl(panel.source.path)}
      target="_blank"
      rel="noreferrer"
      title="Source: {panel.source.title}">{docId}</a
    >
  </header>
  <div class="leaf__scroll no-scrollbar" use:scrollCue>
    {#each panel.sections as section (section.id)}
      <article class="ref" id="ref-{panel.id}-{section.id}" tabindex="-1">
        <h3>
          <span>{section.title}</span>
          <span class="ref__rule">{section.rule}</span>
        </h3>
        {#each section.tables as table, i (i)}
          <ReferenceTable {table} caption={section.title} />
        {/each}
        {#each section.lists as list, i (i)}
          {#if list.ordered}
            <ol class="ref__list">
              {#each list.items as item, j (j)}<li>{item}</li>{/each}
            </ol>
          {:else}
            <ul class="ref__list">
              {#each list.items as item, j (j)}<li>{item}</li>{/each}
            </ul>
          {/if}
        {/each}
        {#each section.notes as note, i (i)}
          <p class="ref__note">{note}</p>
        {/each}
      </article>
    {/each}
  </div>
</section>

<style>
  .leaf {
    --scroll-cue-top: 42px;
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    border: 1px solid var(--color-line);
    border-radius: var(--radius-m);
    background: var(--color-panel);
  }
  .leaf__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    padding: 9px var(--space-3);
    border-bottom: 1px solid var(--color-line);
  }
  h2 {
    display: flex;
    min-width: 0;
    white-space: nowrap;
    align-items: center;
    gap: 8px;
    margin: 0;
    font-size: var(--text-base);
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  .leaf__mark {
    flex: none;
    width: 3px;
    height: 14px;
    border-radius: 1px;
    background: var(--color-brand);
  }
  .leaf__source {
    flex: none;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    text-decoration: none;
  }
  .leaf__source:hover {
    color: var(--color-text);
    text-decoration: underline;
  }
  .leaf__scroll {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: var(--space-1) var(--space-3) var(--space-4);
  }
  .ref {
    padding-top: var(--space-3);
    scroll-margin-top: var(--space-2);
  }
  .ref:focus {
    outline: none;
  }
  /* Landing cue after a jump from the reference index: a tint of the
     interface accent (about 28%) with a thin accent outline, held for 3 s
     and then faded out. Follows the accent chosen in Settings. */
  .ref {
    margin-inline: calc(-1 * var(--space-2));
    padding-inline: var(--space-2);
    border-radius: var(--radius-s);
    outline: 1px solid transparent;
    outline-offset: 0;
    transition:
      background-color 1s ease-out,
      outline-color 1s ease-out;
  }
  .ref:global(.ref--landed) {
    background-color: color-mix(in srgb, var(--accent) 28%, transparent);
    outline-color: var(--accent);
    transition: none;
  }
  @media (prefers-reduced-motion: reduce) {
    .ref {
      transition: none;
    }
  }
  .ref + .ref {
    margin-top: var(--space-2);
  }
  h3 {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-2);
    margin: 0 0 var(--space-1);
    padding-bottom: 4px;
    border-bottom: 1px solid var(--color-line);
    font-size: var(--text-sm);
    font-weight: 700;
  }
  .ref__rule {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 500;
  }
  .ref :global(.ref-table-wrap + .ref-table-wrap) {
    margin-top: var(--space-2);
  }
  .ref__list {
    margin: var(--space-1) 0 0;
    padding-left: 1.3em;
    font-size: var(--text-sm);
  }
  .ref__list li {
    margin-bottom: 6px;
  }
  .ref__note {
    margin: var(--space-2) 0 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
