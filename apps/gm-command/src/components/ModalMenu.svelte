<script lang="ts">
  /** "Quick reference" menu: the GM-05 to GM-10 modals, each one click away. */
  import { BookOpen } from "lucide-svelte";
  import { reference } from "@blackbox/rules";
  import { SHORTCUTS, shortcutLabel } from "../lib/shortcuts";
  import { MODAL_SECTIONS } from "../lib/sections";
  import { settings } from "../lib/settings.svelte";
  import { ui } from "../lib/ui.svelte";

  let open = $state(false);
  let root: HTMLElement;
  const keyFor = (id: string) => SHORTCUTS.find((s) => s.action === `modal:${id}`)?.keys ?? "";

  const campaignKey = (id: string) => SHORTCUTS.find((s) => s.action === `campaign:${id}`)?.keys ?? "";

  function pick(id: string) {
    open = false;
    ui.openReference(id);
  }
  function pickCampaign(id: string) {
    open = false;
    ui.openCampaign(id);
  }
  function onWindowPointer(event: PointerEvent) {
    if (open && !root.contains(event.target as Node)) open = false;
  }
  function onKeydown(event: KeyboardEvent) {
    if (event.key === "Escape" && open) {
      event.stopPropagation();
      open = false;
    }
  }
</script>

<svelte:window onpointerdown={onWindowPointer} />

<div class="menu" bind:this={root} onkeydown={onKeydown} role="presentation">
  <button
    type="button"
    class="menu__button"
    aria-haspopup="true"
    aria-expanded={open}
    data-testid="open-quick-reference"
    aria-label="Quick reference" title="Quick reference modals"
    onclick={() => (open = !open)}
  >
    <BookOpen size={18} aria-hidden="true" />
    <span class="lbl lbl-1">Quick reference</span>
  </button>
  {#if open}
    <ul class="menu__list" data-testid="quick-reference-menu">
      <li class="menu__group" aria-hidden="true">Rules</li>
      {#each reference.modals as m (m.id)}
        <li>
          <button type="button" data-testid="menu-{m.id}" onclick={() => pick(m.id)}>
            <span>{m.title}</span>
            {#if settings.value.shortcuts && keyFor(m.id)}<kbd>{shortcutLabel(keyFor(m.id))}</kbd>{/if}
          </button>
        </li>
      {/each}
      <li class="menu__group" aria-hidden="true">Campaign</li>
      {#each MODAL_SECTIONS as s (s.id)}
        <li>
          <button type="button" data-testid="menu-campaign-{s.id}" onclick={() => pickCampaign(s.id)}>
            <span>{s.title}</span>
            {#if settings.value.shortcuts}<kbd>{shortcutLabel(campaignKey(s.id))}</kbd>{/if}
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .menu {
    position: relative;
  }
  .menu__button {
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
  .menu__button:hover {
    background: var(--color-panel-raised);
  }
  .menu__list {
    position: absolute;
    top: calc(100% + 4px);
    right: 0;
    z-index: var(--z-modal);
    min-width: 230px;
    margin: 0;
    padding: 4px;
    list-style: none;
    border: 1px solid var(--color-line);
    border-radius: var(--radius-s);
    background: var(--color-panel);
    box-shadow: 0 8px 24px rgb(0 0 0 / 0.45);
  }
  .menu__group {
    padding: 6px 10px 2px;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .menu__list {
    max-height: calc(100dvh - 80px);
    overflow-y: auto;
  }
  .menu__list button {
    display: flex;
    width: 100%;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding: 8px 10px;
    border: 0;
    border-radius: var(--radius-s);
    background: transparent;
    color: var(--color-text);
    font-size: var(--text-sm);
    text-align: left;
    cursor: pointer;
  }
  .menu__list button:hover,
  .menu__list button:focus-visible {
    background: var(--color-panel-raised);
  }
  kbd {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }
</style>
