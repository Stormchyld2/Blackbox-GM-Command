<script lang="ts">
  import { SETTING_NAMES, COMPETENCY_BUDGET, occupationById, type SettingId } from "@blackbox/engines";
  import { characters } from "../lib/creator.svelte";

  const c = $derived(characters.selected);
  function choose(id: SettingId) {
    if (!c) return;
    // An occupation from another setting no longer applies; skill points stay and are checked later.
    const o = occupationById(c.occupationId);
    characters.edit(c.id, o && o.setting !== id ? { setting: id, occupationId: "", occupation: "" } : { setting: id });
  }
</script>

{#if c}
  <fieldset class="settings">
    <legend class="sr">Setting</legend>
    {#each Object.entries(SETTING_NAMES) as [id, label] (id)}
      <label class="opt" class:on={c.setting === id}>
        <input type="radio" name="setting" value={id} data-testid="setting-{id}" checked={c.setting === id} onchange={() => choose(id as SettingId)} />
        <strong>{label}</strong>
        <span>Competency budget {COMPETENCY_BUDGET[id as SettingId]} points</span>
      </label>
    {/each}
  </fieldset>
{/if}

<style>
  .settings { border: 0; padding: 0; margin: 0; display: grid; gap: var(--space-2); }
  .sr { position: absolute; left: -9999px; }
  .opt { display: grid; grid-template-columns: 24px 1fr; grid-template-rows: auto auto; column-gap: 8px; padding: 12px; border: 1px solid var(--rule); cursor: pointer; background: var(--paper); }
  .opt.on { border-color: var(--ink); background: var(--accent-soft); }
  .opt input { grid-row: 1 / 3; align-self: center; }
  .opt span { color: var(--ink-muted); font-size: var(--text-sm); }
</style>
