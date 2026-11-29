<script lang="ts">
  /**
   * Blackbox GM Command — GM Screen (Block 01).
   *
   * A plain, readable GM screen: verified reference columns in the middle, an
   * index on the left, a check helper and notes on the right. The dice tray
   * opens as a modal from the toolbar (or D), and the screen can go
   * fullscreen and back (F / Esc).
   */
  import { onMount } from "svelte";
  import { diceTray } from "@blackbox/dice-tray";
  import { panel, reference } from "@blackbox/rules";
  import Toolbar from "./components/Toolbar.svelte";
  import ReferenceIndex from "./components/ReferenceIndex.svelte";
  import ReferenceColumn from "./components/ReferenceColumn.svelte";
  import SidePanel from "./components/SidePanel.svelte";
  import SettingsDialog from "./components/SettingsDialog.svelte";
  import DiceTrayModal from "./components/DiceTrayModal.svelte";
  import { settings } from "./lib/settings.svelte";
  import { fullscreen } from "./lib/fullscreen.svelte";
  import { isTyping, shortcutFor } from "./lib/shortcuts";

  let settingsOpen = $state(false);

  const s = $derived(settings.value);
  const visiblePanels = $derived(
    s.panels.filter((slot) => slot.visible).flatMap((slot) => {
      const p = panel(slot.id);
      return p ? [p] : [];
    }),
  );
  const columns = $derived(
    [s.showIndex ? "minmax(150px, 180px)" : null, "minmax(0, 1fr)", s.showSide ? "minmax(240px, 280px)" : null]
      .filter(Boolean)
      .join(" "),
  );

  $effect(() => {
    void s.accent;
    void s.textSize;
    settings.apply();
  });

  function openDice() {
    if (diceTray.isOpen) return;
    settingsOpen = false;
    diceTray.open("expanded");
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      // Dialogs and the tray handle Escape from inside first; this catches
      // the rest (focus on the page behind the tray, or the fallback fullscreen).
      if (diceTray.isOpen) diceTray.close();
      else if (!settingsOpen && fullscreen.active && fullscreen.fallback) fullscreen.exit();
      return;
    }
    if (!s.shortcuts || event.repeat || isTyping(event.target) || settingsOpen || diceTray.isOpen) return;
    const action = shortcutFor(event);
    if (!action) return;
    event.preventDefault();
    if (action === "dice") openDice();
    else if (action === "fullscreen") fullscreen.toggle();
    else if (action === "index") settings.update({ showIndex: !s.showIndex });
    else if (action === "side") settings.update({ showSide: !s.showSide });
  }

  onMount(() => fullscreen.listen());
</script>

<svelte:window onkeydown={onKeydown} />

<div class="gm" class:gm--fullscreen={fullscreen.active} data-testid="gm-screen">
  <Toolbar
    fullscreen={fullscreen.active}
    showIndex={s.showIndex}
    showSide={s.showSide}
    shortcuts={s.shortcuts}
    onDice={openDice}
    onSettings={() => (settingsOpen = true)}
    onFullscreen={() => fullscreen.toggle()}
    onToggleIndex={() => settings.update({ showIndex: !s.showIndex })}
    onToggleSide={() => settings.update({ showSide: !s.showSide })}
  />

  <div class="gm__body" style:grid-template-columns={columns}>
    {#if s.showIndex}
      <ReferenceIndex panels={visiblePanels} />
    {/if}

    <main class="gm__screen" style:--columns={Math.max(visiblePanels.length, 1)} aria-label="Reference panels">
      {#each visiblePanels as p (p.id)}
        <ReferenceColumn panel={p} />
      {:else}
        <div class="gm__empty">
          <p>All reference panels are hidden.</p>
          <button type="button" onclick={() => (settingsOpen = true)}>Open Settings</button>
        </div>
      {/each}
    </main>

    {#if s.showSide}
      <SidePanel />
    {/if}
  </div>

  {#if !fullscreen.active}
    <footer class="gm__footer">
      Reference tables from {reference.source.repo} @ {reference.source.commit.slice(0, 7)} (GM-01 to GM-04). Numbers marked
      provisional in the rules stay provisional until playtested.
    </footer>
  {/if}
</div>

{#if settingsOpen}
  <SettingsDialog onClose={() => (settingsOpen = false)} />
{/if}

<DiceTrayModal />

<style>
  .gm {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
    background: var(--color-bg);
  }
  .gm__body {
    display: grid;
    flex: 1;
    gap: var(--space-2);
    min-height: 0;
    padding: var(--space-2);
  }
  .gm__screen {
    display: grid;
    grid-template-columns: repeat(var(--columns), minmax(215px, 1fr));
    gap: var(--space-2);
    min-width: 0;
    min-height: 0;
    overflow-x: auto;
    overflow-y: hidden;
  }
  .gm__empty {
    display: grid;
    place-content: center;
    gap: var(--space-2);
    color: var(--color-text-muted);
    text-align: center;
  }
  .gm__empty button {
    padding: 6px 12px;
    border: 1px solid var(--color-line);
    border-radius: var(--radius-s);
    background: transparent;
    cursor: pointer;
  }
  .gm__footer {
    flex: none;
    padding: 4px var(--space-3) 6px;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }
  @media (max-width: 900px) {
    .gm__body {
      grid-template-columns: minmax(0, 1fr) !important;
      overflow-y: auto;
      scrollbar-width: none;
    }
    .gm__body::-webkit-scrollbar {
      display: none;
    }
    .gm__screen {
      grid-template-columns: minmax(0, 1fr);
      overflow: visible;
    }
    .gm__screen :global(.leaf) {
      max-height: 80vh;
    }
  }
</style>
