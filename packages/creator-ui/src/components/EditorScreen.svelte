<script lang="ts">
  /**
   * The editor for a saved character: every part of the character in one place, with the same limits as the
   * builder (points stop at what is allotted, gear at the load and funds). Free text on all five sheets is edited
   * on the Sheets tab. Save returns to the Character Sheet screen; everything also saves on this device as you type.
   */
  import { Save } from "lucide-svelte";
  import { characters, session } from "../lib/creator.svelte";
  import { nav } from "../lib/nav.svelte";
  import AttributesStep from "../steps/AttributesStep.svelte";
  import SkillsStep from "../steps/SkillsStep.svelte";
  import CompetenciesStep from "../steps/CompetenciesStep.svelte";
  import EquipmentStep from "../steps/EquipmentStep.svelte";
  import BackgroundStep from "../steps/BackgroundStep.svelte";
  import SheetViewer from "./SheetViewer.svelte";

  type Tab = "sheets" | "attributes" | "skills" | "competencies" | "equipment" | "background";
  const TABS: { id: Tab; label: string }[] = [
    { id: "sheets", label: "Sheets (all five pages)" },
    { id: "attributes", label: "Attributes" },
    { id: "skills", label: "Skills" },
    { id: "competencies", label: "Competencies" },
    { id: "equipment", label: "Equipment and funds" },
    { id: "background", label: "Background and portrait" },
  ];
  let tab = $state<Tab>("sheets");
  const c = $derived(characters.selected);
  /** Creation choices are locked once play starts, except for the GM; sheet text and the portrait stay open. */
  const locked = $derived(!!c && c.playStarted && !session.editable);
  const save = () => nav.go("sheet");
</script>

<main class="editor" data-testid="editor">
  {#if !c}
    <p class="hint">Select a character on the dashboard to edit it.</p>
  {:else}
    <div class="head">
    <header class="bar">
      <div>
        <h2>Editing {c.name.trim() || "this character"}</h2>
        <p class="hint">Changes save on this device as you type. Choose Save to go back to the Character Sheet screen. To change the setting or occupation, use the Builder.</p>
      </div>
      <button type="button" class="primary" data-testid="editor-save" onclick={save}><Save size={16} aria-hidden="true" /> Save</button>
    </header>
    <div class="tabs" role="tablist" aria-label="Editor sections">
      {#each TABS as t (t.id)}
        <button type="button" role="tab" aria-selected={tab === t.id} data-testid="editor-tab-{t.id}" onclick={() => (tab = t.id)}>{t.label}</button>
      {/each}
    </div>
    </div>
    {#if tab === "sheets"}
      <SheetViewer {c} inline editingStart hideClose onClose={save} />
    {:else}
      <section class="panel" data-locked={tab !== "background" && locked ? "true" : "false"} inert={tab !== "background" && locked}>
        {#if tab !== "background" && locked}<p class="hint">Play has started, so only the GM can change creation choices (turn on GM mode and use "Fix a creation choice" in the Builder).</p>{/if}
        {#if tab === "attributes"}<AttributesStep />
        {:else if tab === "skills"}<SkillsStep />
        {:else if tab === "competencies"}<CompetenciesStep />
        {:else if tab === "equipment"}<EquipmentStep />
        {:else}<BackgroundStep />{/if}
      </section>
    {/if}
  {/if}
</main>

<style>
  .editor { display: grid; gap: var(--space-3); padding: var(--space-4); align-content: start; min-width: 0; }
  .head { position: sticky; top: 0; z-index: 6; display: grid; gap: var(--space-2); padding: var(--space-2) 0; background: var(--paper, #111); }
  .bar { display: flex; justify-content: space-between; align-items: flex-start; gap: var(--space-3); flex-wrap: wrap; }
  .bar h2 { margin: 0; }
  .hint { margin: 2px 0 0; color: var(--ink-muted); font-size: var(--text-sm); }
  .bar .primary { display: inline-flex; gap: 6px; align-items: center; }
  .tabs { display: flex; gap: 6px; flex-wrap: wrap; }
  .tabs button { padding: 8px 14px; border: 1px solid var(--rule); border-radius: var(--radius-m, 8px); background: transparent; color: var(--ink); font: inherit; cursor: pointer; }
  .tabs button[aria-selected="true"] { background: var(--accent); border-color: var(--accent); color: #fff; }
  .panel { display: grid; gap: var(--space-3); padding: var(--space-4); border: 1px solid var(--rule); border-radius: var(--radius-l, 12px); background: var(--paper-raised); min-width: 0; }
</style>
