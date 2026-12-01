<script lang="ts">
  /** Top bar of the main program (the GM Screen has its own toolbar). */
  import { Dices, MonitorPlay, NotebookPen, Search } from "lucide-svelte";
  import { SHORTCUTS, shortcutLabel, type ShortcutAction } from "../lib/shortcuts";
  import { settings } from "../lib/settings.svelte";
  import { ui } from "../lib/ui.svelte";
  import { campaign } from "../lib/campaign.svelte";
  import EraSelect from "./EraSelect.svelte";
  import ModalMenu from "./ModalMenu.svelte";

  let { title }: { title: string } = $props();
  const hint = (a: ShortcutAction) => (settings.value.shortcuts ? shortcutLabel(SHORTCUTS.find((s) => s.action === a)!.keys) : "");
</script>

<header class="top" data-testid="main-topbar">
  <h1>{title}</h1>
  {#if campaign.undoAvailable}<button type="button" onclick={() => campaign.undoRemoval()}>Undo removal</button>{/if}
  {#if campaign.saveFailed}<span role="alert">Campaign not saved</span>{/if}
  <div class="top__actions" role="toolbar" aria-label="Tools">
    <EraSelect />
    <ModalMenu />
    <button type="button" aria-label="Search" title="Search all rules" data-testid="open-search" onclick={() => ui.openSearch()}>
      <Search size={18} aria-hidden="true" /><span class="lbl lbl-1">Search</span>{#if hint("search")}<kbd>{hint("search")}</kbd>{/if}
    </button>
    <button type="button" aria-label="Notes" title="Session notes" data-testid="open-notes" onclick={() => ui.openNotes()}>
      <NotebookPen size={18} aria-hidden="true" /><span class="lbl lbl-1">Notes</span>{#if hint("notes")}<kbd>{hint("notes")}</kbd>{/if}
    </button>
    <button type="button" aria-label="Cast" title="Cast player-facing images to a second display" data-testid="open-cast" onclick={() => ui.openCast()}>
      <MonitorPlay size={18} aria-hidden="true" /><span class="lbl lbl-1">Cast</span>{#if hint("cast")}<kbd>{hint("cast")}</kbd>{/if}
    </button>
    <button type="button" class="primary" aria-label="Dice Tray" title="Open the dice tray" data-testid="open-dice" onclick={() => ui.openDice()}>
      <Dices size={18} aria-hidden="true" /><span class="lbl lbl-2">Dice Tray</span>{#if hint("dice")}<kbd>{hint("dice")}</kbd>{/if}
    </button>
  </div>
</header>

<style>
  .top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    flex: 0 0 var(--toolbar-height);
    padding: 0 var(--space-4);
    border-bottom: 1px solid var(--color-line);
    background: color-mix(in srgb, var(--color-panel) 92%, transparent);
  }
  h1 {
    margin: 0;
    font-size: var(--text-lg);
  }
  .top__actions {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .top__actions > button {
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
  .top__actions > button:hover {
    background: var(--color-panel-raised);
  }
  .top__actions > .primary {
    border-color: var(--accent);
    background: var(--accent);
    color: var(--on-accent);
  }
  .top__actions > .primary:hover {
    background: var(--accent-hover);
  }
  .top__actions > button kbd {
    color: var(--color-text-muted);
  }
  /* On the red Dice Tray button the hint must stay readable. */
  .top__actions > .primary kbd {
    border-color: color-mix(in srgb, var(--on-accent) 35%, transparent);
    background: transparent;
    color: var(--on-accent);
  }
  @media (max-width: 1440px) {
    kbd {
      display: none;
    }
  }
  @media (max-width: 1280px) {
    .top {
      padding: 0 var(--space-2);
    }
    h1 {
      font-size: var(--text-base);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }
</style>
