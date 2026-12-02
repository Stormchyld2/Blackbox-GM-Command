<script lang="ts">
  import { Users, X } from "lucide-svelte";
  import { campaignContext, characters, wizard } from "../lib/creator.svelte";
  import { PREGENS, pregenSeed } from "../lib/pregens";

  let open = $state(false);

  function load(id: string) {
    const p = PREGENS.find((x) => x.id === id);
    if (!p) return;
    const seed = campaignContext.seed() as Record<string, unknown>;
    characters.add(pregenSeed(p, seed));
    wizard.go("review");
    open = false;
  }
</script>

<button type="button" class="plain" data-testid="pregens-open" onclick={() => (open = !open)} aria-expanded={open}><Users size={16} aria-hidden="true" /> Pregens</button>
{#if open}
  <div class="pregens no-print" role="dialog" aria-label="Pregenerated characters" data-testid="pregens">
    <div class="pregens__head">
      <strong>Pregenerated characters</strong>
      <button type="button" class="plain" aria-label="Close pregens" onclick={() => (open = false)}><X size={16} aria-hidden="true" /></button>
    </div>
    <p class="hint">Ready to print on the character sheet and to export as a character file. Funds, contact availability and access are for the GM to confirm.</p>
    <ul>
      {#each PREGENS as p (p.id)}
        <li data-testid={`pregen-${p.id}`}>
          <div>
            <strong>{p.name}</strong> <span class="hint">{p.occupation} ({p.family})</span>
            <p>{p.concept}</p>
          </div>
          <button type="button" class="primary" data-testid={`pregen-load-${p.id}`} onclick={() => load(p.id)}>Load</button>
        </li>
      {/each}
    </ul>
  </div>
{/if}

<style>
  .pregens { position: fixed; right: 12px; top: 56px; z-index: 30; width: min(520px, calc(100vw - 24px)); max-height: 70vh; overflow: auto; background: var(--paper-raised); color: var(--ink); border: 1px solid var(--rule); border-radius: var(--radius-l, 12px); padding: 12px; box-shadow: 0 10px 30px rgba(0, 0, 0, 0.55); }
  .pregens__head { display: flex; justify-content: space-between; align-items: center; }
  ul { list-style: none; margin: 8px 0 0; padding: 0; display: grid; gap: 8px; }
  li { display: flex; gap: 10px; justify-content: space-between; align-items: flex-start; border-top: 1px solid var(--rule); padding-top: 8px; }
  li p { margin: 2px 0 0; font-size: var(--text-sm); }
  .hint { font-size: var(--text-sm); color: var(--ink-muted); }
</style>
