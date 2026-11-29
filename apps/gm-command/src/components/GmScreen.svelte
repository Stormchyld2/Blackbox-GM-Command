<script lang="ts">
  /**
   * The GM Screen: a full-window mode with no left nav. Verified reference
   * columns in the middle, an index on the left, the check helper on the right,
   * and any pinned reference modals as extra columns. Modals (search, notes,
   * dice, settings, GM-05 to GM-10) are shared with the main program.
   */
  import { onMount } from "svelte";
  import { anyPanel } from "@blackbox/rules";
  import Toolbar from "./Toolbar.svelte";
  import ReferenceIndex from "./ReferenceIndex.svelte";
  import ReferenceColumn from "./ReferenceColumn.svelte";
  import SidePanel from "./SidePanel.svelte";
  import StatusBar from "./StatusBar.svelte";
  import { settings } from "../lib/settings.svelte";
  import { fullscreen } from "../lib/fullscreen.svelte";
  import { nav } from "../lib/nav.svelte";
  import { ui } from "../lib/ui.svelte";

  const s = $derived(settings.value);
  const visiblePanels = $derived(
    [...s.panels.filter((slot) => slot.visible).map((slot) => slot.id), ...s.pinned].flatMap((id) => {
      const p = anyPanel(id);
      return p ? [p] : [];
    }),
  );
  const columns = $derived(
    [s.showIndex ? "minmax(150px, 180px)" : null, "minmax(0, 1fr)", s.showSide ? "minmax(240px, 280px)" : null]
      .filter(Boolean)
      .join(" "),
  );

  async function exitGmScreen() {
    await fullscreen.exit();
    nav.go("campaign");
  }

  onMount(() => fullscreen.listen());
</script>

<div class="gm" class:gm--fullscreen={fullscreen.active} data-testid="gm-screen">
  <Toolbar
    fullscreen={fullscreen.active}
    showIndex={s.showIndex}
    showSide={s.showSide}
    shortcuts={s.shortcuts}
    onExit={exitGmScreen}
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
        <ReferenceColumn panel={p} onUnpin={s.pinned.includes(p.id) ? () => settings.togglePinned(p.id) : undefined} />
      {:else}
        <div class="gm__empty">
          <p>All reference panels are hidden.</p>
          <button type="button" onclick={() => ui.openSettings("gm-screen")}>Open Settings</button>
        </div>
      {/each}
    </main>

    {#if s.showSide}
      <SidePanel />
    {/if}
  </div>

  {#if !fullscreen.active}
    <StatusBar />
  {/if}
</div>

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
