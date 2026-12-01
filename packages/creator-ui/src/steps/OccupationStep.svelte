<script lang="ts">
  import { ATTRIBUTES, CREATION, OCCUPATIONS, PRIMARY_BUDGET, SETTING_NAMES, SKILL_RULES, applyOccupation, occupationById, quickStartPoints, secondaryRemaining } from "@blackbox/engines";
  import { characters, wizard } from "../lib/creator.svelte";
  import { pickIndex, rollContext, type RollFill } from "../lib/rollContext.svelte";

  const c = $derived(characters.selected);
  let text = $state("");
  let family = $state("");
  const inSetting = $derived(OCCUPATIONS.filter((o) => o.setting === c?.setting));
  const families = $derived([...new Set(inSetting.map((o) => o.family))].sort());
  const matches = $derived([...inSetting].sort((a, b) => a.name.localeCompare(b.name)).filter((o) => (!family || o.family === family) && (!text || `${o.name} ${o.family}`.toLowerCase().includes(text.toLowerCase()))));
  const shown = $derived(matches);
  const occ = $derived(c ? occupationById(c.occupationId) : undefined);
  const secondary = $derived(secondaryRemaining(c?.skills ?? {}));

  function choose(id: string) {
    const o = occupationById(id);
    if (c && o) characters.setOccupation(c.id, o.id, o.name, applyOccupation(c.skills, o), o.setting);
  }

  const untouched = $derived(c ? ATTRIBUTES.every((a) => c.attributes[a] === CREATION.start) : false);

  /**
   * Quick start: with an occupation chosen, spread the attribute total evenly (a legal, neutral
   * default, never a rule) unless attributes were already set by hand, place the personal skill
   * points and competency points still unspent from the occupation's profile (see quickStartPoints),
   * and open the Review step. Nothing the player already set is removed.
   */
  function quickStart() {
    if (!c || !occ) return;
    const attributes = untouched ? (Object.fromEntries(ATTRIBUTES.map((a) => [a, CREATION.total / ATTRIBUTES.length])) as typeof c.attributes) : c.attributes;
    const placed = quickStartPoints({ occupation: occ, setting: c.setting, attributes, skills: c.skills, competencies: c.competencies, excluded: c.excluded });
    characters.edit(c.id, { attributes, skills: placed.skills, competencies: placed.competencies });
    wizard.go("review");
  }

  // A D100 may pick among the occupations currently listed: a convenience, not a rule. Points do not change beyond the usual occupation allocation.
  $effect(() => {
    const fill: RollFill = {
      label: "random occupation",
      apply(total) {
        const list = matches;
        const ch = characters.selected;
        if (!ch || !list.length) return () => {};
        const before = { occupationId: ch.occupationId, occupation: ch.occupation, skills: ch.skills, setting: ch.setting, excluded: ch.excluded, omitted: ch.omitted };
        choose(list[pickIndex(total, list.length)].id);
        return () => characters.edit(ch.id, before);
      },
    };
    rollContext.set(fill);
    return () => rollContext.clear(fill);
  });
</script>

{#if c}
  <div class="filters">
    <input aria-label="Find occupation" placeholder="Find an occupation…" data-testid="occ-find" bind:value={text} />
    <select aria-label="Family" bind:value={family}>
      <option value="">All families</option>
      {#each families as f (f)}<option value={f}>{f}</option>{/each}
    </select>
  </div>
  <p class="hint" data-testid="occ-count">{SETTING_NAMES[c.setting]}: {matches.length} occupation{matches.length === 1 ? "" : "s"}{text || family ? ` matching your filter, out of ${inSetting.length}` : ", all listed (scroll, or type to narrow)"}.</p>
  <ul class="list" data-testid="occ-list">
    {#each shown as o (o.id)}
      <li>
        <button type="button" data-testid="occ-{o.id}" aria-pressed={c.occupationId === o.id} onclick={() => choose(o.id)}>
          <strong>{o.name}</strong><small>{o.family}</small>
        </button>
      </li>
    {/each}
  </ul>
  {#if occ}
    <p class="chosen" data-testid="occ-chosen">
      <strong>{occ.name}</strong>:
      {#if occ.primary.length}primary allocation {occ.primary.map(([sk, p]) => `${sk} +${p}`).join(", ")} = {PRIMARY_BUDGET[occ.setting]} of {SKILL_RULES.occupationalTotal} occupational points.
        {#if secondary > 0}{secondary} remain for documented secondary backgrounds.{/if}
      {:else}custom background: choose five distinct skills from prior experience.{/if}
    </p>
    <p class="quick no-print">
      <button type="button" class="primary" data-testid="quick-start" onclick={quickStart}>Quick start with {occ.name}</button>
      <small>{untouched ? `Sets every attribute to ${CREATION.total / ATTRIBUTES.length} (an even spread of the ${CREATION.total}), then` : "Keeps your attributes, then"} places your unspent personal skill points (the occupation's skills first, then breadth) and competency points (general competencies that fit the occupation, prerequisites met), keeps the occupation's grants and kit, and opens Review. Nothing you already set is removed; change anything from the step list.</small>
    </p>
  {/if}
{/if}

<style>
  .quick { display: grid; gap: 4px; justify-items: start; }
  .quick small { color: var(--ink-muted); }
  .filters { display: flex; gap: var(--space-2); flex-wrap: wrap; }
  .filters input { flex: 1; min-width: 180px; }
  input, select { padding: 8px; font: inherit; border: 1px solid var(--rule); background: var(--paper); color: var(--ink); }
  .hint { margin: 0; color: var(--ink-muted); font-size: var(--text-sm); }
  .list { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 6px; max-height: 340px; overflow: auto; }
  .list button { width: 100%; display: grid; text-align: left; padding: 8px; border: 1px solid var(--rule); background: var(--paper); color: var(--ink); font: inherit; }
  .list button[aria-pressed="true"] { border-color: var(--ink); background: var(--accent-soft); }
  .list small { color: var(--ink-muted); }
  .chosen { margin: 0; padding: 10px; border-left: 4px solid var(--accent); background: var(--paper); font-size: var(--text-sm); }
</style>
