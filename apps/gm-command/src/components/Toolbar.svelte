<script lang="ts">
  import { ArrowLeft, ChevronDown, ChevronRight, Dices, Maximize, Minimize, NotebookPen, Search, Settings } from "lucide-svelte";
  import emblem from "../assets/bp-emblem-128.png";
  import { ui } from "../lib/ui.svelte";
  import EraSelect from "./EraSelect.svelte";
  import ModalMenu from "./ModalMenu.svelte";
  import { SHORTCUTS, shortcutLabel, type ShortcutAction } from "../lib/shortcuts";

  let {
    fullscreen,
    showIndex,
    showSide,
    shortcuts,
    onExit,
    onFullscreen,
    onToggleIndex,
    onToggleSide,
  }: {
    fullscreen: boolean;
    showIndex: boolean;
    showSide: boolean;
    shortcuts: boolean;
    onExit: () => void;
    onFullscreen: () => void;
    onToggleIndex: () => void;
    onToggleSide: () => void;
  } = $props();

  const keys = (action: ShortcutAction) => SHORTCUTS.find((s) => s.action === action)!.keys;
  const hint = (action: ShortcutAction) => (shortcuts ? shortcutLabel(keys(action)) : "");
  const tip = (label: string, action?: ShortcutAction) => (action && shortcuts ? `${label} (${shortcutLabel(keys(action))})` : label);
</script>

{#snippet kbdHint(action: ShortcutAction)}
  {#if shortcuts}<kbd>{hint(action)}</kbd>{/if}
{/snippet}

<header class="toolbar" data-testid="toolbar">
  <div class="toolbar__brand">
    <button type="button" class="tb-button" data-testid="exit-gm-screen" title="Back to the main program" onclick={onExit}>
      <ArrowLeft size={16} aria-hidden="true" />
      <span>Exit GM Screen</span>
    </button>
    <span class="toolbar__sep" aria-hidden="true"></span>
    <img src={emblem} alt="" width="30" height="30" />
    <span class="toolbar__name">GM Command</span>
    <span class="toolbar__sep" aria-hidden="true"></span>
    <h1 class="toolbar__screen">GM Screen</h1>
  </div>

  <div class="toolbar__actions" role="toolbar" aria-label="GM Screen tools">
    <button
      type="button"
      class="tb-button tb-button--toggle"
      aria-pressed={showIndex}
      title={tip(showIndex ? "Hide the Reference index" : "Show the Reference index", "index")}
      data-testid="toggle-index"
      onclick={onToggleIndex}
    >
      {#if showIndex}<ChevronDown size={16} aria-hidden="true" />{:else}<ChevronRight size={16} aria-hidden="true" />{/if}
      <span>Reference</span>
    </button>
    <button
      type="button"
      class="tb-button tb-button--toggle"
      aria-pressed={showSide}
      title={tip(showSide ? "Hide the Check panel" : "Show the Check panel", "side")}
      data-testid="toggle-side"
      onclick={onToggleSide}
    >
      {#if showSide}<ChevronDown size={16} aria-hidden="true" />{:else}<ChevronRight size={16} aria-hidden="true" />{/if}
      <span>Check</span>
    </button>
    <span class="toolbar__sep" aria-hidden="true"></span>
    <EraSelect />
    <ModalMenu />
    <button type="button" class="tb-button" title={tip("Search all rules", "search")} data-testid="open-search" onclick={() => ui.openSearch()}>
      <Search size={18} aria-hidden="true" />
      <span>Search</span>
      {@render kbdHint("search")}
    </button>
    <button type="button" class="tb-button" title={tip("Session notes", "notes")} data-testid="open-notes" onclick={() => ui.openNotes()}>
      <NotebookPen size={18} aria-hidden="true" />
      <span>Notes</span>
      {@render kbdHint("notes")}
    </button>
    <button type="button" class="tb-button tb-button--primary" title={tip("Open the dice tray", "dice")} data-testid="open-dice" onclick={() => ui.openDice()}>
      <Dices size={18} aria-hidden="true" />
      <span>Dice Tray</span>
      {@render kbdHint("dice")}
    </button>
    <button type="button" class="tb-button" title="Settings and keyboard shortcuts" data-testid="open-settings" onclick={() => ui.openSettings()}>
      <Settings size={18} aria-hidden="true" />
      <span>Settings</span>
    </button>
    <button
      type="button"
      class="tb-button"
      aria-pressed={fullscreen}
      title={fullscreen ? "Exit fullscreen (Esc)" : tip("Fullscreen", "fullscreen")}
      data-testid="toggle-fullscreen"
      onclick={onFullscreen}
    >
      {#if fullscreen}
        <Minimize size={18} aria-hidden="true" />
        <span>Exit fullscreen</span>
      {:else}
        <Maximize size={18} aria-hidden="true" />
        <span>Fullscreen</span>
      {/if}
    </button>
  </div>
</header>

<style>
  .toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    flex: 0 0 var(--toolbar-height);
    padding: 0 var(--space-3);
    border-bottom: 1px solid var(--color-line);
    background: var(--color-panel);
  }
  .toolbar__brand {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }
  .toolbar__brand img {
    flex: none;
  }
  .toolbar__name {
    font-size: var(--text-sm);
    font-weight: 800;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    white-space: nowrap;
  }
  .toolbar__screen {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    font-weight: 600;
    white-space: nowrap;
  }
  .toolbar__sep {
    width: 1px;
    height: 20px;
    background: var(--color-line);
  }
  .toolbar__actions {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .tb-button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 34px;
    padding: 0 10px;
    border: 1px solid var(--color-line);
    border-radius: var(--radius-s);
    background: transparent;
    color: var(--color-text);
    font-size: var(--text-sm);
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
  }
  .tb-button:hover {
    background: var(--color-panel-raised);
  }
  .tb-button--toggle[aria-pressed="true"] {
    border-color: var(--accent);
    background: var(--accent-soft);
  }
  .tb-button--primary {
    border-color: var(--accent);
    background: var(--accent);
    color: var(--on-accent);
  }
  .tb-button--primary:hover {
    background: var(--accent-hover);
  }
  .tb-button--primary kbd {
    border-color: color-mix(in srgb, var(--on-accent) 35%, transparent);
    background: transparent;
    color: var(--on-accent);
  }
  @media (max-width: 1560px) {
    .toolbar__screen,
    .toolbar__name,
    .toolbar__brand .toolbar__sep,
    .tb-button kbd {
      display: none;
    }
  }
  @media (max-width: 900px) {
    .tb-button:not(.tb-button--toggle) span {
      display: none;
    }
    .toolbar__name {
      display: none;
    }
  }
</style>
