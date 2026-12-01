<script lang="ts">
  /** Optional long-campaign aging review (F07A 2.3). A logged play edit: points move between attribute groups, the total never changes. */
  import { AGING_MAX_POINTS, AGING_MENTAL, AGING_MIN_AGE, AGING_PHYSICAL, AGING_YEARS, ATTRIBUTES, type Attribute } from "@blackbox/engines";
  import { optionalRuleValue } from "@blackbox/rules";
  import { effectiveAttributesOf, type Character } from "@blackbox/sheet-ui";
  import { characters } from "../lib/creator.svelte";

  let { c }: { c: Character } = $props();
  let date = $state("");
  let from = $state<Attribute>("STR");
  let to = $state<Attribute>("INT");
  let points = $state(1);
  let note = $state("");
  let age = $state(false);
  let errors = $state<string[]>([]);
  const on = $derived(optionalRuleValue(c.campaignRules, "aging-review") === "on");
  const attrs = $derived(effectiveAttributesOf(c));
  function log() {
    errors = characters.logAgingReview(c.id, { date, from, to, points, note, ageConfirmed: age });
    if (!errors.length) { note = ""; age = false; }
  }
</script>

{#if on}
  <section class="aging" data-testid="aging-panel">
    <h3>Aging review (optional)</h3>
    <p class="hint">Once for every {AGING_YEARS} full in-world years, a character aged {AGING_MIN_AGE} or older may move up to {AGING_MAX_POINTS} attribute points between STR, CON or DEX and INT, PER, WIL or PRE, either way. The total never changes. It is saved in the history with your note.</p>
    <div class="row">
      <label>In-world date<input data-testid="aging-date" placeholder="YYYY-MM-DD" bind:value={date} /></label>
      <label>From<select data-testid="aging-from" bind:value={from}>{#each ATTRIBUTES as a (a)}<option value={a}>{a} ({attrs[a]})</option>{/each}</select></label>
      <label>To<select data-testid="aging-to" bind:value={to}>{#each ATTRIBUTES as a (a)}<option value={a}>{a} ({attrs[a]})</option>{/each}</select></label>
      <label>Points<input type="number" min="1" max={AGING_MAX_POINTS} data-testid="aging-points" bind:value={points} /></label>
    </div>
    <label class="check"><input type="checkbox" data-testid="aging-age" bind:checked={age} /> The character is aged {AGING_MIN_AGE} or older</label>
    <label>Note<input data-testid="aging-note" placeholder="Required" bind:value={note} /></label>
    <button type="button" class="primary" data-testid="aging-log" onclick={log}>Log aging review</button>
    {#if errors.length}<ul class="issues" data-testid="aging-errors">{#each errors as m (m)}<li>{m}</li>{/each}</ul>{/if}
    {#if c.agingReviews.length}
      <ul data-testid="aging-list">{#each c.agingReviews as r (r.id)}<li>{r.date}: {r.points} from {r.from} to {r.to}. {r.note}</li>{/each}</ul>
    {/if}
    <small class="hint">Groups: {AGING_PHYSICAL.join(", ")} and {AGING_MENTAL.join(", ")}.</small>
  </section>
{/if}

<style>
  .aging { display: grid; gap: var(--space-2); border: 1px solid var(--rule); padding: var(--space-3); }
  .aging h3 { margin: 0; }
  .row { display: flex; flex-wrap: wrap; gap: var(--space-2); }
  label { display: grid; gap: 2px; font-size: var(--text-sm); }
  .check { display: flex; gap: 6px; align-items: center; }
  .issues { margin: 0; padding-left: 18px; color: var(--accent-text); font-size: var(--text-sm); }
  input, select { padding: 6px; font: inherit; }
</style>
