<script lang="ts">
  /**
   * The finished-character viewer: all five pages at a readable size, with zoom, page navigation,
   * an edit mode that changes the character (saved as you type), and print or save as PDF.
   */
  import { ChevronLeft, ChevronRight, Minus, Pencil, Plus, Printer, X } from "lucide-svelte";
  import { onMount, setContext, tick } from "svelte";
  import type { Character } from "@blackbox/sheet-ui";
  import PrintSheet from "./PrintSheet.svelte";
  import RandomFillButton from "./RandomFillButton.svelte";
  import { printOnly } from "../lib/print";
  import { nav } from "../lib/nav.svelte";
  import { settings } from "../lib/settings.svelte";
  import { SHEET_EDIT, type SheetEdit } from "../lib/sheetEdit";

  let { c, onClose, inline = false, editingStart = false, hideClose = false }: { c: Character; onClose: () => void; inline?: boolean; editingStart?: boolean; hideClose?: boolean } = $props();

  const TITLES = ["Character Sheet", "Competencies & Advancement", "Equipment & Combat", "Finances & Resources", "Character Dossier"];
  /** The width a sheet page is laid out at (a Letter page minus margins, in CSS pixels); zoom scales it. */
  const NATURAL = 768;

  let view = $state<"all" | 1 | 2 | 3 | 4 | 5>("all");
  // svelte-ignore state_referenced_locally
  let editing = $state(editingStart);
  let fit = $state(settings.sheetZoom === "fit");
  let zoom = $state(1);
  let areaWidth = $state(0);
  let area = $state<HTMLElement | undefined>();
  const measure = () => { const w = area?.clientWidth || document.documentElement.clientWidth || 0; areaWidth = w > 0 ? w : NATURAL + 32; };
  let stage = $state<HTMLElement | undefined>();
  let dialog = $state<HTMLElement | undefined>();

  setContext<SheetEdit>(SHEET_EDIT, { get on() { return editing; } });

  const fitZoom = $derived(Math.min(1.5, Math.max(0.3, (areaWidth - 32) / NATURAL)));
  const shown = $derived(fit ? fitZoom : zoom);
  const pages = $derived(view === "all" ? [1, 2, 3, 4, 5] : [view]);
  const page = $derived(view === "all" ? 0 : view);

  const setZoom = (z: number) => { fit = false; zoom = Math.min(2.5, Math.max(0.3, Math.round(z * 100) / 100)); };
  const go = (n: number) => { if (n >= 1 && n <= 5) view = n as 1 | 2 | 3 | 4 | 5; };

  async function print(which: number[]) {
    editing = false;
    view = which.length === 1 ? (which[0] as 1 | 2 | 3 | 4 | 5) : "all";
    await tick();
    if (stage) printOnly(stage, undefined, `${c.name.trim() || "Character"} - Character Sheet`);
  }

  function onKey(e: KeyboardEvent) {
    const typing = (e.target as HTMLElement | null)?.closest("input, textarea, select");
    if (e.key === "Escape") { e.stopPropagation(); onClose(); return; }
    if (typing) return;
    if (e.key === "ArrowLeft") go(page - 1);
    else if (e.key === "ArrowRight") go(page + 1);
    else if (e.key === "+" || e.key === "=") setZoom(shown + 0.1);
    else if (e.key === "-") setZoom(shown - 0.1);
    else if (e.key === "0") fit = true;
  }

  onMount(() => {
    const previous = document.activeElement as HTMLElement | null;
    dialog?.focus();
    measure();
    window.addEventListener("resize", measure);
    // A phone WebView can report a zero width at mount, which used to fall back to a desktop-sized page. Watch the area itself.
    const ro = typeof ResizeObserver === "function" && area ? new ResizeObserver(measure) : null;
    if (ro && area) ro.observe(area);
    requestAnimationFrame(measure);
    return () => { ro?.disconnect(); window.removeEventListener("resize", measure); previous?.focus?.(); };
  });
</script>

<div class="viewer" class:inline role="dialog" aria-modal={!inline} aria-label="Character sheet viewer" tabindex="-1" bind:this={dialog} onkeydown={onKey} data-testid="sheet-viewer">
  <header class="bar no-print" class:stick={inline && !editingStart}>
    <strong class="title">{c.name.trim() || "Character"}</strong>
    <nav class="tabs" aria-label="Pages">
      <button type="button" class="tab" aria-pressed={view === "all"} data-testid="viewer-all" onclick={() => (view = "all")}>All pages</button>
      {#each TITLES as t, i (t)}
        <button type="button" class="tab" aria-pressed={view === i + 1} title={t} data-testid={`viewer-page-${i + 1}`} onclick={() => go(i + 1)}>{i + 1}</button>
      {/each}
    </nav>
    <span class="group" role="group" aria-label="Page">
      <button type="button" class="icon" aria-label="Previous page" disabled={page <= 1} data-testid="viewer-prev" onclick={() => go(page - 1)}><ChevronLeft size={18} /></button>
      <button type="button" class="icon" aria-label="Next page" disabled={page === 0 || page >= 5} data-testid="viewer-next" onclick={() => go(page + 1)}><ChevronRight size={18} /></button>
    </span>
    <span class="group" role="group" aria-label="Zoom">
      <button type="button" class="icon" aria-label="Zoom out" data-testid="viewer-zoom-out" onclick={() => setZoom(shown - 0.1)}><Minus size={18} /></button>
      <span class="pct" data-testid="viewer-zoom">{Math.round(shown * 100)}%</span>
      <button type="button" class="icon" aria-label="Zoom in" data-testid="viewer-zoom-in" onclick={() => setZoom(shown + 0.1)}><Plus size={18} /></button>
      <button type="button" class="plain small" aria-pressed={fit} data-testid="viewer-fit" onclick={() => (fit = true)}>Fit width</button>
    </span>
    <span class="spacer"></span>
    {#if inline && !editingStart}<button type="button" class="plain" data-testid="viewer-open-editor" onclick={() => nav.go("editor")}><Pencil size={16} aria-hidden="true" /> Open editor</button>{/if}
    <RandomFillButton {c} />
    <button type="button" class="plain" aria-pressed={editing} data-testid="viewer-edit" onclick={() => (editing = !editing)}><Pencil size={16} aria-hidden="true" /> {editing ? "Done editing" : "Edit sheets"}</button>
    <button type="button" class="primary" data-testid="viewer-print-all" onclick={() => print([1, 2, 3, 4, 5])}><Printer size={16} aria-hidden="true" /> Print or save all as PDF</button>
    {#if page}<button type="button" class="plain" data-testid="viewer-print-page" onclick={() => print([page])}>Page {page} only</button>{/if}
    {#if !hideClose}<button type="button" class="icon" aria-label={inline ? "Back to the dashboard" : "Close viewer"} data-testid="viewer-close" onclick={onClose}><X size={18} /></button>{/if}
  </header>
  {#if editing}
    <p class="note no-print" data-testid="viewer-edit-note">Editing: click any highlighted box to change it. Changes save to the character as you type. Points, skills, gear and other rule-driven numbers are changed on their steps; Page 2 is filled in from the competencies.</p>
  {/if}
  <div class="area" bind:this={area}>
    <div class="stage" bind:this={stage} style:width="{NATURAL}px" style:zoom={shown} data-testid="viewer-stage"><PrintSheet {c} {pages} /></div>
  </div>
</div>

<style>
  .viewer.inline { position: relative; inset: auto; z-index: auto; min-height: 70vh; }
  .viewer { position: fixed; inset: 0; z-index: calc(var(--z-modal, 50) + 5); display: flex; flex-direction: column; background: var(--bg, #111); color: var(--ink, #eee); outline: none; }
  .bar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 8px 12px; border-bottom: 1px solid var(--rule, #444); background: var(--paper, #1c1e21); }
  .title { margin-right: 4px; }
  .bar.stick { position: sticky; top: 0; z-index: 5; }
  .tabs, .group { display: inline-flex; gap: 4px; align-items: center; }
  .tab { padding: 4px 10px; border-radius: var(--radius-m, 8px); border: 1px solid var(--rule, #555); background: transparent; color: inherit; font: inherit; cursor: pointer; }
  .tab[aria-pressed="true"] { background: var(--accent, #b3261e); border-color: var(--accent, #b3261e); color: #fff; }
  .icon { display: inline-grid; place-items: center; width: 30px; height: 30px; border-radius: var(--radius-m, 8px); border: 1px solid var(--rule, #555); background: transparent; color: inherit; cursor: pointer; }
  .icon:disabled { opacity: 0.35; cursor: default; }
  .pct { min-width: 3.4em; text-align: center; font-variant-numeric: tabular-nums; }
  .small { padding: 3px 8px; }
  .small[aria-pressed="true"] { border-color: var(--accent, #b3261e); }
  .spacer { flex: 1; }
  .note { margin: 0; padding: 6px 12px; background: #fff8d6; color: #4a3b00; font-size: var(--text-sm, 13px); border-bottom: 1px solid #b58900; }
  .area { flex: 1; overflow: auto; padding: 16px 0; display: block; }
  .stage { margin: 0 auto; }
  @media print {
    .viewer { position: static; display: block; }
    .stage { zoom: 1 !important; width: auto !important; }
  }
</style>
