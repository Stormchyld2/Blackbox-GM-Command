<script lang="ts">
  /** A pinned campaign section as a GM Screen column. */
  import { sectionById } from "../lib/sections";
  import SectionBody from "./SectionBody.svelte";

  let { id, onUnpin }: { id: string; onUnpin: () => void } = $props();
  const section = $derived(sectionById(id));
</script>

{#if section}
  <section class="leaf" aria-labelledby="leaf-c-{id}" data-testid="panel-c-{id}">
    <header class="leaf__head">
      <h2 id="leaf-c-{id}"><span class="leaf__mark" aria-hidden="true"></span>{section.title}</h2>
      <button type="button" data-testid="unpin-c-{id}" title="Unpin from the GM Screen" onclick={onUnpin}>Unpin</button>
    </header>
    <div class="leaf__scroll no-scrollbar"><SectionBody {id} compact /></div>
  </section>
{/if}

<style>
  .leaf {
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
    align-items: center;
    gap: 8px;
    margin: 0;
    font-size: var(--text-base);
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  .leaf__mark {
    width: 3px;
    height: 14px;
    border-radius: 1px;
    background: var(--color-brand);
  }
  button {
    padding: 2px 8px;
    border: 1px solid var(--color-line);
    border-radius: var(--radius-s);
    background: transparent;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    cursor: pointer;
  }
  button:hover {
    color: var(--color-text);
    background: var(--color-panel-raised);
  }
  .leaf__scroll {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: var(--space-2) var(--space-3) var(--space-4);
  }
</style>
