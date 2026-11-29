<script lang="ts">
  /** The global era dropdown. Lives in the top bar of every view. */
  import { ERAS, eraInfo, isEra } from "../lib/era";
  import { settings } from "../lib/settings.svelte";

  const era = $derived(settings.value.era);
</script>

<label class="era" title={eraInfo(era).status}>
  <span class="era__label lbl-2">Era</span>
  <select
    data-testid="era-select"
    aria-label="Era"
    value={era}
    onchange={(e) => isEra(e.currentTarget.value) && settings.update({ era: e.currentTarget.value })}
  >
    {#each ERAS as e (e.id)}
      <option value={e.id}>{e.label}</option>
    {/each}
  </select>
</label>

<style>
  .era {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
  select {
    height: 34px;
    padding: 0 8px;
    border: 1px solid var(--color-line);
    border-radius: var(--radius-s);
    background: var(--color-panel-raised);
    color: var(--color-text);
    font: inherit;
    font-weight: 600;
  }
</style>
