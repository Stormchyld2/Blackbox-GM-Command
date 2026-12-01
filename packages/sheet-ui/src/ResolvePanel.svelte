<script lang="ts">
  /** Resolve (F28A optional module). Individual pool: a box per character. Team Resolve is one party pool the GM tracks. */
  import { RESOLVE_MAX, RESOLVE_REFRESH } from "@blackbox/engines";
  import { optionalRuleValue } from "@blackbox/rules";
  import type { Character, CharacterStore } from "./characters.svelte";

  let { c, store }: { c: Character; store: CharacterStore } = $props();
  const mode = $derived(optionalRuleValue(c.campaignRules, "resolve"));
  let message = $state("");
</script>

{#if mode === "individual"}
  <fieldset class="resolve" data-testid="resolve-panel">
    <legend>Resolve (optional module, Proposed)</legend>
    <strong data-testid="resolve-value">{c.resolve} / {RESOLVE_MAX}</strong>
    <button type="button" data-testid="resolve-spend" onclick={() => (message = store.setResolve(c.id, "spend") ?? "")}>Spend 1</button>
    <button type="button" data-testid="resolve-earn" onclick={() => (message = store.setResolve(c.id, "earn") ?? "")}>Earn 1 (accepted complication)</button>
    <button type="button" data-testid="resolve-refresh" onclick={() => (message = store.setResolve(c.id, "refresh") ?? "")}>Session start refresh</button>
    <small class="hint">Refresh raises below {RESOLVE_REFRESH} to {RESOLVE_REFRESH}. At most one earned per scene (the GM judges). Edge is +10 before one D100 check; Steady halves a pressure event's stress.</small>
    {#if message}<span role="alert" class="err">{message}</span>{/if}
  </fieldset>
{:else if mode === "team"}
  <p class="hint" data-testid="resolve-team">Team Resolve is on: one shared party pool, tracked by the GM, not on this sheet.</p>
{/if}

<style>
  .resolve { display: flex; flex-wrap: wrap; gap: 6px 12px; align-items: center; border: 1px solid var(--rule, #888); padding: 6px 10px; }
  .resolve legend { font-weight: 700; padding: 0 4px; }
  .err { color: var(--accent, #b00); }
</style>
