<script lang="ts">
  /** The library: ready-made characters to add to the dashboard. */
  import { Plus } from "lucide-svelte";
  import { campaignContext, characters, wizard } from "../lib/creator.svelte";
  import { PREGENS, pregenSeed } from "../lib/pregens";
  import QuickNpc from "./QuickNpc.svelte";

  function load(id: string) {
    const p = PREGENS.find((x) => x.id === id);
    if (!p) return;
    characters.add(pregenSeed(p, campaignContext.seed() as Record<string, unknown>));
    wizard.go("review");
  }
</script>

<main class="lib" data-testid="library">
  <h2>Library</h2>
  <p class="hint">Ready-made characters to add to your dashboard. Funds, contact availability and access are for the GM to confirm.</p>
  <div class="quick"><strong>Quick NPC</strong> <QuickNpc /></div>
  <h3>Pregenerated characters ({PREGENS.length})</h3>
  <ul class="grid">
    {#each PREGENS as p (p.id)}
      <li data-testid="lib-{p.id}">
        <strong>{p.name}</strong>
        <span class="occ">{p.occupation} <small>({p.family})</small></span>
        <p>{p.concept}</p>
        <button type="button" class="primary" data-testid="lib-load-{p.id}" onclick={() => load(p.id)}><Plus size={15} aria-hidden="true" /> Add to my characters</button>
      </li>
    {/each}
  </ul>
</main>

<style>
  .lib { display: grid; gap: var(--space-3); padding: var(--space-4); }
  h2, h3 { margin: 0; }
  .hint { margin: 0; color: var(--ink-muted); font-size: var(--text-sm); }
  .quick { display: flex; gap: var(--space-2); align-items: center; }
  .grid { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: var(--space-3); }
  .grid li { display: grid; gap: 6px; align-content: start; padding: 12px; border: 1px solid var(--rule); border-radius: var(--radius-l, 12px); background: var(--paper-raised); }
  .grid p { margin: 0; font-size: var(--text-sm); color: var(--ink-muted); }
  .occ { color: var(--accent-text); font-weight: 600; }
  .occ small { color: var(--ink-muted); font-weight: 400; }
  .grid button { justify-self: start; display: inline-flex; gap: 6px; align-items: center; }
</style>
