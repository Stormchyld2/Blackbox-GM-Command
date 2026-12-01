<script lang="ts">
  /** Blank printable GM forms. Print shows only the form (the app nav and controls are hidden by the print rules). */
  import { Printer } from "lucide-svelte";
  import { FORMS } from "../lib/forms";

  let id = $state(FORMS[0].id);
  let copies = $state(1);
  const form = $derived(FORMS.find((f) => f.id === id) ?? FORMS[0]);
  const count = $derived(Math.min(20, Math.max(1, Math.floor(copies) || 1)));

  function print() {
    window.print();
  }
</script>

<svelte:head>
  {#if form.landscape}
    {@html "<style data-forms-page>@media print { @page { size: letter landscape; margin: 12mm; } }</style>"}
  {:else}
    {@html "<style data-forms-page>@media print { @page { size: letter portrait; margin: 14mm; } }</style>"}
  {/if}
</svelte:head>

<div class="fv" data-testid="forms-view">
  <div class="fv__bar no-print">
    <label>Form
      <select bind:value={id} data-testid="form-select">
        {#each FORMS as f (f.id)}<option value={f.id}>{f.title} ({f.aid})</option>{/each}
      </select>
    </label>
    <label>Copies
      <input type="number" min="1" max="20" bind:value={copies} data-testid="form-copies" />
    </label>
    <button type="button" class="primary" data-testid="form-print" onclick={print}><Printer size={16} aria-hidden="true" /> Print or save as PDF</button>
    <small>Letter size, {form.landscape ? "landscape" : "portrait"}. Fields come from {form.source} in the rules.</small>
  </div>

  {#each Array(count) as _, n (n)}
    <article class="form" data-testid="form-page">
      <h2>{form.title} <span>{form.aid}</span></h2>
      <p class="form__meta">Campaign ______________________ &nbsp; Session ____ &nbsp; Date ______________</p>
      {#if form.kind.type === "fields"}
        <table class="grid">
          <tbody>
            {#each form.kind.fields as label (label)}
              <tr><th scope="row">{label}</th><td></td></tr>
            {/each}
          </tbody>
        </table>
      {:else if form.kind.type === "table"}
        {@const checks = form.kind.checkColumns ?? []}
        <table class="grid grid--rows">
          <thead><tr>{#each form.kind.columns as c (c)}<th scope="col">{c}</th>{/each}</tr></thead>
          <tbody>
            {#each Array(form.kind.rows) as _r, r (r)}
              <tr>{#each form.kind.columns as c (c)}<td class="cell">{#if checks.includes(c)}{c === "Shared bottleneck?" ? "□ Yes □ No" : "□"}{/if}</td>{/each}</tr>
            {/each}
          </tbody>
        </table>
      {:else}
        <div class="inline">
          {#each form.kind.groups as g, gi (gi)}
            <p>{#each g as part (part)}<span>{part}{part.includes("___") || part.includes("□") ? "" : " ____________"}</span>{/each}</p>
          {/each}
        </div>
      {/if}
      {#if form.note}<p class="form__note">{form.note}</p>{/if}
    </article>
  {/each}
</div>

<style>
  .fv { display: grid; gap: var(--space-4); max-width: 1100px; margin: 0 auto; padding: var(--space-4); }
  .fv__bar { display: flex; flex-wrap: wrap; gap: var(--space-3); align-items: end; }
  .fv__bar label { display: grid; gap: 4px; font-size: var(--text-sm); }
  .fv__bar input[type="number"] { width: 5rem; }
  .fv__bar small { flex-basis: 100%; color: var(--color-text-muted); }
  .form { background: #fff; color: #000; padding: 20px 24px; border: 1px solid var(--color-line); break-after: page; }
  .form:last-child { break-after: auto; }
  h2 { margin: 0 0 4px; font-size: 1.3rem; }
  h2 span { font-size: 0.8rem; font-weight: 400; color: #444; }
  .form__meta, .form__note { margin: 6px 0 12px; font-size: 0.85rem; color: #222; }
  .grid { width: 100%; border-collapse: collapse; }
  .grid th, .grid td { border: 1px solid #000; padding: 6px 8px; text-align: left; vertical-align: top; font-size: 0.85rem; }
  .grid tbody th { width: 34%; font-weight: 600; }
  .grid tbody:not(:has(th[scope="row"])) td { height: 30px; }
  .grid td { height: 38px; }
  .grid--rows td.cell { height: 30px; }
  .inline p { display: flex; flex-wrap: wrap; gap: 14px 22px; margin: 0 0 22px; font-size: 0.95rem; }
  @media print {
    .fv { padding: 0; max-width: none; display: block; }
    .form { border: none; padding: 0; }
  }
</style>
