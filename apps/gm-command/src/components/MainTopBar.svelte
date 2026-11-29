<script lang="ts">
  /** Top bar of the main program (the GM Screen has its own toolbar). */
  import { Dices, NotebookPen, Search } from "lucide-svelte";
  import { SHORTCUTS, shortcutLabel, type ShortcutAction } from "../lib/shortcuts";
  import { settings } from "../lib/settings.svelte";
  import { ui } from "../lib/ui.svelte";
  import EraSelect from "./EraSelect.svelte";
  import ModalMenu from "./ModalMenu.svelte";

  let { title }: { title: string } = $props();
  const hint = (a: ShortcutAction) => (settings.value.shortcuts ? shortcutLabel(SHORTCUTS.find((s) => s.action === a)!.keys) : "");
</script>

<header class="top" data-testid="main-topbar">
  <h1>{title}</h1>
  <div class="top__actions" role="toolbar" aria-label="Tools">
    <EraSelect />
    <ModalMenu />
    <button type="button" data-testid="open-search" onclick={() => ui.openSearch()}>
      <Search size={18} aria-hidden="true" /><span>Search</span>{#if hint("search")}<kbd>{hint("search")}</kbd>{/if}
    </button>
    <button type="button" data-testid="open-notes" onclick={() => ui.openNotes()}>
      <NotebookPen size={18} aria-hidden="true" /><span>Notes</span>{#if hint("notes")}<kbd>{hint("notes")}</kbd>{/if}
    </button>
    <button type="button" class="primary" data-testid="open-dice" onclick={() => ui.openDice()}>
      <Dices size={18} aria-hidden="true" /><span>Dice Tray</span>{#if hint("dice")}<kbd>{hint("dice")}</kbd>{/if}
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
  kbd {
    color: inherit;
    opacity: 0.75;
    font-size: var(--text-xs);
  }
  @media (max-width: 1100px) {
    kbd {
      display: none;
    }
  }
  @media (max-width: 900px) {
    .top__actions > button span {
      display: none;
    }
  }
</style>
