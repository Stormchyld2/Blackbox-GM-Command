<script lang="ts">
  import { AGE_BANDS, ATTRIBUTES, CREATION, DERIVED_FORMULAS, MIN_START_AGE, attributeTotal, bandFor, bandLabel, derive, validateAge, type Attribute } from "@blackbox/engines";
  import { characters } from "../lib/creator.svelte";
  import { clampAttribute } from "../lib/limits";

  const c = $derived(characters.selected);
  const total = $derived(c ? attributeTotal(c.attributes) : 0);
  const stats = $derived(c ? derive(c.attributes) : undefined);
  const band = $derived(c ? bandFor(c.startingAge) : undefined);
  const ageFindings = $derived(c ? validateAge(c.startingAge, c.ageTrade) : []);
  let from = $state<Attribute>("STR");
  let to = $state<Attribute>("INT");
  let points = $state(5);
  let tradeErrors = $state<string[]>([]);
  // Offer only the directions the band allows.
  $effect(() => {
    if (band?.from.length) {
      if (!band.from.includes(from)) from = band.from[0];
      if (!band.to.includes(to)) to = band.to[0];
      if (points > band.points) points = band.points;
    }
  });
  const takeTrade = () => { if (c) tradeErrors = characters.setAgeTrade(c.id, { from, to, points }); };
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
        <input type="number" min={CREATION.min} max={CREATION.max} data-testid="attr-{a}" value={c.attributes[a]} oninput={(e) => { const typed = n(e); if (Number.isNaN(typed)) return; const v = clampAttribute(c.attributes, a, typed, false); characters.setAttribute(c.id, a, v); if (v !== typed) e.currentTarget.value = String(v); }} onchange={(e) => { const v = clampAttribute(c.attributes, a, n(e), true); characters.setAttribute(c.id, a, v); e.currentTarget.value = String(v); }} />
      </label>
    {/each}
  </div>
  <fieldset class="age" data-testid="age-box">
    <legend>Starting age and age trade (F07A 2.4)</legend>
    <label>Starting age <input type="number" min={MIN_START_AGE} data-testid="age-input" value={c.startingAge || ""} oninput={(e) => characters.setStartingAge(c.id, n(e))} /></label>
    {#if !c.startingAge}
      <p class="hint">Optional. Bands: {AGE_BANDS.map(bandLabel).join(", ")}. {MIN_START_AGE} to 29 may move up to 5 points into STR, CON or DEX; 50 and over may move up to 5 points into INT, PER, WIL or PRE and take one personal skill to 25; 30 to 49 has no trade.</p>
    {:else if band && !band.from.length}
      <p class="hint" data-testid="age-band">Ages {bandLabel(band)}: no age trade. This is the baseline.</p>
    {:else if band}
      <p class="hint" data-testid="age-band">Ages {bandLabel(band)}: move up to {band.points} points from {band.from.join(", ")} into {band.to.join(", ")}.{band.skillCap ? ` One personal skill may take up to ${band.skillCap}.` : ""} The total stays {CREATION.total}.</p>
      {#if c.ageTrade}
        <p data-testid="age-trade">Taken: {c.ageTrade.points} points from {c.ageTrade.from} into {c.ageTrade.to}. <button type="button" class="plain" data-testid="age-clear" onclick={() => (tradeErrors = characters.clearAgeTrade(c.id))}>Take it back</button></p>
      {:else}
        <div class="trade">
          <label>From <select data-testid="age-from" bind:value={from}>{#each ATTRIBUTES as a (a)}<option value={a}>{a}</option>{/each}</select></label>
          <label>Into <select data-testid="age-to" bind:value={to}>{#each ATTRIBUTES as a (a)}<option value={a}>{a}</option>{/each}</select></label>
          <label>Points <input type="number" min="1" max={band.points} data-testid="age-points" bind:value={points} /></label>
          <button type="button" class="primary" data-testid="age-take" onclick={takeTrade}>Take the trade</button>
        </div>
      {/if}
    {/if}
    {#each [...ageFindings.map((f) => f.message), ...tradeErrors] as m (m)}<p class="bad" data-testid="age-error">{m}</p>{/each}
  </fieldset>
  <div class="derived" data-testid="derived">
    {#each [["health", "Health"], ["stamina", "Stamina"], ["initiative", "Initiative"]] as const as [k, label] (k)}
      <div class="stat" title={DERIVED_FORMULAS[k]}><strong data-testid="derived-{k}">{stats[k]}</strong><span>{label}</span><small>{DERIVED_FORMULAS[k]}</small></div>
    {/each}
  </div>
{/if}

<style>
  .budget { margin: 0; font-weight: 600; }
  .budget.bad { color: var(--accent-text); }
  .attrs { display: grid; grid-template-columns: repeat(auto-fill, minmax(90px, 1fr)); gap: var(--space-2); }
  .attr { display: grid; gap: 2px; text-align: center; }
  .attr span { font-weight: 800; letter-spacing: 0.1em; }
  .attr input { padding: 8px; font: inherit; font-size: 1.2rem; text-align: center; border: 1px solid var(--ink); background: var(--paper); color: var(--ink); }
  .derived { display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: var(--space-2); }
  .stat { display: grid; padding: 8px; border: 1px solid var(--rule); }
  .stat strong { font-size: 1.4rem; }
  .stat small { color: var(--ink-muted); font-size: 10px; }
  .age { border: 1px solid var(--rule); padding: var(--space-2); display: grid; gap: var(--space-2); }
  .age input[type="number"], .age select { padding: 6px; font: inherit; border: 1px solid var(--ink); background: var(--paper); color: var(--ink); width: 6em; }
  .trade { display: flex; gap: var(--space-2); align-items: end; flex-wrap: wrap; }
  .hint { margin: 0; font-size: var(--text-sm); }
  .bad { color: var(--accent-text); margin: 0; }
</style>
