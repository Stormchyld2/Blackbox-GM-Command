<script lang="ts">
  /** Live summary laid out in the order of the printed sheet: identity, attributes, derived statistics. */
  import { ATTRIBUTES, CREATION, SETTING_NAMES, attributeTotal, derive } from "@blackbox/engines";
  import type { Character } from "@blackbox/sheet-ui";

  let { c }: { c: Character } = $props();
  const stats = $derived(derive(c.attributes));
  const total = $derived(attributeTotal(c.attributes));
</script>

<section class="sheet" data-testid="summary">
  <dl class="id">
    <div><dt>Name</dt><dd>{c.name || "—"}</dd></div>
    <div><dt>Setting</dt><dd data-testid="sum-setting">{SETTING_NAMES[c.setting]}</dd></div>
    <div><dt>Occupation</dt><dd data-testid="sum-occupation">{c.occupation || "—"}</dd></div>
  </dl>
  <h3>Attributes <small class:bad={total !== CREATION.total}>{total}/{CREATION.total}</small></h3>
  <div class="attrs">
    {#each ATTRIBUTES as a (a)}<div><span>{a}</span><strong data-testid="sum-{a}">{c.attributes[a]}</strong></div>{/each}
  </div>
  <h3>Derived</h3>
  <dl class="derived">
    <div><dt>Health</dt><dd data-testid="sum-health">{stats.health}</dd></div>
    <div><dt>Stamina</dt><dd>{stats.stamina}</dd></div>
    <div><dt>Initiative</dt><dd>{stats.initiative}</dd></div>
  </dl>
  <p class="stamp" data-testid="sum-version">Saved on this device · version {c.version}</p>
</section>

<style>
  .sheet { border: 2px solid var(--ink); padding: var(--space-3); background: var(--paper-raised); display: grid; gap: var(--space-2); }
  dl { margin: 0; display: grid; gap: 4px; }
  dt { font-size: 10px; text-transform: uppercase; letter-spacing: 0.12em; color: var(--ink-muted); }
  dd { margin: 0; font-weight: 600; border-bottom: 1px solid var(--rule); min-height: 1.3em; }
  h3 { margin: var(--space-2) 0 0; font-size: var(--text-sm); text-transform: uppercase; letter-spacing: 0.12em; border-bottom: 2px solid var(--ink); }
  h3 small { font-weight: 500; letter-spacing: 0; }
  h3 small.bad { color: var(--accent); font-weight: 700; }
  .attrs { display: grid; grid-template-columns: repeat(7, 1fr); text-align: center; border: 1px solid var(--rule); }
  .attrs div { display: grid; padding: 4px 0; border-right: 1px solid var(--rule-soft); }
  .attrs span { font-size: 10px; font-weight: 800; letter-spacing: 0.08em; }
  .derived { grid-template-columns: repeat(3, 1fr); gap: 8px; }
  .stamp { margin: 0; font-size: 11px; color: var(--ink-muted); }
</style>
