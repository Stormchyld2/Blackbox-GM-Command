<script lang="ts">
  /** Digital character sheet: seven attributes, derived stats, 30 skills. Rules come from the verified data. */
  import { Plus, Printer, Trash2 } from "lucide-svelte";
  import {
    ATTRIBUTES, CREATION, DERIVED_FORMULAS, SKILL_RULES, attributeTotal, derive, skillLines, validateAttributes, validateSkills, type Derived,
  } from "@blackbox/engines";
  import { characters } from "../lib/characters.svelte";

  const c = $derived(characters.selected);
  const total = $derived(c ? attributeTotal(c.attributes) : 0);
  const stats = $derived(c ? derive(c.attributes) : undefined);
  const lines = $derived(c ? skillLines(c.attributes, c.skills) : []);
  const findings = $derived(c ? [...validateAttributes(c.attributes), ...validateSkills(lines)] : []);
  const occSpent = $derived(lines.reduce((n, l) => n + l.occupational, 0));
  const perSpent = $derived(lines.reduce((n, l) => n + l.personal, 0));

  const DERIVED: { key: keyof Derived; label: string; unit?: string }[] = [
    { key: "health", label: "Health" },
    { key: "stamina", label: "Stamina" },
    { key: "resilience", label: "Resilience" },
    { key: "initiative", label: "Initiative" },
    { key: "movementIndex", label: "Movement index" },
    { key: "walkPerRound", label: "Walk per round", unit: "m" },
    { key: "carryKg", label: "Reference carry", unit: "kg" },
    { key: "recovery", label: "Recovery index" },
  ];
  const n = (e: Event) => (e.currentTarget as HTMLInputElement).valueAsNumber;
</script>

<div class="ch" data-testid="characters-view">
  <aside class="ch__list" aria-label="Characters">
    <button type="button" class="primary" data-testid="character-add" onclick={() => characters.add()}><Plus size={16} aria-hidden="true" /> New character</button>
    <ul>
      {#each characters.list as ch (ch.id)}
        <li>
          <button type="button" class="ch__pick" aria-current={c?.id === ch.id ? "true" : undefined} onclick={() => (characters.selectedId = ch.id)}>
            {ch.name || "Unnamed"}<small>{ch.occupation || "No occupation"}</small>
          </button>
        </li>
      {/each}
    </ul>
  </aside>

  {#if c && stats}
    <section class="sheet" aria-label="Character sheet" data-testid="character-sheet">
      <header class="sheet__head">
        <div class="grid2">
          <label>Name<input data-testid="char-name" value={c.name} oninput={(e) => characters.edit(c.id, { name: e.currentTarget.value })} /></label>
          <label>Player<input value={c.player} oninput={(e) => characters.edit(c.id, { player: e.currentTarget.value })} /></label>
          <label>Occupation<input value={c.occupation} oninput={(e) => characters.edit(c.id, { occupation: e.currentTarget.value })} /></label>
          <label>Concept<input value={c.concept} oninput={(e) => characters.edit(c.id, { concept: e.currentTarget.value })} /></label>
        </div>
        <div class="sheet__actions no-print">
          <button type="button" onclick={() => window.print()}><Printer size={16} aria-hidden="true" /> Print</button>
          <button type="button" onclick={() => characters.remove(c.id)}><Trash2 size={16} aria-hidden="true" /> Delete</button>
        </div>
      </header>

      <h2>Attributes <small data-testid="attr-total" class:bad={total !== CREATION.total}>{total} / {CREATION.total}</small></h2>
      <p class="hint no-print">Start each at {CREATION.start}; {CREATION.distribute} points to distribute; each {CREATION.min}–{CREATION.max}; total exactly {CREATION.total}.</p>
      <div class="attrs">
        {#each ATTRIBUTES as a (a)}
          <label class="attr">
            <span>{a}</span>
            <input type="number" min={CREATION.min} max={CREATION.max} data-testid="attr-{a}" value={c.attributes[a]} oninput={(e) => characters.setAttribute(c.id, a, n(e))} />
          </label>
        {/each}
      </div>

      <h2>Derived statistics</h2>
      <div class="derived">
        {#each DERIVED as d (d.key)}
          <div class="stat" title={DERIVED_FORMULAS[d.key]}>
            <strong data-testid="derived-{d.key}">{stats[d.key]}{d.unit ? ` ${d.unit}` : ""}</strong>
            <span>{d.label}</span>
            <small>{DERIVED_FORMULAS[d.key]}</small>
          </div>
        {/each}
      </div>

      <h2>Skills <small>occupational {occSpent}/{SKILL_RULES.occupationalTotal} · personal {perSpent}/{SKILL_RULES.personalPool}</small></h2>
      <table class="skills">
        <thead><tr><th>Skill</th><th>Attr</th><th class="r">Base</th><th class="r">Occ.</th><th class="r">Pers.</th><th class="r">Total</th></tr></thead>
        <tbody>
          {#each lines as l (l.skill.name)}
            <tr>
              <td>{l.skill.name}</td><td>{l.skill.attribute}</td><td class="r">{l.base}</td>
              <td class="r"><input type="number" min="0" aria-label="{l.skill.name} occupational" value={l.occupational} oninput={(e) => characters.setSkill(c.id, l.skill.name, "occupational", n(e))} /></td>
              <td class="r"><input type="number" min="0" aria-label="{l.skill.name} personal" value={l.personal} oninput={(e) => characters.setSkill(c.id, l.skill.name, "personal", n(e))} /></td>
              <td class="r"><strong data-testid="skill-{l.skill.name}">{l.total}</strong></td>
            </tr>
          {/each}
        </tbody>
      </table>

      <h2>Checks</h2>
      <ul class="findings" data-testid="findings">
        {#each findings as f, i (i)}<li class={f.severity}>{f.message}</li>{:else}<li class="ok">Legal as far as these rules go.</li>{/each}
      </ul>

      <label class="block">Background<textarea rows="4" value={c.background} oninput={(e) => characters.edit(c.id, { background: e.currentTarget.value })}></textarea></label>
      <label class="block">Notes<textarea rows="4" value={c.notes} oninput={(e) => characters.edit(c.id, { notes: e.currentTarget.value })}></textarea></label>
      <p class="hint">Skill governing attributes are a working recommendation in the rules (DESIGN-NOTES). Competencies, occupations and equipment are not on the sheet yet.</p>
    </section>
  {:else}
    <p class="empty">No characters yet. Create one to start.</p>
  {/if}
</div>

<style>
  .ch { display: grid; grid-template-columns: 220px 1fr; gap: var(--space-4); padding: var(--space-4); align-items: start; }
  .ch__list { display: grid; gap: var(--space-2); }
  .ch__list ul { display: grid; gap: 4px; margin: 0; padding: 0; list-style: none; }
  .ch__pick { width: 100%; text-align: left; display: grid; padding: 8px; border: 1px solid var(--color-line); border-radius: var(--radius-s); background: var(--color-panel); color: var(--color-text); cursor: pointer; }
  .ch__pick[aria-current="true"] { border-color: var(--accent); background: var(--accent-soft); }
  .ch__pick small { color: var(--color-text-muted); }
  .sheet { display: grid; gap: var(--space-3); padding: var(--space-4); border: 1px solid var(--color-line); border-radius: var(--radius-m, 6px); background: var(--color-panel); min-width: 0; }
  .sheet__head { display: flex; gap: var(--space-3); justify-content: space-between; align-items: start; flex-wrap: wrap; }
  .grid2 { display: grid; grid-template-columns: repeat(2, minmax(160px, 1fr)); gap: var(--space-2); flex: 1; }
  label { display: grid; gap: 2px; font-size: var(--text-xs); color: var(--color-text-muted); }
  input, textarea { padding: 6px; border: 1px solid var(--color-line); border-radius: var(--radius-s); background: var(--color-bg); color: var(--color-text); font: inherit; }
  h2 { margin: var(--space-2) 0 0; font-size: var(--text-sm); text-transform: uppercase; letter-spacing: 0.1em; }
  h2 small { margin-left: 8px; font-weight: 500; letter-spacing: 0; text-transform: none; color: var(--color-text-muted); }
  h2 small.bad { color: var(--accent); font-weight: 700; }
  .hint, .empty { margin: 0; color: var(--color-text-muted); font-size: var(--text-xs); }
  .attrs { display: grid; grid-template-columns: repeat(7, minmax(60px, 1fr)); gap: var(--space-2); }
  .attr span { font-weight: 800; letter-spacing: 0.1em; color: var(--color-text); }
  .attr input { font-size: var(--text-lg, 1.1rem); text-align: center; }
  .derived { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: var(--space-2); }
  .stat { display: grid; padding: 8px; border: 1px solid var(--color-line); border-radius: var(--radius-s); }
  .stat strong { font-size: 1.4rem; }
  .stat small { color: var(--color-text-muted); font-size: 10px; }
  .skills { width: 100%; border-collapse: collapse; font-size: var(--text-sm); }
  .skills th, .skills td { padding: 3px 6px; border-bottom: 1px solid var(--color-line); text-align: left; }
  .skills .r { text-align: right; }
  .skills input { width: 56px; text-align: right; padding: 2px 4px; }
  .findings { margin: 0; padding-left: 18px; font-size: var(--text-sm); }
  .findings .error { color: var(--accent); }
  .findings .warning { color: var(--color-text-muted); }
  .sheet__actions { display: flex; gap: var(--space-2); }
  textarea { resize: vertical; }
  @media (max-width: 900px) { .ch { grid-template-columns: 1fr; } .attrs { grid-template-columns: repeat(4, 1fr); } }
</style>
