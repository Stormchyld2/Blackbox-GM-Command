<script lang="ts">
  /**
   * One page of the printed sheet: Jason's banner with the page title, then panels on a dark page.
   * The page rules (panels, tables, field lines) are defined here once for every page.
   */
  import type { Snippet } from "svelte";
  import SheetBanner from "../SheetBanner.svelte";
  let { title, n, children }: { title: string; n: number; children: Snippet } = $props();
</script>

<section class="sp" data-testid={`sheet-page-${n}`} data-page={n}>
  <SheetBanner {title} />
  <div class="sp__body">{@render children()}</div>
</section>

<style>
  .sp { background: #1c1e21; color: #111; padding: 0 0 10px; break-after: page; page-break-after: always; -webkit-print-color-adjust: exact; print-color-adjust: exact; font-size: 11px; }
  .sp:last-child { break-after: auto; page-break-after: auto; }
  .sp__body { display: grid; gap: 8px; padding: 8px 10px 0; grid-template-columns: repeat(12, minmax(0, 1fr)); align-items: start; }
  /* Shared page vocabulary: spans, field lines, tables and tick boxes used inside every panel. */
  .sp :global(.s12) { grid-column: span 12; }
  .sp :global(.s7) { grid-column: span 7; }
  .sp :global(.s6) { grid-column: span 6; }
  .sp :global(.s5) { grid-column: span 5; }
  .sp :global(.s4) { grid-column: span 4; }
  .sp :global(.s8) { grid-column: span 8; }
  .sp :global(.f) { display: flex; gap: 6px; align-items: baseline; margin: 3px 0; }
  .sp :global(.f > b) { white-space: nowrap; font-weight: 700; }
  .sp :global(.f > span) { flex: 1; min-height: 1.2em; border-bottom: 1px solid #555; padding: 0 2px; }
  .sp :global(.lines) { min-height: 5.5em; background-image: repeating-linear-gradient(transparent 0, transparent 1.45em, #666 1.45em, #666 calc(1.45em + 1px)); white-space: pre-wrap; line-height: 1.45em; }
  .sp :global(table) { width: 100%; border-collapse: collapse; font-size: 10px; }
  .sp :global(th) { background: #d7d9dc; border: 1px solid #888; padding: 2px 3px; text-align: left; font-weight: 700; }
  .sp :global(td) { border: 1px solid #aaa; padding: 2px 3px; height: 1.55em; vertical-align: top; }
  .sp :global(td.r), .sp :global(th.r) { text-align: right; }
  .sp :global(.box) { display: inline-block; width: 0.9em; height: 0.9em; border: 1px solid #222; vertical-align: -1px; margin-right: 3px; text-align: center; line-height: 0.85em; font-size: 0.9em; }
  .sp :global(.box.on) { background: #222; color: #fff; }
  .sp :global(.row) { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; }
  .sp :global(.big) { font-size: 1.6em; font-weight: 800; }
  .sp :global(.cell) { text-align: center; border: 1px solid #888; padding: 3px; }
  .sp :global(.cell small) { display: block; font-size: 0.8em; letter-spacing: 0.06em; text-transform: uppercase; color: #333; }
  .sp :global(.grid) { display: grid; gap: 4px; }
  .sp :global(.muted) { color: #555; }
</style>
