<script lang="ts">
  /**
   * The "Use for <field>" bar: when the active step lets a single D100 fill a
   * field, it offers the latest roll. It works with whichever dice tray the host
   * shows (the creator's own dock, or GM Command's tray) since both share one tray.
   */
  import { diceTray } from "@blackbox/dice-tray";
  import { rollContext } from "../lib/rollContext.svelte";

  const latest = $derived(diceTray.history.latest);
  const d100 = $derived(latest && latest.dice.length === 1 && latest.dice[0].type === "d100" && latest.id !== rollContext.usedRollId ? latest : null);
</script>

{#if rollContext.fill || rollContext.done}
  <div class="offer no-print" class:tray-open={diceTray.isOpen} data-testid="roll-offer" role="status">
    {#if rollContext.done}
      <span data-testid="roll-done">Used {rollContext.done.total} for {rollContext.done.label}.</span>
      <button type="button" class="plain" data-testid="roll-undo" onclick={() => rollContext.undo()}>Undo</button>
    {/if}
    {#if rollContext.fill}
      {#if d100 && latest}
        <span>Last roll: D100 = {latest.natural}.</span>
        <button type="button" class="primary" data-testid="roll-use" onclick={() => rollContext.use(latest.id, latest.natural)}>Use for {rollContext.fill.label}</button>
      {:else}
        <span class="hint">Roll one D100 in the tray to fill: {rollContext.fill.label}.</span>
      {/if}
    {/if}
  </div>
{/if}

<style>
  .hint { color: var(--ink-muted); }
  .offer { position: fixed; left: 12px; bottom: 12px; z-index: 70; display: flex; gap: var(--space-2); align-items: center; flex-wrap: wrap; max-width: calc(100vw - 24px); padding: 8px 12px; border: 2px solid var(--ink); background: var(--paper-raised); font-size: var(--text-sm); }
  @media (max-width: 700px) {
    .offer.tray-open { bottom: calc(min(68dvh, 560px) + 12px); }
  }
</style>
