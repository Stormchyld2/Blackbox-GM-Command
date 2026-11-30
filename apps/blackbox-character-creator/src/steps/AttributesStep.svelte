<script lang="ts">
  import { ATTRIBUTES, CREATION, DERIVED_FORMULAS, attributeTotal, derive } from "@blackbox/engines";
  import { characters } from "../lib/creator.svelte";

  const c = $derived(characters.selected);
  const total = $derived(c ? attributeTotal(c.attributes) : 0);
  const stats = $derived(c ? derive(c.attributes) : undefined);
  const n = (e: Event) => (e.currentTarget as HTMLInputElement).valueAsNumber;
</script>

{#if c && stats}
  <p class="budget" data-testid="attr-budget" class:bad={total !== CREATION.total}>
    {total} of {CREATION.total} used{total === CREATION.total ? "" : total > CREATION.total ? `, ${total - CREATION.total} over` : `, ${CREATION.total - total} left to spend`}.
    Each attribute {CREATION.min}–{CREATION.max}; start at {CREATION.start}.
  </p>
  <div class="attrs">
    {#each ATTRIBUTES as a (a)}
      <label class="attr">
        <span>{a}</span>
        <input type="number" min={CREATION.min} max={CREATION.max} data-testid="attr-{a}" value={c.attributes[a]} oninput={(e) => characters.setAttribute(c.id, a, n(e))} />
      </label>
    {/each}
  </div>
  <div class="derived" data-testid="derived">
    {#each [["health", "Health"], ["stamina", "Stamina"], ["initiative", "Initiative"]] as const as [k, label] (k)}
      <div class="stat" title={DERIVED_FORMULAS[k]}><strong data-testid="derived-{k}">{stats[k]}</strong><span>{label}</span><small>{DERIVED_FORMULAS[k]}</small></div>
    {/each}
  </div>
{/if}

<style>
  .budget { margin: 0; font-weight: 600; }
  .budget.bad { color: var(--accent); }
  .attrs { display: grid; grid-template-columns: repeat(auto-fill, minmax(90px, 1fr)); gap: var(--space-2); }
  .attr { display: grid; gap: 2px; text-align: center; }
  .attr span { font-weight: 800; letter-spacing: 0.1em; }
  .attr input { padding: 8px; font: inherit; font-size: 1.2rem; text-align: center; border: 1px solid var(--ink); background: var(--paper); color: var(--ink); }
  .derived { display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: var(--space-2); }
  .stat { display: grid; padding: 8px; border: 1px solid var(--rule); }
  .stat strong { font-size: 1.4rem; }
  .stat small { color: var(--ink-muted); font-size: 10px; }
</style>
