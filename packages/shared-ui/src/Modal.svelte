<script lang="ts">
  /**
   * A plain modal dialog: scrim, centred surface, title bar with a close
   * button. Escape and a click on the scrim close it; focus moves into the
   * dialog when it opens and returns to where it was when it closes.
   */
  import type { Snippet } from "svelte";
  import { onMount } from "svelte";

  let {
    title,
    onClose,
    width = "560px",
    children,
  }: { title: string; onClose: () => void; width?: string; children: Snippet } = $props();

  let surface: HTMLElement;
  const titleId = `modal-${Math.random().toString(36).slice(2, 8)}`;

  onMount(() => {
    const previous = document.activeElement as HTMLElement | null;
    surface.querySelector<HTMLElement>("[data-autofocus], button, input, select")?.focus();
    return () => previous?.focus?.();
  });

  function onKeydown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      event.stopPropagation();
      onClose();
    }
  }
</script>

<div class="bb-modal-scrim" role="presentation" onclick={(e) => e.target === e.currentTarget && onClose()}>
  <div
    bind:this={surface}
    class="bb-modal"
    role="dialog"
    aria-modal="true"
    aria-labelledby={titleId}
    tabindex="-1"
    style:width="min({width}, calc(100vw - 32px))"
    onkeydown={onKeydown}
  >
    <header class="bb-modal__header">
      <h2 id={titleId}>{title}</h2>
      <button type="button" class="bb-modal__close" aria-label="Close" onclick={onClose}>×</button>
    </header>
    <div class="bb-modal__body">
      {@render children()}
    </div>
  </div>
</div>

<style>
  .bb-modal-scrim {
    position: fixed;
    inset: 0;
    z-index: var(--z-modal);
    display: grid;
    place-items: center;
    padding: var(--space-4);
    background: var(--color-scrim);
  }
  .bb-modal {
    display: flex;
    flex-direction: column;
    max-height: calc(100dvh - 32px);
    border: 1px solid var(--color-line);
    border-radius: var(--radius-m);
    background: var(--color-panel);
    box-shadow: 0 12px 32px rgb(0 0 0 / 0.45);
  }
  .bb-modal__header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: var(--space-3) var(--space-3) var(--space-3) var(--space-4);
    border-bottom: 1px solid var(--color-line);
  }
  h2 {
    margin: 0;
    font-size: var(--text-lg);
    font-weight: 600;
  }
  .bb-modal__close {
    width: 32px;
    height: 32px;
    border: 0;
    border-radius: var(--radius-s);
    background: transparent;
    color: var(--color-text-muted);
    font-size: 1.4rem;
    line-height: 1;
    cursor: pointer;
  }
  .bb-modal__close:hover {
    background: var(--color-panel-raised);
    color: var(--color-text);
  }
  .bb-modal__body {
    padding: var(--space-4);
    overflow: auto;
  }
</style>
