<script lang="ts">
  /**
   * The roll bar: when the active step lets one D100 fill a field, it offers a button that rolls the
   * creator's own unbiased die and fills the field. The result can be undone.
   */
  import { rng } from "../lib/dice";
  import { rollContext } from "../lib/rollContext.svelte";

  let count = 0;
  function roll() {
    rollContext.use(`roll-${++count}`, rng.roll(100));
  }
</script>

{#if rollContext.fill || rollContext.done}
  <div class="offer no-print" data-testid="roll-offer" role="status">
    {#if rollContext.done}
      <span data-testid="roll-done">Rolled {rollContext.done.total} for {rollContext.done.label}.</span>
      <button type="button" class="plain" data-testid="roll-undo" onclick={() => rollContext.undo()}>Undo</button>
    {/if}
    {#if rollContext.fill}
      <button type="button" class="primary" data-testid="roll-use" onclick={roll}>{rollContext.done ? "Roll again" : "Roll"} D100 for {rollContext.fill.label}</button>
    {/if}
  </div>
{/if}

<style>
  .offer { position: fixed; left: 12px; bottom: 12px; z-index: 70; display: flex; gap: var(--space-2); align-items: center; flex-wrap: wrap; max-width: calc(100vw - 24px); padding: 8px 12px; border: 2px solid var(--ink); background: var(--paper-raised); font-size: var(--text-sm); }
</style>
