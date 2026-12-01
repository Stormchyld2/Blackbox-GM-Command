<script lang="ts">
  import { SKILL_RULES, occupationById, secondaryRemaining, skillLines } from "@blackbox/engines";
  import { characters } from "../lib/creator.svelte";
  import { cardLabels } from "../lib/cards";
  import { clampSkill } from "../lib/limits";

  const c = $derived(characters.selected);
  const lines = $derived(c ? skillLines(c.attributes, c.skills) : []);
  const occSpent = $derived(lines.reduce((n, l) => n + l.occupational, 0));
  const perSpent = $derived(lines.reduce((n, l) => n + l.personal, 0));
  const occ = $derived(c ? occupationById(c.occupationId) : undefined);
  const secondary = $derived(secondaryRemaining(c?.skills ?? {}));
  const n = (e: Event) => (e.currentTarget as HTMLInputElement).valueAsNumber;
</script>

{#if c}
  <p class="budget" data-testid="skill-budget">
    Occupational <strong class:bad={occSpent !== SKILL_RULES.occupationalTotal}>{occSpent}/{SKILL_RULES.occupationalTotal}</strong>
    · Personal <strong class:bad={perSpent !== SKILL_RULES.personalPool}>{perSpent}/{SKILL_RULES.personalPool}</strong>
  </p>
  {#if occ && occ.primary.length}
    <p class="note" data-testid="skill-suggest">{occ.name} suggests {occ.primary.map(([sk, p]) => `${sk} +${p}`).join(", ")}, already filled in.
      {#if secondary > 0}{secondary} occupational points are still free for documented secondary backgrounds.{/if}</p>
  {/if}
  <div class="scroll">
    <table class="skills cards" use:cardLabels>
      <thead><tr><th>Skill</th><th>Attr</th><th class="r">Base</th><th class="r">Occ.</th><th class="r">Pers.</th><th class="r">Total</th></tr></thead>
      <tbody>
        {#each lines as l (l.skill.name)}
          <tr>
            <td>{l.skill.name}</td><td>{l.skill.attribute}</td><td class="r">{l.base}</td>
            <td class="r"><input type="number" min="0" aria-label="{l.skill.name} occupational" value={l.occupational} oninput={(e) => { const typed = n(e); if (Number.isNaN(typed)) return; const v = clampSkill(c, l.skill.name, "occupational", typed); characters.setSkill(c.id, l.skill.name, "occupational", v); if (v !== typed) e.currentTarget.value = String(v); }} onchange={(e) => { const v = clampSkill(c, l.skill.name, "occupational", n(e)); characters.setSkill(c.id, l.skill.name, "occupational", v); e.currentTarget.value = String(v); }} /></td>
            <td class="r"><input type="number" min="0" aria-label="{l.skill.name} personal" value={l.personal} oninput={(e) => { const typed = n(e); if (Number.isNaN(typed)) return; const v = clampSkill(c, l.skill.name, "personal", typed); characters.setSkill(c.id, l.skill.name, "personal", v); if (v !== typed) e.currentTarget.value = String(v); }} onchange={(e) => { const v = clampSkill(c, l.skill.name, "personal", n(e)); characters.setSkill(c.id, l.skill.name, "personal", v); e.currentTarget.value = String(v); }} /></td>
            <td class="r"><strong data-testid="skill-{l.skill.name}">{l.total}</strong></td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
{/if}

<style>
  .budget { margin: 0; }
  .bad { color: var(--accent-text); }
  .note { margin: 0; padding: 8px 10px; border-left: 4px solid var(--accent); background: var(--paper); font-size: var(--text-sm); }
  .scroll { overflow-x: auto; }
  .skills { width: 100%; border-collapse: collapse; font-size: var(--text-sm); }
  .skills th, .skills td { padding: 4px 6px; border-bottom: 1px solid var(--rule-soft); text-align: left; }
  .skills .r { text-align: right; }
  .skills input { width: 60px; text-align: right; padding: 4px; border: 1px solid var(--rule); background: var(--paper); color: var(--ink); font: inherit; }
</style>
