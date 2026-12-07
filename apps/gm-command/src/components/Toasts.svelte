<script lang="ts">
  /** Top-right toast stack: app icon, title, muted subtitle, dismiss X. */
  import { X } from "lucide-svelte";
  import emblem from "../assets/bp-emblem-128.png";
  import { settings } from "../lib/settings.svelte";
  import { toasts, type Toast } from "../lib/toasts.svelte";

  const timers = new Map<number, ReturnType<typeof setTimeout>>();

  function arm(t: Toast) {
    if (t.timeout > 0) timers.set(t.id, setTimeout(() => toasts.dismiss(t.id), t.timeout));
  }
  function hold(id: number) {
    const h = timers.get(id);
    if (h) clearTimeout(h);
    timers.delete(id);
  }
  function track(_node: HTMLElement, t: Toast) {
    arm(t);
    return { destroy: () => hold(t.id) };
  }
</script>

<div class="toasts" data-testid="toasts" data-corner={settings.value.notify.corner}>
  {#each toasts.list as t (t.id)}
    <div
      class="toast"
      class:toast--error={t.kind === "error"}
      role={t.kind === "error" ? "alert" : "status"}
      data-testid="toast"
      data-kind={t.kind}
      use:track={t}
      onmouseenter={() => hold(t.id)}
      onmouseleave={() => arm(t)}
    >
      <img class="toast__icon" src={emblem} alt="" />
      {#if t.onClick}
        <button type="button" class="toast__body toast__body--link" data-testid="toast-open" onclick={() => { const go = t.onClick; toasts.dismiss(t.id); go?.(); }}>
          <strong class="toast__title">{t.title}</strong>
          {#if t.text}<span class="toast__text">{t.text}</span>{/if}
        </button>
      {:else}
        <div class="toast__body">
          <strong class="toast__title">{t.title}</strong>
          {#if t.text}<span class="toast__text">{t.text}</span>{/if}
        </div>
      {/if}
      {#if t.action}<button type="button" class="toast__action" data-testid="toast-action" onclick={() => { const run = t.action?.run; toasts.dismiss(t.id); run?.(); }}>{t.action.label}</button>{/if}
      <button type="button" class="toast__close" aria-label="Dismiss notification" onclick={() => toasts.dismiss(t.id)}><X size={16} aria-hidden="true" /></button>
    </div>
  {/each}
</div>

<style>
  .toasts {
    position: fixed;
    top: var(--space-4);
    right: var(--space-4);
    z-index: calc(var(--z-modal) + 50);
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    width: min(380px, calc(100vw - 2 * var(--space-4)));
    pointer-events: none;
  }
  .toasts[data-corner="top-left"] { right: auto; left: var(--space-4); }
  .toasts[data-corner="bottom-right"] { top: auto; bottom: var(--space-4); flex-direction: column-reverse; }
  .toasts[data-corner="bottom-left"] { top: auto; right: auto; bottom: var(--space-4); left: var(--space-4); flex-direction: column-reverse; }
  .toast {
    pointer-events: auto;
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-3) var(--space-3) var(--space-3);
    background: var(--color-panel-raised);
    border: 1px solid var(--color-line);
    border-radius: 14px;
    color: var(--color-text);
    box-shadow: 0 6px 18px rgb(0 0 0 / 0.45);
  }
  .toast--error { border-color: var(--bb-crimson); }
  .toast__icon { width: 36px; height: 36px; border-radius: 50%; object-fit: cover; flex: none; background: var(--color-bg); }
  .toast__body { display: flex; flex-direction: column; min-width: 0; flex: 1; }
  .toast__title { font-size: var(--text-base); font-weight: 600; overflow-wrap: anywhere; }
  .toast__text { font-size: var(--text-sm); color: var(--color-text-muted); overflow-wrap: anywhere; }
  .toast__body--link { background: none; border: 0; padding: 0; color: inherit; font: inherit; text-align: left; cursor: pointer; }
  .toast__body--link:hover .toast__title { text-decoration: underline; }
  .toast__body--link:focus-visible, .toast__action:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 2px; }
  .toast__action {
    flex: none; padding: 4px 12px; border-radius: 999px; cursor: pointer; font: inherit; font-size: var(--text-sm); font-weight: 600;
    background: none; color: var(--accent-text); border: 1px solid var(--color-line);
  }
  .toast__action:hover { background: var(--color-line-soft); }
  .toast__close {
    flex: none; display: grid; place-items: center; width: 28px; height: 28px;
    background: none; border: 0; border-radius: 50%; color: var(--color-text-muted); cursor: pointer;
  }
  .toast__close:hover { color: var(--color-text); background: var(--color-line-soft); }
  .toast__close:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 1px; }
</style>
