<script lang="ts">
  /** Optional rule switches for the campaign file (F28 and the optional modules). A default campaign lists nothing. */
  import { OPTIONAL_RULES, optionalRuleValue } from "@blackbox/rules";
  import { campaign } from "../lib/campaign.svelte";

  const switches = $derived(campaign.value.optionalRuleSwitches);
  function set(id: string, choice: string, def: string) {
    const next = { ...campaign.value.optionalRuleSwitches };
    if (choice === def) delete next[id];
    else next[id] = choice;
    campaign.update({ optionalRuleSwitches: next });
  }
</script>

<details class="rules" data-testid="campaign-rules-card">
  <summary>Campaign rules (optional rules switches)</summary>
  <p class="hint">Defaults are the standard game. Only what you change is shared in the campaign file. Lethality turns Resolve and lingering injuries on at its Forgiving and Unforgiving settings unless you set them here.</p>
  {#each OPTIONAL_RULES as r (r.id)}
    <label title={r.effect}>{r.name}
      <select data-testid="rule-{r.id}" value={optionalRuleValue(switches, r.id)} onchange={(e) => set(r.id, e.currentTarget.value, r.default)}>
        {#each r.choices as ch (ch.id)}<option value={ch.id}>{ch.label}{ch.id === r.default ? " (default)" : ""}</option>{/each}
      </select>
    </label>
  {/each}
</details>

<style>
  .rules { border: 1px solid var(--border, #444); border-radius: 6px; padding: 8px 12px; }
  .rules summary { cursor: pointer; font-weight: 600; }
  .rules label { display: grid; grid-template-columns: minmax(180px, 1fr) minmax(160px, 1fr); gap: 8px; align-items: center; margin-top: 6px; }
  .hint { margin: 6px 0 0; opacity: 0.8; font-size: 0.9em; }
</style>
