<script lang="ts">
  import { X } from "lucide-svelte";
  import emblem from "../assets/bp-emblem-128.png";
  import { toasts, TOAST_MS, type Toast } from "../lib/toast.svelte";

  const timers = new Map<number, ReturnType<typeof setTimeout>>();
  const arm = (t: Toast) => timers.set(t.id, setTimeout(() => toasts.dismiss(t.id), TOAST_MS));
  function hold(id: number) { const h = timers.get(id); if (h) clearTimeout(h); timers.delete(id); }
  function track(_node: HTMLElement, t: Toast) { arm(t); return { destroy: () => hold(t.id) }; }
</script>

<div class="toasts" data-testid="toasts">
  {#each toasts.list as t (t.id)}
    <div class="toast" role="status" data-testid="toast" use:track={t} onmouseenter={() => hold(t.id)} onmouseleave={() => arm(t)}>
      <img class="toast__icon" src={emblem} alt="" />
      {#if t.onClick}
        <button type="button" class="toast__body toast__link" onclick={() => { const go = t.onClick; toasts.dismiss(t.id); go?.(); }}>
          <strong>{t.title}</strong>{#if t.text}<span>{t.text}</span>{/if}
        </button>
      {:else}
        <div class="toast__body"><strong>{t.title}</strong>{#if t.text}<span>{t.text}</span>{/if}</div>
      {/if}
      <button type="button" class="toast__close" aria-label="Dismiss notification" onclick={() => toasts.dismiss(t.id)}><X size={16} aria-hidden="true" /></button>
    </div>
  {/each}
</div>

<style>
  .toasts { position: fixed; top: 12px; right: 12px; left: 12px; margin-left: auto; z-index: 1000; display: flex; flex-direction: column; gap: 8px; max-width: 380px; pointer-events: none; }
  .toast { pointer-events: auto; display: flex; align-items: center; gap: 12px; padding: 12px; background: var(--color-panel); color: var(--color-text); border: 1px solid var(--color-line); border-radius: 14px; box-shadow: 0 6px 18px rgb(0 0 0 / 0.35); }
  .toast__icon { width: 36px; height: 36px; border-radius: 50%; object-fit: cover; flex: none; }
  .toast__body { display: flex; flex-direction: column; flex: 1; min-width: 0; text-align: left; overflow-wrap: anywhere; }
  .toast__body strong { font-size: var(--text-base, 0.9375rem); }
  .toast__body span { font-size: var(--text-sm, 0.8125rem); color: var(--color-text-muted); }
  .toast__link { background: none; border: 0; padding: 0; color: inherit; font: inherit; cursor: pointer; }
  .toast__close { flex: none; display: grid; place-items: center; width: 32px; height: 32px; background: none; border: 0; border-radius: 50%; color: var(--color-text-muted); cursor: pointer; }
</style>
