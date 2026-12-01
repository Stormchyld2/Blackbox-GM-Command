<script lang="ts">
  import { ArrowLeft, ChevronDown, ChevronRight, Dices, Map as MapIcon, Maximize, Minimize, MonitorPlay, NotebookPen, Search, Settings } from "lucide-svelte";
  import emblem from "../assets/bp-emblem-128.png";
  import { campaign } from "../lib/campaign.svelte";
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
    <button type="button" class="tb-button" data-testid="exit-gm-screen" aria-label="Exit GM Screen" title="Back to the main program" onclick={onExit}>
      <ArrowLeft size={16} aria-hidden="true" />
      <span class="lbl">Exit<span class="lbl-1">&nbsp;GM Screen</span></span>
    </button>
    <span class="toolbar__sep" aria-hidden="true"></span>
    <img src={emblem} alt="" width="30" height="30" />
    <span class="toolbar__name">GM Command</span>
    <span class="toolbar__sep" aria-hidden="true"></span>
    <h1 class="toolbar__screen">GM Screen</h1>
  </div>

  {#if campaign.undoAvailable}<button type="button" class="tb-button" onclick={() => campaign.undoRemoval()}>Undo removal</button>{/if}
  {#if campaign.saveFailed}<span role="alert">Campaign not saved</span>{/if}
  <div class="toolbar__actions" role="toolbar" aria-label="GM Screen tools">
    <button
      type="button"
      class="tb-button tb-button--toggle"
      aria-pressed={showIndex}
      aria-label="Reference index"
      title={tip(showIndex ? "Hide the Reference index" : "Show the Reference index", "index")}
      data-testid="toggle-index"
      onclick={onToggleIndex}
    >
      {#if showIndex}<ChevronDown size={16} aria-hidden="true" />{:else}<ChevronRight size={16} aria-hidden="true" />{/if}
      <span class="lbl lbl-3">Reference</span>
    </button>
    <button
      type="button"
      class="tb-button tb-button--toggle"
      aria-pressed={showSide}
      aria-label="Check panel"
      title={tip(showSide ? "Hide the Check panel" : "Show the Check panel", "side")}
      data-testid="toggle-side"
      onclick={onToggleSide}
    >
      {#if showSide}<ChevronDown size={16} aria-hidden="true" />{:else}<ChevronRight size={16} aria-hidden="true" />{/if}
      <span class="lbl lbl-3">Check</span>
    </button>
    <span class="toolbar__sep" aria-hidden="true"></span>
    <EraSelect />
    <ModalMenu />
    <button type="button" class="tb-button" title={tip("Search all rules", "search")} aria-label="Search" data-testid="open-search" onclick={() => ui.openSearch()}>
      <Search size={18} aria-hidden="true" />
      <span class="lbl lbl-1">Search</span>
      {@render kbdHint("search")}
    </button>
    <button type="button" class="tb-button" title={tip("Session notes", "notes")} aria-label="Notes" data-testid="open-notes" onclick={() => ui.openNotes()}>
      <NotebookPen size={18} aria-hidden="true" />
      <span class="lbl lbl-1">Notes</span>
      {@render kbdHint("notes")}
    </button>
    <button type="button" class="tb-button" title={tip("Maps", "maps")} aria-label="Maps" data-testid="open-maps" onclick={() => ui.openMaps()}>
      <MapIcon size={18} aria-hidden="true" />
      <span class="lbl lbl-1">Maps</span>
    </button>
    <button type="button" class="tb-button" title={tip("Cast to a second display", "cast")} aria-label="Cast" data-testid="open-cast" onclick={() => ui.openCast()}>
      <MonitorPlay size={18} aria-hidden="true" />
      <span class="lbl lbl-1">Cast</span>
    </button>
    <button type="button" class="tb-button tb-button--primary" title={tip("Open the dice tray", "dice")} aria-label="Dice Tray" data-testid="open-dice" onclick={() => ui.openDice()}>
      <Dices size={18} aria-hidden="true" />
      <span class="lbl lbl-2">Dice Tray</span>
      {@render kbdHint("dice")}
    </button>
    <button type="button" class="tb-button" title="Settings and keyboard shortcuts" aria-label="Settings" data-testid="open-settings" onclick={() => ui.openSettings()}>
      <Settings size={18} aria-hidden="true" />
      <span class="lbl lbl-1">Settings</span>
    </button>
    <button
      type="button"
      class="tb-button"
      aria-pressed={fullscreen}
      aria-label={fullscreen ? "Exit fullscreen" : "Fullscreen"}
      title={fullscreen ? "Exit fullscreen (Esc)" : tip("Fullscreen", "fullscreen")}
      data-testid="toggle-fullscreen"
      onclick={onFullscreen}
    >
      {#if fullscreen}
        <Minimize size={18} aria-hidden="true" />
        <span class="lbl lbl-1">Exit fullscreen</span>
      {:else}
        <Maximize size={18} aria-hidden="true" />
        <span class="lbl lbl-1">Fullscreen</span>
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
  .toolbar__actions {
    min-width: 0;
  }
  /* The bar adapts to the window: titles go first, then shortcut hints (still in
     the tooltips), then labels on the less-used buttons, then the rest. */
  @media (max-width: 1560px) {
    .toolbar__screen,
    .toolbar__name,
    .toolbar__brand .toolbar__sep {
      display: none;
    }
  }
  @media (max-width: 1440px) {
    .tb-button kbd {
      display: none;
    }
  }
  @media (max-width: 1280px) {
    .toolbar {
      gap: var(--space-2);
      padding: 0 var(--space-2);
    }
    .toolbar__actions {
      gap: 4px;
    }
    .tb-button {
      padding: 0 8px;
    }
  }
</style>
