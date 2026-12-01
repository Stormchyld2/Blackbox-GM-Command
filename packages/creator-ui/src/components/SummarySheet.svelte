<script lang="ts">
  /** Live summary laid out in the order of the printed sheet: identity, attributes, derived statistics. */
  import { ATTRIBUTES, COMPETENCY_BUDGET, CREATION, SETTING_NAMES, SKILL_RULES, attributeTotal, competencyLines, competencyTotals, derive, initiativeModifier, occupationById } from "@blackbox/engines";
  import { currentSkillLines, effectiveAttributesOf, type Character } from "@blackbox/sheet-ui";

  const imText = (n: number) => { const m = initiativeModifier(n); return m > 0 ? `+${m}` : `${m}`; };

  let { c }: { c: Character } = $props();
  const attrs = $derived(effectiveAttributesOf(c));
  const stats = $derived(derive(attrs));
  const total = $derived(attributeTotal(c.attributes));
  const skills = $derived(currentSkillLines(c));
  const topSkills = $derived(skills.filter((l) => l.occupational + l.personal > 0).sort((a, b) => b.total - a.total).slice(0, 6));
  const occSpent = $derived(skills.reduce((n, l) => n + l.occupational, 0));
  const perSpent = $derived(skills.reduce((n, l) => n + l.personal, 0));
  const comps = $derived(competencyLines({ grants: occupationById(c.occupationId)?.grants ?? [], excluded: c.excluded, personal: c.competencies }));
  const compTotals = $derived(competencyTotals(comps));
</script>

<section class="sheet" data-testid="summary">
  <dl class="id">
    <div><dt>Name</dt><dd>{c.name || "—"}</dd></div>
    <div><dt>Setting</dt><dd data-testid="sum-setting">{SETTING_NAMES[c.setting]}</dd></div>
    <div><dt>Occupation</dt><dd data-testid="sum-occupation">{c.occupation || "—"}</dd></div>
  </dl>
  <h3>Attributes <small class:bad={total !== CREATION.total}>{total}/{CREATION.total}</small></h3>
  <div class="attrs">
    {#each ATTRIBUTES as a (a)}<div><span>{a}</span><strong data-testid="sum-{a}">{attrs[a]}</strong></div>{/each}
  </div>
  <h3>Derived</h3>
  <dl class="derived">
    <div><dt>Health</dt><dd data-testid="sum-health">{stats.health}</dd></div>
    <div><dt>Stamina</dt><dd>{stats.stamina}</dd></div>
    <div><dt>Initiative</dt><dd>{stats.initiative} <small data-testid="sum-initiative-mod">(D20 {imText(stats.initiative)})</small></dd></div>
  </dl>
  <h3>Skills <small data-testid="sum-skill-points">{occSpent}/{SKILL_RULES.occupationalTotal} occ · {perSpent}/{SKILL_RULES.personalPool} pers</small></h3>
  {#if topSkills.length}
    <ul class="mini" data-testid="sum-skills">{#each topSkills as l (l.skill.name)}<li><span>{l.skill.name}</span><strong>{l.total}</strong></li>{/each}</ul>
  {:else}<p class="stamp">No skill points yet.</p>{/if}
  <h3>Competencies <small data-testid="sum-comp-points">{compTotals.spent}/{COMPETENCY_BUDGET[c.setting]} · CDR {compTotals.cdr}</small></h3>
  {#if comps.length}
    <ul class="mini" data-testid="sum-comps">{#each comps as l (l.id)}<li><span>{l.competency?.name ?? l.id}</span><strong>{["", "I", "II", "III", "IV", "V"][l.level]}</strong></li>{/each}</ul>
  {:else}<p class="stamp">None yet.</p>{/if}
  <p class="stamp" data-testid="sum-version">Saved on this device · version {c.version}</p>
</section>

<style>
  .sheet { border: 1px solid var(--rule); border-radius: var(--radius-l, 12px); box-shadow: 0 1px 2px rgb(0 0 0 / 0.35), 0 6px 18px rgb(0 0 0 / 0.18); padding: var(--space-4); background: var(--paper-raised); display: grid; gap: var(--space-2); }
  dl { margin: 0; display: grid; gap: 4px; }
  dt { font-size: 10px; text-transform: uppercase; letter-spacing: 0.12em; color: var(--ink-muted); }
  dd { margin: 0; font-weight: 600; border-bottom: 1px solid var(--rule); min-height: 1.3em; }
  h3 { margin: var(--space-2) 0 0; font-size: var(--text-sm); text-transform: uppercase; letter-spacing: 0.12em; border-bottom: 2px solid var(--ink); }
  h3 small { font-weight: 500; letter-spacing: 0; }
  h3 small.bad { color: var(--accent-text); font-weight: 700; }
  .attrs { display: grid; grid-template-columns: repeat(7, 1fr); text-align: center; border: 1px solid var(--rule); }
  .attrs div { display: grid; padding: 4px 0; border-right: 1px solid var(--rule-soft); }
  .attrs span { font-size: 10px; font-weight: 800; letter-spacing: 0.08em; }
  .derived { grid-template-columns: repeat(3, 1fr); gap: 8px; }
  .mini { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; font-size: var(--text-sm); }
  .mini li { display: flex; justify-content: space-between; border-bottom: 1px dotted var(--rule); }
  .stamp { margin: 0; font-size: 11px; color: var(--ink-muted); }
</style>
