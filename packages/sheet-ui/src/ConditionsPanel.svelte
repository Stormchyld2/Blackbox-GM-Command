<script lang="ts">
  /** Tick list of active conditions (F20A effects). Informational: nothing here changes any number. */
  import { CONDITIONS } from "@blackbox/engines";
  import type { Character, CharacterStore } from "./characters.svelte";

  let { c, store }: { c: Character; store: CharacterStore } = $props();
</script>

<fieldset class="conditions" data-testid="conditions">
  <legend>Conditions</legend>
  {#each CONDITIONS as k (k.name)}
    <label title={k.text}><input type="checkbox" data-testid="cond-{k.name}" checked={c.conditions.includes(k.name)} onchange={() => store.toggleCondition(c.id, k.name)} /> {k.name}</label>
  {/each}
  <small class="hint">A reminder only: the rules for each condition (F20A) are applied at the table.</small>
</fieldset>

<style>
  .conditions { display: flex; flex-wrap: wrap; gap: 6px 14px; align-items: center; border: 1px solid var(--rule, #888); padding: 6px 10px; }
  .conditions legend { font-weight: 700; padding: 0 4px; }
  .conditions label { display: inline-flex; gap: 4px; align-items: center; }
</style>
