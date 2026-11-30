<script lang="ts">
  /** Roll a D100 check from this character's own numbers (R01 to R06), using the tray. */
  import { DIFFICULTY, OUTCOME_LABELS, competencyBonus, finalTarget, resolveD100, skillLines, competencyLines, occupationById, type DifficultyId } from "@blackbox/engines";
  import { diceTray } from "@blackbox/dice-tray";
  import type { Character } from "@blackbox/sheet-ui";

  let { c }: { c: Character } = $props();
  const lines = $derived(skillLines(c.attributes, c.skills));
  const comps = $derived(competencyLines({ grants: occupationById(c.occupationId)?.grants ?? [], excluded: c.excluded, personal: c.competencies }));
  let skill = $state("");
  let competency = $state("");
  let difficulty = $state<DifficultyId>("standard");
  let situational = $state(0);

  const chosen = $derived(lines.find((l) => l.skill.name === skill));
  // Highest applicable competency bonus only, never added together.
  const bonus = $derived(competency ? competencyBonus(comps.find((l) => l.id === competency)?.level ?? 0) : 0);
  const target = $derived(chosen ? finalTarget({ base: chosen.total + bonus, difficulty, situational }) : null);
  let rolled = $state<number | null>(null);
  const outcome = $derived(rolled !== null && target !== null ? resolveD100(rolled, target) : null);

  async function roll() {
    await diceTray.quickRoll("d100");
    await new Promise((r) => setTimeout(r, 0));
    const latest = diceTray.history.latest;
    if (latest && latest.dice.length === 1 && latest.dice[0].type === "d100") rolled = latest.natural;
  }
</script>

<section class="check no-print" data-testid="check-panel">
  <h3>Roll a check</h3>
  <div class="row">
    <label>Skill
      <select data-testid="check-skill" bind:value={skill}>
        <option value="">Choose…</option>
        {#each lines as l (l.skill.name)}<option value={l.skill.name}>{l.skill.name} ({l.total})</option>{/each}
      </select>
    </label>
    <label>Competency
      <select data-testid="check-competency" bind:value={competency}>
        <option value="">None</option>
        {#each comps as l (l.id)}<option value={l.id}>{l.competency?.name ?? l.id} (+{l.bonus})</option>{/each}
      </select>
    </label>
    <label>Difficulty
      <select data-testid="check-difficulty" bind:value={difficulty}>
        {#each DIFFICULTY as d (d.id)}<option value={d.id}>{d.label} ({d.modifier >= 0 ? "+" : ""}{d.modifier})</option>{/each}
      </select>
    </label>
    <label>Situational<input type="number" data-testid="check-situational" bind:value={situational} /></label>
  </div>
  <div class="row">
    <button type="button" class="primary" data-testid="check-roll" disabled={target === null} onclick={roll}>Roll D100</button>
    <span data-testid="check-target">{target === null ? "Choose a skill." : `Target ${target} (1–99).`}</span>
    {#if outcome && rolled !== null}<strong data-testid="check-outcome">Rolled {rolled}: {OUTCOME_LABELS[outcome]}</strong>{/if}
  </div>
</section>

<style>
  .check { display: grid; gap: var(--space-2); padding: var(--space-3); border: 1px solid var(--rule); background: var(--paper); }
  h3 { margin: 0; font-size: var(--text-sm); text-transform: uppercase; letter-spacing: 0.12em; }
  .row { display: flex; gap: var(--space-2); flex-wrap: wrap; align-items: end; }
  label { display: grid; gap: 2px; font-size: var(--text-sm); color: var(--ink-muted); }
  select, input { padding: 6px; font: inherit; border: 1px solid var(--rule); background: var(--paper-raised); color: var(--ink); }
  input[type="number"] { width: 80px; }
</style>
