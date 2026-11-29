<script lang="ts">
  /**
   * D100 check helper (R01–R03, R06): base + difficulty + distinct modifiers +
   * helpers, clamped to 1–99, with the roll range for every outcome. Enter a
   * physical or tray roll to read its outcome. It only calculates; the GM
   * still decides whether a roll is needed and what follows.
   */
  import { DIFFICULTY, OUTCOME_LABELS, finalTarget, outcomeBands, resolveD100, type DifficultyId } from "@blackbox/engines";

  let base = $state(50);
  let difficulty = $state<DifficultyId>("standard");
  let situational = $state(0);
  let helpers = $state(0);
  let roll = $state<number | null>(null);

  const safe = (n: number | null) => (typeof n === "number" && Number.isFinite(n) ? n : 0);
  const target = $derived(finalTarget({ base: safe(base), difficulty, situational: safe(situational), helpers }));
  const bands = $derived(outcomeBands(target));
  const validRoll = $derived(typeof roll === "number" && Number.isInteger(roll) && roll >= 1 && roll <= 100);
  const outcome = $derived(validRoll ? resolveD100(roll as number, target) : null);
</script>

<form class="calc" onsubmit={(e) => e.preventDefault()} aria-label="D100 check">
  <div class="calc__grid">
    <label>
      <span>Skill or attribute</span>
      <input type="number" min="0" max="200" bind:value={base} data-testid="calc-base" />
    </label>
    <label>
      <span>Difficulty</span>
      <select bind:value={difficulty} data-testid="calc-difficulty">
        {#each DIFFICULTY as step (step.id)}
          <option value={step.id}>{step.label} ({step.modifier > 0 ? "+" : step.modifier < 0 ? "−" : ""}{Math.abs(step.modifier)})</option>
        {/each}
      </select>
    </label>
    <label>
      <span>Other modifiers</span>
      <input type="number" min="-100" max="100" step="5" bind:value={situational} data-testid="calc-situational" />
    </label>
    <label>
      <span>Helpers (max 2)</span>
      <select bind:value={helpers} data-testid="calc-helpers">
        <option value={0}>None</option>
        <option value={1}>One (+5)</option>
        <option value={2}>Two (+10)</option>
      </select>
    </label>
  </div>

  <div class="calc__target">
    <span>Final target</span>
    <output data-testid="calc-target">{target}</output>
  </div>

  <table class="calc__bands">
    <caption class="sr-only">Roll ranges at target {target}</caption>
    <tbody>
      {#each bands as band (band.outcome)}
        <tr class:hit={outcome === band.outcome} class:empty={!band.range}>
          <th scope="row">{OUTCOME_LABELS[band.outcome]}</th>
          <td>
            {#if band.range}
              {band.range[0] === band.range[1]
                ? String(band.range[0]).padStart(2, "0")
                : `${String(band.range[0]).padStart(2, "0")}–${band.range[1]}`}
            {:else}—{/if}
          </td>
        </tr>
      {/each}
    </tbody>
  </table>

  <label class="calc__roll">
    <span>D100 rolled</span>
    <input type="number" min="1" max="100" placeholder="1–100" bind:value={roll} data-testid="calc-roll" />
  </label>
  <p class="calc__outcome" aria-live="polite" data-testid="calc-outcome">
    {#if outcome}
      <strong class:critical={outcome === "critical-failure"}>{OUTCOME_LABELS[outcome]}</strong>
    {:else if roll !== null && roll !== undefined && !validRoll}
      Enter a roll from 1 to 100.
    {/if}
  </p>
  <p class="calc__help">Natural 01 is always a critical success and 100 a critical failure. Opposed actions compare outcome first, then margin.</p>
</form>

<style>
  .calc {
    display: grid;
    gap: var(--space-3);
  }
  .calc__grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--space-2) var(--space-3);
  }
  label {
    display: grid;
    gap: 3px;
  }
  label > span {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }
  input,
  select {
    width: 100%;
    min-height: 34px;
    padding: 4px 8px;
    border: 1px solid var(--color-line);
    border-radius: var(--radius-s);
    background: var(--color-bg);
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-sm);
  }
  .calc__target {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--color-line);
    border-radius: var(--radius-s);
    background: var(--color-bg);
  }
  .calc__target span {
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
  output {
    font-size: 1.5rem;
    font-weight: 700;
  }
  .calc__bands {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--text-sm);
  }
  .calc__bands th,
  .calc__bands td {
    padding: 4px 8px;
    border-bottom: 1px solid var(--color-line-soft);
    text-align: left;
  }
  .calc__bands th {
    font-weight: 500;
  }
  .calc__bands td {
    text-align: right;
    white-space: nowrap;
  }
  .calc__bands tr.empty {
    color: var(--color-text-muted);
  }
  .calc__bands tr.hit {
    background: var(--accent-soft);
    box-shadow: inset 3px 0 0 var(--accent);
  }
  .calc__bands tr.hit th {
    font-weight: 700;
  }
  .calc__outcome {
    min-height: 1.4em;
    margin: 0;
    font-size: var(--text-base);
  }
  .critical {
    color: var(--color-critical);
  }
  .calc__help {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }
</style>
