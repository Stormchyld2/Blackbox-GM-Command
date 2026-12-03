<script lang="ts">
  import { Download, Eye, Printer } from "lucide-svelte";
  import { campaignContext, characters } from "../lib/creator.svelte";
  import { reviewFindings } from "../lib/wizard";
  import { characterFile, characterFileName, saveTextFile } from "../lib/files";
  import PrintSheet from "../components/PrintSheet.svelte";
  import SheetViewer from "../components/SheetViewer.svelte";
  import CheckPanel from "../components/CheckPanel.svelte";
  import { printOnly } from "../lib/print";
  let sheet = $state<HTMLElement | undefined>();
  /** Pages shown and printed; pregens and Quick NPCs default to page 1 only. */
  const ALL = [1, 2, 3, 4, 5];
  let chosen = $state<Record<string, number[]>>({});

  const c = $derived(characters.selected);
  const pages = $derived(c ? (chosen[c.id] ?? (c.origin === "pc" ? ALL : [1])) : ALL);
  const togglePage = (n: number) => { if (c) chosen = { ...chosen, [c.id]: pages.includes(n) ? pages.filter((p) => p !== n) : [...pages, n].sort() }; };
  const findings = $derived(c ? reviewFindings(c) : []);
  let confirmStart = $state(false);
  let viewing = $state(false);
  /** The sheet pages are laid out at a Letter page's width; on a narrow screen they are scaled down to fit it (print is unaffected). */
  const NATURAL = 768;
  let boxWidth = $state(0);
  const fit = $derived(boxWidth > 0 && boxWidth < NATURAL ? Math.max(0.3, boxWidth / NATURAL) : 1);
  const errors = $derived(findings.filter((f) => f.severity === "error"));
</script>

{#if c}
  <div class="checklist no-print" data-testid="review-checklist">
    {#if findings.length === 0}
      <p class="ok" data-testid="review-ok">Nothing is over budget or incomplete.</p>
    {:else}
      <p><strong>{errors.length}</strong> to fix, <strong>{findings.length - errors.length}</strong> to check.</p>
      <ul>{#each findings as f (f.step + f.message)}<li class={f.severity}><b>{f.step}:</b> {f.message}</li>{/each}</ul>
    {/if}
  </div>
  {#if campaignContext.file?.optionalRules.trim()}
    <div class="rules no-print" data-testid="review-campaign-rules"><strong>Optional rules in “{campaignContext.file.name || "this campaign"}”</strong>: the app does not apply these. Check them with the GM.<pre>{campaignContext.file.optionalRules}</pre></div>
  {/if}
  <div class="actions no-print">
    <button type="button" class="primary" data-testid="open-viewer" onclick={() => (viewing = true)}><Eye size={16} aria-hidden="true" /> View and edit sheets</button>
    <button type="button" class="plain" data-testid="export" onclick={() => saveTextFile(characterFileName(c), characterFile(c))}><Download size={16} aria-hidden="true" /> Export character file</button>
    <button type="button" class="plain" data-testid="print" onclick={() => sheet && printOnly(sheet, undefined, `${c.name.trim() || "Character"} - Character Sheet`)}><Printer size={16} aria-hidden="true" /> Print or save as PDF</button>
    <span class="pages" data-testid="page-picker">Pages: {#each ALL as n (n)}<label><input type="checkbox" data-testid={`page-${n}`} checked={pages.includes(n)} onchange={() => togglePage(n)} /> {n}</label>{/each}</span>
    <span class="hint">Saved on this device automatically. The exported file imports into GM Command's Party.</span>
  </div>
  {#if !c.playStarted}
    <div class="start no-print" data-testid="start-play">
      {#if !confirmStart}
        <button type="button" class="plain" data-testid="start-play-btn" onclick={() => (confirmStart = true)}>Start play with this character</button>
      {:else}
        <span>Creation choices lock when play starts, and only the GM can fix them afterwards (with a logged note). Start play?</span>
        <button type="button" class="primary" data-testid="start-play-confirm" onclick={() => { characters.startPlay(c.id); confirmStart = false; }}>Yes, start play</button>
        <button type="button" class="plain" onclick={() => (confirmStart = false)}>Not yet</button>
      {/if}
    </div>
  {/if}
  {#if viewing}<SheetViewer {c} onClose={() => (viewing = false)} />{/if}
  <CheckPanel {c} />
  <div class="fitbox" bind:clientWidth={boxWidth}><div bind:this={sheet} class="print-target" style:zoom={fit}><PrintSheet {c} {pages} /></div></div>
{/if}

<style>
  /* The printed sheet keeps its page layout; on a narrow screen it scrolls inside its own box, never the whole page. */
  .fitbox { max-width: 100%; min-width: 0; }
  .print-target { max-width: 100%; overflow-x: auto; }
  @media print { .print-target { overflow: visible; zoom: 1 !important; } }
  .pages { display: inline-flex; gap: 8px; align-items: center; font-size: var(--text-sm); }
  .checklist ul { margin: 0; padding-left: 18px; font-size: var(--text-sm); }
  .checklist .error { color: var(--accent-text); }
  .checklist .warning { color: var(--ink-muted); }
  .rules { padding: 8px 10px; border: 1px solid var(--rule); background: var(--paper); font-size: var(--text-sm); }
  .rules pre { margin: 4px 0 0; white-space: pre-wrap; font: inherit; }
  .ok { margin: 0; color: var(--ok); font-weight: 600; }
  .actions { display: flex; gap: var(--space-2); align-items: center; flex-wrap: wrap; }
  .start { display: flex; gap: var(--space-2); align-items: center; flex-wrap: wrap; font-size: var(--text-sm); }
  .hint { color: var(--ink-muted); font-size: var(--text-sm); }
</style>
