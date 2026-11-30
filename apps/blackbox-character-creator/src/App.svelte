<script lang="ts">
  import { Plus, Trash2 } from "lucide-svelte";
  import DiceDock from "./components/DiceDock.svelte";
  import emblem from "./assets/bp-emblem-128.png";
  import { characters, wizard } from "./lib/creator.svelte";
  import { STEPS, stepIndex, stepIssues, stepState } from "./lib/wizard";
  import SummarySheet from "./components/SummarySheet.svelte";
  import SettingStep from "./steps/SettingStep.svelte";
  import OccupationStep from "./steps/OccupationStep.svelte";
  import AttributesStep from "./steps/AttributesStep.svelte";
  import SkillsStep from "./steps/SkillsStep.svelte";
  import CompetenciesStep from "./steps/CompetenciesStep.svelte";
  import EquipmentStep from "./steps/EquipmentStep.svelte";
  import BackgroundStep from "./steps/BackgroundStep.svelte";
  import ReviewStep from "./steps/ReviewStep.svelte";

  const c = $derived(characters.selected);
  const info = $derived(STEPS[stepIndex(wizard.step)]);
  const issues = $derived(c ? stepIssues(c, wizard.step) : []);
  const last = $derived(stepIndex(wizard.step) === STEPS.length - 1);
</script>

<div class="app" data-testid="creator">
  <header class="top no-print">
    <img src={emblem} alt="" width="36" height="36" />
    <h1>Blackbox Character Creator</h1>
    <div class="top__chars no-print">
      <DiceDock />
      {#if characters.list.length}
        <select aria-label="Character" value={c?.id} onchange={(e) => (characters.selectedId = e.currentTarget.value)}>
          {#each characters.list as ch (ch.id)}<option value={ch.id}>{ch.name || "Unnamed"}{ch.occupation ? ` (${ch.occupation})` : ""}</option>{/each}
        </select>
      {/if}
      <button type="button" class="plain" data-testid="new-character" onclick={() => { characters.add(); wizard.go("setting"); }}><Plus size={16} aria-hidden="true" /> New</button>
      {#if c}<button type="button" class="plain" data-testid="delete-character" onclick={() => characters.remove(c.id)}><Trash2 size={16} aria-hidden="true" /> Delete</button>{/if}
    </div>
  </header>

  {#if !c}
    <main class="empty">
      <h2>Make a character</h2>
      <p>The creator walks you through one decision at a time and saves as you go, on this device.</p>
      <button type="button" class="primary" data-testid="start" onclick={() => { characters.add(); wizard.go("setting"); }}>Start a new character</button>
    </main>
  {:else}
    <div class="layout">
      <nav class="steps no-print" aria-label="Steps">
        <ol>
          {#each STEPS as s, i (s.id)}
            {@const state = stepState(c, s.id)}
            <li>
              <button type="button" data-testid="step-{s.id}" data-state={state} aria-current={wizard.step === s.id ? "step" : undefined} onclick={() => wizard.go(s.id)}>
                <span class="num">{i + 1}</span>
                <span class="name">{s.title}</span>
                <span class="mark" aria-label={state === "done" ? "complete" : state === "soon" ? "not built yet" : "needs attention"}>{state === "done" ? "✓" : state === "soon" ? "…" : "!"}</span>
              </button>
            </li>
          {/each}
        </ol>
      </nav>

      <main class="step" data-testid="step-panel">
        <h2>{stepIndex(wizard.step) + 1}. {info.title}</h2>
        <p class="hint">{info.hint}</p>
        {#if wizard.step === "setting"}<SettingStep />
        {:else if wizard.step === "occupation"}<OccupationStep />
        {:else if wizard.step === "attributes"}<AttributesStep />
        {:else if wizard.step === "skills"}<SkillsStep />
        {:else if wizard.step === "competencies"}<CompetenciesStep />
        {:else if wizard.step === "equipment"}<EquipmentStep />
        {:else if wizard.step === "background"}<BackgroundStep />
        {:else if wizard.step === "review"}<ReviewStep />
        {:else}<p class="soon" data-testid="step-soon">This step is not built yet. You can still move on; nothing here changes your character.</p>{/if}

        {#if issues.length}
          <ul class="issues" data-testid="step-issues">{#each issues as m (m)}<li>{m}</li>{/each}</ul>
        {/if}

        <div class="nav no-print">
          <button type="button" class="plain" data-testid="back" disabled={stepIndex(wizard.step) === 0} onclick={() => wizard.back()}>Back</button>
          <button type="button" class="primary" data-testid="next" disabled={last || issues.length > 0} onclick={() => wizard.next()}>Next</button>
        </div>
      </main>

      <aside class="summary no-print" aria-label="Live summary">
        <details open>
          <summary class="no-print">Live summary</summary>
          <SummarySheet {c} />
        </details>
      </aside>
    </div>
  {/if}
</div>

<style>
  .app { min-height: 100vh; display: grid; grid-template-rows: auto 1fr; }
  .top { display: flex; align-items: center; gap: var(--space-3); padding: var(--space-3) var(--space-4); border-bottom: 2px solid var(--ink); flex-wrap: wrap; }
  .top h1 { margin: 0; font-size: 1.15rem; letter-spacing: 0.12em; text-transform: uppercase; flex: 1; }
  .top__chars { display: flex; gap: var(--space-2); align-items: center; flex-wrap: wrap; }
  .empty { max-width: 520px; margin: 48px auto; padding: var(--space-4); }
  .layout { display: grid; grid-template-columns: 200px minmax(0, 1fr) 340px; gap: var(--space-4); padding: var(--space-4); align-items: start; }
  .steps ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
  .steps button { width: 100%; display: grid; grid-template-columns: 24px 1fr 16px; align-items: center; gap: 6px; text-align: left; padding: 8px; background: transparent; color: var(--ink); border: 1px solid transparent; border-radius: var(--radius-s); font: inherit; }
  .steps button[aria-current="step"] { border-color: var(--ink); background: var(--paper-raised); font-weight: 700; }
  .steps .num { font-weight: 700; color: var(--ink-muted); }
  .steps [data-state="done"] .mark { color: #2f6b3b; }
  .steps [data-state="todo"] .mark { color: var(--accent); font-weight: 800; }
  .steps [data-state="soon"] { color: var(--ink-muted); }
  .step { display: grid; gap: var(--space-3); min-width: 0; padding: var(--space-4); border: 1px solid var(--rule); background: var(--paper-raised); }
  .step h2 { margin: 0; font-size: 1.1rem; text-transform: uppercase; letter-spacing: 0.1em; }
  .hint { margin: 0; color: var(--ink-muted); font-size: var(--text-sm); }
  .soon { padding: var(--space-4); border: 1px dashed var(--rule); color: var(--ink-muted); }
  .issues { margin: 0; padding-left: 18px; color: var(--accent); font-size: var(--text-sm); }
  .nav { display: flex; justify-content: space-between; position: sticky; bottom: 0; padding: var(--space-3) 0 0; background: var(--paper-raised); }
  .summary details > summary { cursor: pointer; font-weight: 700; margin-bottom: var(--space-2); }
  @media (max-width: 1000px) {
    .layout { grid-template-columns: 1fr; }
    .steps ol { grid-auto-flow: column; grid-auto-columns: minmax(110px, 1fr); overflow-x: auto; }
  }
</style>
