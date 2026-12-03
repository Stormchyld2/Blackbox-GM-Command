<script lang="ts">
  import "./theme.css";
  import { Plus, Trash2, Upload, X } from "lucide-svelte";
  import RollOffer from "./components/RollOffer.svelte";
  import emblem from "./assets/bp-emblem-128.png";
  import { campaignContext, characters, newCharacter, session, wizard } from "./lib/creator.svelte";
  import { ERA_LABEL, type Character } from "@blackbox/sheet-ui";
  import PlayRolls from "./components/PlayRolls.svelte";
  import { ConditionsPanel, ImportCharacter, ResolvePanel } from "@blackbox/sheet-ui";
  import QuickNpc from "./components/QuickNpc.svelte";
  import PregenPicker from "./components/PregenPicker.svelte";
  import AgingPanel from "./components/AgingPanel.svelte";
  import TrainingView from "./components/TrainingView.svelte";
  import CheckpointsView from "./components/CheckpointsView.svelte";
  import { STEPS, reviewFindings, stepIndex, stepIssues, stepState } from "./lib/wizard";
  import { characterFile, characterFileName, saveWithPicker } from "./lib/files";
  import SummarySheet from "./components/SummarySheet.svelte";
  import { nav } from "./lib/nav.svelte";
  import NavRail from "./components/NavRail.svelte";
  import Dashboard from "./components/Dashboard.svelte";
  import LibraryScreen from "./components/LibraryScreen.svelte";
  import NotesScreen from "./components/NotesScreen.svelte";
  import SettingsScreen from "./components/SettingsScreen.svelte";
  import PortraitStudio from "./components/PortraitStudio.svelte";
  import SheetViewer from "./components/SheetViewer.svelte";
  import EditorScreen from "./components/EditorScreen.svelte";
  import SettingStep from "./steps/SettingStep.svelte";
  import OccupationStep from "./steps/OccupationStep.svelte";
  import AttributesStep from "./steps/AttributesStep.svelte";
  import SkillsStep from "./steps/SkillsStep.svelte";
  import CompetenciesStep from "./steps/CompetenciesStep.svelte";
  import EquipmentStep from "./steps/EquipmentStep.svelte";
  import BackgroundStep from "./steps/BackgroundStep.svelte";
  import ReviewStep from "./steps/ReviewStep.svelte";

  /**
   * `embedded` is the GM Command tab: the host provides the title and the creator keeps
   * its own roll bar ("Roll D100 for <field>").
   */
  let { embedded = false, onAddToCampaign, onSave }: {
    embedded?: boolean;
    onAddToCampaign?: (npc: { name: string; notes: string; archetype: string; tier: string; location: string }) => void;
    /** A host that keeps characters on the device (Blackbox OS) handles Save itself: no file dialog. Returns "" when saved, or what went wrong. */
    onSave?: (c: Character) => string | Promise<string>;
  } = $props();
  const c = $derived(characters.selected);
  const info = $derived(STEPS[stepIndex(wizard.step)]);
  const issues = $derived(c ? stepIssues(c, wizard.step) : []);
  let campaignError = $state("");
  const campaign = $derived(campaignContext.file);
  let fixNote = $state("");
  let fixErrors = $state<string[]>([]);
  const fixChanges = $derived(session.fix ? session.changes() : []);
  const locked = $derived(!!c && c.playStarted && !session.editable);
  const last = $derived(stepIndex(wizard.step) === STEPS.length - 1);
  const errors = $derived(c ? reviewFindings(c).filter((f) => f.severity === "error") : []);
  let saveNote = $state("");
  /** Save: write the character file through the file dialog, then go back to the dashboard. */
  async function saveCharacter() {
    if (!c) return;
    if (onSave) { saveNote = await onSave(c); return; }
    const r = await saveWithPicker(characterFileName(c), characterFile(c));
    if (r === "cancelled") { saveNote = "Save cancelled. Your character is still saved on this device."; return; }
    saveNote = "";
    // Saved: close the builder and show the start screen; the character is on the Dashboard and the Character Sheet tab.
    nav.savedNote = `Saved ${c.name.trim() || "your character"}. Find it on the Dashboard or the Character Sheet tab.`;
    nav.fresh = true;
    nav.screen = "builder";
  }
</script>

<div class="app creator-root" class:embedded data-testid="creator">
  <header class="top no-print">
    {#if !embedded}
      <img src={emblem} alt="" width="36" height="36" />
      <h1>Blackbox Character Creator</h1>
    {/if}
    <div class="top__chars no-print">
      <RollOffer />
      {#if characters.list.length}
        <select aria-label="Character" value={c?.id} onchange={(e) => (characters.selectedId = e.currentTarget.value)}>
          {#each characters.list as ch (ch.id)}<option value={ch.id}>{ch.name || "Unnamed"}{ch.occupation ? ` (${ch.occupation})` : ""}</option>{/each}
        </select>
      {/if}
      <button type="button" class="plain" data-testid="new-character" onclick={newCharacter}><Plus size={16} aria-hidden="true" /> New</button>
      <PregenPicker />
      <QuickNpc {onAddToCampaign} />
      <ImportCharacter store={characters} />
      {#if !campaignContext.managed}
        <label class="plain campaign-import no-print"><Upload size={16} aria-hidden="true" /> Campaign file
          <input type="file" accept=".json,application/json" hidden data-testid="campaign-file-input" onchange={async (e) => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ""; if (f) campaignError = campaignContext.importText(await f.text()) ?? ""; }} />
        </label>
      {/if}
      <label class="gm"><input type="checkbox" data-testid="gm-mode" checked={session.gm} onchange={(e) => session.setGm(e.currentTarget.checked)} /> GM mode</label>
      {#if c}<button type="button" class="plain" data-testid="delete-character" onclick={() => characters.remove(c.id)}><Trash2 size={16} aria-hidden="true" /> Delete</button>{/if}
    </div>
  </header>

  {#if campaign || campaignError}
    <div class="campaign no-print" data-testid="campaign-bar">
      {#if campaign}
        <span data-testid="campaign-chip"><strong>Campaign: {campaign.name || "Unnamed campaign"}</strong> · {ERA_LABEL[campaign.era]} · {campaign.tier} resources</span>
        {#if !campaignContext.managed}<button type="button" class="plain" aria-label="Remove the campaign file" data-testid="campaign-file-clear" onclick={() => campaignContext.clear()}><X size={14} aria-hidden="true" /> Remove</button>{/if}
      {/if}
      {#if campaignError}<span class="err" role="alert" data-testid="campaign-file-error">{campaignError}</span>{/if}
    </div>
  {/if}

  {#snippet builder()}
  {#if !c || nav.fresh}
    <main class="empty">
      {#if nav.savedNote}<p class="saved" role="status" data-testid="saved-note">{nav.savedNote}</p>{/if}
      <h2>Make a character</h2>
      <p>The creator walks you through one decision at a time and saves as you go, on this device.</p>
      <button type="button" class="primary" data-testid="start" onclick={newCharacter}>Start a new character</button>
    </main>
  {:else}
    <div class="modes no-print" role="tablist" aria-label="Mode">
      <button type="button" role="tab" data-testid="mode-build" aria-selected={session.view === "build"} onclick={() => { session.view = "build"; const next = STEPS.find((s) => stepState(c, s.id) === "todo"); if (next) wizard.go(next.id); }} title="Back to building: opens the first step that still needs attention">Build</button>
      <button type="button" role="tab" data-testid="mode-play" aria-selected={session.view === "play"} disabled={!c.playStarted} title={c.playStarted ? "" : "Start play from the Review step first"} onclick={() => (session.view = "play")}>Play edits</button>
      {#if !c.playStarted}<span class="hint" data-testid="play-locked">Play edits unlock after you start play on the Review step.</span>{/if}
      {#if c.playStarted}<span class="started" data-testid="play-started">Play has started{session.gm ? "" : ": creation choices are locked; only the GM can fix them"}.</span>{/if}
    </div>
    {#if c.playStarted && session.view === "build" && session.gm}
      <div class="fix no-print" data-testid="fix-panel">
        {#if !session.fix}
          <button type="button" class="plain" data-testid="fix-begin" onclick={() => { fixNote = ""; fixErrors = []; session.beginFix(); }}>Fix a creation choice (GM)</button>
          <span class="hint">Every fix is saved in the history with a note.</span>
        {:else}
          <strong>GM fix open.</strong> Change what needs fixing, then save it with a note.
          <span data-testid="fix-changes" class="hint">{fixChanges.length ? `Changed: ${fixChanges.join(", ")}.` : "Nothing changed yet."}</span>
          <input data-testid="fix-note" placeholder="What changed and why (required)" bind:value={fixNote} />
          <button type="button" class="primary" data-testid="fix-save" onclick={() => { fixErrors = session.saveFix(fixNote); }}>Save fix</button>
          <button type="button" class="plain" data-testid="fix-cancel" onclick={() => session.cancelFix()}>Cancel (undo changes)</button>
          {#if fixErrors.length}<ul class="issues" data-testid="fix-errors">{#each fixErrors as m (m)}<li>{m}</li>{/each}</ul>{/if}
        {/if}
      </div>
    {/if}
    {#if session.view === "play" && c.playStarted}
      <main class="step" data-testid="play-panel"><ConditionsPanel {c} store={characters} /><PlayRolls {c} /><ResolvePanel {c} store={characters} /><AgingPanel {c} /><TrainingView {c} /><CheckpointsView {c} /></main>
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

      <main class="step" data-testid="step-panel" data-locked={locked ? "true" : "false"} inert={locked}>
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

        {#if saveNote}<p class="hint" data-testid="save-note">{saveNote}</p>{/if}
        <div class="nav no-print">
          <button type="button" class="plain" data-testid="back" disabled={stepIndex(wizard.step) === 0} onclick={() => wizard.back()}>Back</button>
          {#if last}
            <button type="button" class="primary" data-testid="save-character" disabled={!c || errors.length > 0} title={errors.length ? "Fix the items marked to fix first" : ""} onclick={saveCharacter}>Save</button>
          {:else}
            <button type="button" class="primary" data-testid="next" disabled={issues.length > 0} onclick={() => wizard.next()}>Next</button>
          {/if}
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
  {/if}
  {/snippet}

  {#if embedded}
    {@render builder()}
  {:else}
    <div class="shell">
      <NavRail />
      <div class="screen" data-testid="screen-{nav.screen}">
        {#if nav.screen === "dashboard"}<Dashboard />
        {:else if nav.screen === "library"}<LibraryScreen />
        {:else if nav.screen === "notes"}<NotesScreen />
        {:else if nav.screen === "settings"}<SettingsScreen />
        {:else if nav.screen === "studio"}
          <main class="studio-page" data-testid="studio-screen">
            <h2>Portrait Studio</h2>
            {#if c}<p class="hint">Editing the portrait of <strong>{c.name.trim() || "this character"}</strong>. Open a picture, adjust it, then choose Use as portrait.</p><PortraitStudio initial={c.portrait} />
            {:else}<p class="hint">Select a character on the dashboard first.</p>{/if}
          </main>
        {:else if nav.screen === "editor"}<EditorScreen />
        {:else if nav.screen === "sheet"}
          {#if c}<SheetViewer {c} inline onClose={() => nav.go("dashboard")} />
          {:else}<main class="studio-page"><p class="hint">Select a character on the dashboard to see its sheet.</p></main>{/if}
        {:else}
          {@render builder()}
        {/if}
      </div>
    </div>
  {/if}
</div>

<style>
  .campaign { display: flex; gap: var(--space-2); align-items: center; flex-wrap: wrap; padding: var(--space-2) var(--space-4); border-bottom: 1px solid var(--rule); background: var(--accent-soft); font-size: var(--text-sm); }
  .campaign .err { color: var(--accent-text); }
  .campaign-import { display: inline-flex; align-items: center; gap: 6px; cursor: pointer; }
  .embedded { min-height: 0; }
  .embedded .top { justify-content: flex-end; }
  .app { min-height: 100vh; display: flex; flex-direction: column; }
  /* The standalone app is a fixed window: the top bar and the left nav never move, only the screen beside the nav scrolls. */
  .app:not(.embedded) { height: 100vh; height: 100dvh; overflow: hidden; }
  .app:not(.embedded) > .top, .app:not(.embedded) > .campaign { flex: none; }
  .shell { flex: 1 1 auto; display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: stretch; min-height: 0; overflow: hidden; }
  .shell > :global(.rail) { overflow-y: auto; }
  .screen { min-width: 0; min-height: 0; display: flex; flex-direction: column; overflow-y: auto; }
  @media (max-width: 800px) { .shell { grid-template-columns: 1fr; grid-template-rows: auto minmax(0, 1fr); } }
  .screen > :global(*) { flex: 1 1 auto; }
  .studio-page { display: grid; gap: var(--space-3); padding: var(--space-4); align-content: start; }
  .studio-page h2 { margin: 0; }
  .app > .layout, .app > .empty, .app > .step { flex: 1 1 auto; }
  .top { display: flex; align-items: center; gap: var(--space-3); padding: var(--space-3) var(--space-4); border-bottom: 2px solid var(--ink); flex-wrap: wrap; }
  .top h1 { margin: 0; font-size: 1.15rem; letter-spacing: 0.12em; text-transform: uppercase; flex: 1; }
  .top__chars { display: flex; gap: var(--space-2); align-items: center; flex-wrap: wrap; }
  .saved { margin: 0 0 var(--space-3); padding: 10px 12px; border-left: 4px solid var(--ok); background: var(--paper); color: var(--ok); font-size: var(--text-sm); }
  .empty { max-width: 520px; margin: 48px auto; padding: var(--space-4); }
  .layout { display: grid; grid-template-columns: 200px minmax(0, 1fr) 340px; gap: var(--space-4); padding: var(--space-4); align-items: start; }
  .steps ol { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
  .steps button { width: 100%; display: grid; grid-template-columns: 24px 1fr 16px; align-items: center; gap: 6px; text-align: left; padding: 8px; background: transparent; color: var(--ink); border: 1px solid transparent; border-radius: var(--radius-s); font: inherit; }
  .steps button[aria-current="step"] { border-color: var(--ink); background: var(--paper-raised); font-weight: 700; }
  .steps .num { font-weight: 700; color: var(--ink-muted); }
  .steps [data-state="done"] .mark { color: var(--ok); }
  .steps [data-state="todo"] .mark { color: var(--accent-text); font-weight: 800; }
  .steps [data-state="soon"] { color: var(--ink-muted); }
  .step { display: grid; gap: var(--space-3); min-width: 0; padding: var(--space-4); border: 1px solid var(--rule); background: var(--paper-raised); }
  .step h2 { margin: 0; font-size: 1.1rem; text-transform: uppercase; letter-spacing: 0.1em; }
  .hint { margin: 0; color: var(--ink-muted); font-size: var(--text-sm); }
  .soon { padding: var(--space-4); border: 1px dashed var(--rule); color: var(--ink-muted); }
  .issues { margin: 0; padding-left: 18px; color: var(--accent-text); font-size: var(--text-sm); }
  .nav { display: flex; justify-content: space-between; position: sticky; bottom: 0; padding: var(--space-3) 0 0; background: var(--paper-raised); }
  .gm { display: flex; gap: 6px; align-items: center; font-size: var(--text-sm); }
  .modes { display: flex; gap: var(--space-2); align-items: center; padding: var(--space-2) var(--space-4); flex-wrap: wrap; border-bottom: 1px solid var(--rule); }
  .modes button { padding: 6px 12px; border: 1px solid var(--rule); background: transparent; color: var(--ink); font: inherit; }
  .modes button[aria-selected="true"] { border-color: var(--ink); background: var(--paper-raised); font-weight: 700; }
  .modes button:disabled { opacity: 0.5; cursor: not-allowed; }
  .started { font-size: var(--text-sm); color: var(--accent-text); }
  .fix { display: flex; gap: var(--space-2); align-items: center; flex-wrap: wrap; padding: var(--space-2) var(--space-4); background: var(--accent-soft); font-size: var(--text-sm); }
  .fix input { padding: 6px; font: inherit; min-width: 260px; border: 1px solid var(--rule); background: var(--paper-raised); }
  .fix .issues { margin: 0; padding-left: 18px; color: var(--accent-text); }
  .summary details > summary { cursor: pointer; font-weight: 700; margin-bottom: var(--space-2); }
  @media (max-width: 1000px) {
    /* minmax(0, 1fr), not 1fr: a plain 1fr track grows to the step strip's full width and pushes the page sideways. */
    .layout { grid-template-columns: minmax(0, 1fr); }
    .steps { min-width: 0; }
    .steps ol { grid-auto-flow: column; grid-auto-columns: minmax(110px, 1fr); overflow-x: auto; }
  }
  @media (max-width: 600px) {
    .top, .modes, .campaign, .fix { padding-left: var(--space-3); padding-right: var(--space-3); }
    .layout { padding: var(--space-3); gap: var(--space-3); }
    .step { padding: var(--space-3); }
    .fix input { min-width: 0; width: 100%; }
  }
</style>
