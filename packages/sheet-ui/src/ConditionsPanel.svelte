<script lang="ts">
  /** Tick list of active conditions (F20A effects). Informational: nothing here changes any number. */
  import { CONDITIONS, conditionPenalty } from "@blackbox/engines";
  import type { Character, CharacterStore } from "./characters.svelte";

  let { c, store }: { c: Character; store: CharacterStore } = $props();
  const active = $derived(CONDITIONS.filter((k) => c.conditions.includes(k.name)));
</script>

<fieldset class="conditions" data-testid="conditions">
  <legend>Conditions</legend>
  {#each CONDITIONS as k (k.name)}
    <label title={k.text}><input type="checkbox" data-testid="cond-{k.name}" checked={c.conditions.includes(k.name)} onchange={() => store.toggleCondition(c.id, k.name)} /> {k.name}</label>
  {/each}
  {#if active.length}
    <ul class="effects" data-testid="condition-effects">
      {#each active as k (k.name)}
        <li data-testid="effect-{k.name}"><b>{k.name}{conditionPenalty(k.name) ? ` (${conditionPenalty(k.name)} on affected tasks)` : ""}:</b> {k.text}</li>
      {/each}
    </ul>
  {/if}
  <small class="hint">The effects above are the rule text (F20A). Penalties are offered on the roll buttons as a tick for the GM to allow; stamina and stress effects are applied at the table.</small>
</fieldset>

<style>
  .conditions { display: flex; flex-wrap: wrap; gap: 6px 14px; align-items: center; border: 1px solid var(--rule, #888); padding: 6px 10px; }
  .conditions legend { font-weight: 700; padding: 0 4px; }
  .effects { flex-basis: 100%; margin: 0; padding-left: 18px; font-size: 0.9em; }
  .conditions label { display: inline-flex; gap: 4px; align-items: center; }
</style>
