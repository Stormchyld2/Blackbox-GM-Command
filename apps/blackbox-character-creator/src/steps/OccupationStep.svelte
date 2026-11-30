<script lang="ts">
  import { OCCUPATIONS, PRIMARY_BUDGET, SETTING_NAMES, SKILL_RULES, applyOccupation, occupationById, secondaryRemaining } from "@blackbox/engines";
  import { characters } from "../lib/creator.svelte";
  import { pickIndex, rollContext, type RollFill } from "../lib/rollContext.svelte";

  const c = $derived(characters.selected);
  let text = $state("");
  let family = $state("");
  const inSetting = $derived(OCCUPATIONS.filter((o) => o.setting === c?.setting));
  const families = $derived([...new Set(inSetting.map((o) => o.family))].sort());
  const matches = $derived(inSetting.filter((o) => (!family || o.family === family) && (!text || `${o.name} ${o.family}`.toLowerCase().includes(text.toLowerCase()))));
  const shown = $derived(matches.slice(0, 60));
  const occ = $derived(c ? occupationById(c.occupationId) : undefined);
  const secondary = $derived(secondaryRemaining(c?.skills ?? {}));

  function choose(id: string) {
    const o = occupationById(id);
    if (c && o) characters.setOccupation(c.id, o.id, o.name, applyOccupation(c.skills, o), o.setting);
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
  <p class="hint" data-testid="occ-count">{SETTING_NAMES[c.setting]}: {matches.length} occupation{matches.length === 1 ? "" : "s"}{matches.length > shown.length ? `, showing the first ${shown.length}; type to narrow` : ""}.</p>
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
  {/if}
{/if}

<style>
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
