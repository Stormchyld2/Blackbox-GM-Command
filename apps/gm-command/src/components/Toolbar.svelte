<script lang="ts">
  import { Dices, Maximize, Minimize, PanelLeft, PanelRight, Settings } from "lucide-svelte";
  import emblem from "../assets/bp-emblem-128.png";

  let {
    fullscreen,
    showIndex,
    showSide,
    shortcuts,
    onDice,
    onSettings,
    onFullscreen,
    onToggleIndex,
    onToggleSide,
  }: {
    fullscreen: boolean;
    showIndex: boolean;
    showSide: boolean;
    shortcuts: boolean;
    onDice: () => void;
    onSettings: () => void;
    onFullscreen: () => void;
    onToggleIndex: () => void;
    onToggleSide: () => void;
  } = $props();

  const key = (k: string) => (shortcuts ? ` (${k})` : "");
</script>

<header class="toolbar" data-testid="toolbar">
  <div class="toolbar__brand">
    <img src={emblem} alt="" width="30" height="30" />
    <span class="toolbar__name">GM Command</span>
    <span class="toolbar__sep" aria-hidden="true"></span>
    <h1 class="toolbar__screen">GM Screen</h1>
  </div>

  <div class="toolbar__actions" role="toolbar" aria-label="GM Screen tools">
    <button
      type="button"
      class="tb-icon"
      aria-pressed={showIndex}
      aria-label="Reference index"
      title="Reference index{key('[')}"
      onclick={onToggleIndex}
    >
      <PanelLeft size={18} aria-hidden="true" />
    </button>
    <button
      type="button"
      class="tb-icon"
      aria-pressed={showSide}
      aria-label="GM tools panel"
      title="Check and notes panel{key(']')}"
      onclick={onToggleSide}
    >
      <PanelRight size={18} aria-hidden="true" />
    </button>
    <span class="toolbar__sep" aria-hidden="true"></span>
    <button type="button" class="tb-button tb-button--primary" title="Open the dice tray{key('D')}" data-testid="open-dice" onclick={onDice}>
      <Dices size={18} aria-hidden="true" />
      <span>Dice Tray</span>
      {#if shortcuts}<kbd>D</kbd>{/if}
    </button>
    <button type="button" class="tb-button" title="Settings" data-testid="open-settings" onclick={onSettings}>
      <Settings size={18} aria-hidden="true" />
      <span>Settings</span>
    </button>
    <button
      type="button"
      class="tb-button"
      aria-pressed={fullscreen}
      title={fullscreen ? `Exit fullscreen (Esc)` : `Fullscreen${key("F")}`}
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
    gap: var(--space-4);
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
    gap: var(--space-2);
  }
  .tb-button,
  .tb-icon {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    height: 34px;
    border: 1px solid var(--color-line);
    border-radius: var(--radius-s);
    background: transparent;
    color: var(--color-text);
    font-size: var(--text-sm);
    font-weight: 600;
    cursor: pointer;
  }
  .tb-button {
    padding: 0 12px;
  }
  .tb-icon {
    justify-content: center;
    width: 34px;
    border-color: transparent;
    color: var(--color-text-muted);
  }
  .tb-icon[aria-pressed="true"] {
    color: var(--color-text);
  }
  .tb-button:hover,
  .tb-icon:hover {
    background: var(--color-panel-raised);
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
  @media (max-width: 760px) {
    .tb-button span,
    .tb-button kbd,
    .toolbar__screen,
    .toolbar__brand .toolbar__sep {
      display: none;
    }
  }
</style>
