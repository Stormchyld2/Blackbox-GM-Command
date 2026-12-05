<script lang="ts">
  import { undoReplacesConfirm } from "../lib/toasts.svelte";
  /**
   * One editor for every campaign list. Full size in the Campaign tab, compact
   * (collapsed rows) in GM Screen modals and pinned columns. Both edit the same
   * record in the campaign store.
   */
  import { PRINTABLE_COLLECTIONS, printCampaignRecords } from "../lib/campaignPrint";
  import { Plus, Trash2, Printer } from "lucide-svelte";
  import { campaign } from "../lib/campaign.svelte";
  import HandoutImages from "./HandoutImages.svelte";
  import { COLLECTION_BY_KEY, type CollectionKey, type Field, type Item } from "../lib/collections";

  let { collection, compact = false }: { collection: CollectionKey; compact?: boolean } = $props();
  const spec = $derived(COLLECTION_BY_KEY[collection]);
  const items = $derived(campaign.value[collection] as Item[]);
  let filter = $state("");
  let printError = $state("");
  async function printRecords(records: Item[]) {
    printError = "";
    try { await printCampaignRecords(campaign.value.name, collection, records); }
    catch (e) { printError = e instanceof Error ? e.message : "Printing failed."; }
  }
  let opened = $state<string | null>(null);

  const shown = $derived(
    filter.trim()
      ? items.filter((i) => Object.values(i).join(" ").toLowerCase().includes(filter.trim().toLowerCase()))
      : items,
  );
  const warnings = $derived(spec.warnings?.(items) ?? []);

  function add() {
    opened = campaign.add(collection);
  }
  function set(item: Item, field: Field, value: string | number | boolean) {
    campaign.edit(collection, item.id, { [field.key]: value });
  }
  function onNumber(item: Item, field: Field, raw: string) {
    const n = Number(raw);
    if (raw === "" || !Number.isFinite(n)) return;
    set(item, field, Math.min(field.max ?? Infinity, Math.max(field.min ?? -Infinity, Math.floor(n))));
  }
</script>

<div class="ce" class:ce--compact={compact} data-testid="collection-{collection}">
  {#each warnings as w (w)}
    <p class="ce__warn" role="status" data-testid="collection-warning">{w}</p>
  {/each}
  {#if printError}<p role="alert">{printError}</p>{/if}
  <div class="ce__bar">
    {#if PRINTABLE_COLLECTIONS.includes(collection)}<button type="button" data-testid="print-collection" onclick={() => printRecords(shown)}><Printer size={15} aria-hidden="true" /> Print shown (GM)</button>{/if}
    {#if items.length > 4 || filter}
      <input type="search" class="ce__filter" placeholder="Filter" aria-label="Filter {spec.title}" bind:value={filter} />
    {/if}
    <button type="button" class="ce__add" data-testid="add-{spec.testId}" onclick={add}>
      <Plus size={15} aria-hidden="true" /> Add {spec.singular}
    </button>
  </div>

  {#each shown as item (item.id)}
    <details class="rec" id="rec-{item.id}" data-testid="{spec.testId}-row" open={!compact || opened === item.id}>
      <summary>
        <span class="rec__title">{spec.summary(item) || "Untitled"}</span>
        {#each spec.badges?.(item) ?? [] as b (b)}<span class="rec__badge">{b}</span>{/each}
      </summary>
      <div class="rec__fields">
        {#each spec.fields.filter((x) => !x.hidden) as f (f.key)}
          <label class:wide={f.wide || f.type === "long"} class:check={f.type === "bool"}>
            <span>{f.label}</span>
            {#if f.type === "long"}
              <textarea rows="3" value={String(item[f.key] ?? "")} oninput={(e) => set(item, f, e.currentTarget.value)}></textarea>
            {:else if collection === "npcs" && f.key === "faction"}
              <select aria-label="Linked faction" value={String(item.factionId ?? "")} onchange={(e) => { const id = e.currentTarget.value; const faction = campaign.value.factions.find(x => x.id === id); campaign.edit("npcs", item.id, { factionId: id, faction: faction?.name ?? String(item.faction ?? "") }); }}>
                <option value="">Unlinked / free text</option>
                {#each campaign.value.factions as faction (faction.id)}<option value={faction.id}>{faction.name || "Unnamed faction"}</option>{/each}
              </select>
              {#if !item.factionId}<input aria-label="Unlinked faction name" value={String(item.faction ?? "")} oninput={(e) => set(item, f, e.currentTarget.value)} />{/if}
            {:else if f.type === "select"}
              <select value={String(item[f.key] ?? "")} onchange={(e) => set(item, f, e.currentTarget.value)}>
                {#each f.options ?? [] as o (o.value)}<option value={o.value}>{o.label}</option>{/each}
              </select>
            {:else if f.type === "bool"}
              <input type="checkbox" checked={item[f.key] === true} onchange={(e) => set(item, f, e.currentTarget.checked)} />
            {:else if f.type === "number"}
              <input type="number" min={f.min} max={f.max} value={Number(item[f.key] ?? 0)} oninput={(e) => onNumber(item, f, e.currentTarget.value)} />
            {:else}
              <input type={f.type === "date" ? "date" : "text"} placeholder={f.placeholder} value={String(item[f.key] ?? "")} oninput={(e) => set(item, f, e.currentTarget.value)} />
            {/if}
          </label>
        {/each}
        {#if collection === "handouts"}<HandoutImages {item} />{/if}
      </div>
      {#each spec.hints?.(item) ?? [] as h (h)}<p class="rec__hint">{h}</p>{/each}
      {#each spec.actions ?? [] as a (a.id)}
        <button type="button" data-testid={a.id} onclick={() => { const patch = a.run(item); if (patch) campaign.edit(collection, item.id, patch); }}>{a.label}</button>
      {/each}
      {#if PRINTABLE_COLLECTIONS.includes(collection)}<button type="button" aria-label="Print {spec.summary(item)} (GM)" onclick={() => printRecords([item])}><Printer size={14} aria-hidden="true" /> Print record</button>{/if}
      <button type="button" class="rec__remove" aria-label="Remove {spec.singular}: {spec.summary(item) || 'Untitled'}" onclick={() => { if (undoReplacesConfirm() || confirm(`Remove ${spec.summary(item) || spec.singular}?`)) campaign.remove(collection, item.id); }}>
        <Trash2 size={14} aria-hidden="true" /> Remove
      </button>
    </details>
  {:else}
    <p class="ce__empty">{filter ? "Nothing matches." : spec.empty}</p>
  {/each}
</div>

<style>
  .ce {
    display: grid;
    gap: var(--space-2);
  }
  .ce__bar {
    display: flex;
    justify-content: space-between;
    gap: var(--space-2);
  }
  .ce__filter {
    flex: 1;
    min-width: 0;
  }
  .ce__add {
    margin-left: auto;
  }
  .ce__warn {
    margin: 0;
    padding: 6px 10px;
    border: 1px solid var(--color-line);
    border-left: 3px solid var(--accent);
    border-radius: var(--radius-s);
    font-size: var(--text-sm);
  }
  .ce__empty {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
  .rec {
    padding: 8px 10px;
    border: 1px solid var(--color-line);
    border-radius: var(--radius-s);
    background: var(--color-bg);
    scroll-margin-top: var(--space-2);
  }
  .rec:global(.rec--landed) {
    background: color-mix(in srgb, var(--accent) 28%, var(--color-bg));
    outline: 1px solid var(--accent);
  }
  summary {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    cursor: pointer;
    font-size: var(--text-sm);
  }
  .rec__title {
    margin-right: auto;
    font-weight: 700;
  }
  .rec__badge {
    padding: 0 6px;
    border: 1px solid var(--color-line);
    border-radius: 999px;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    white-space: nowrap;
  }
  .rec__fields {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: var(--space-2);
    margin-top: var(--space-2);
  }
  .ce--compact .rec__fields {
    grid-template-columns: 1fr;
  }
  label {
    display: grid;
    gap: 3px;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 600;
  }
  label.wide {
    grid-column: 1 / -1;
  }
  label.check {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  input:not([type="checkbox"]),
  select,
  textarea {
    min-width: 0;
    padding: 6px 8px;
    border: 1px solid var(--color-line);
    border-radius: var(--radius-s);
    background: var(--color-panel);
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-sm);
  }
  textarea {
    resize: vertical;
  }
  button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 10px;
    border: 1px solid var(--color-line);
    border-radius: var(--radius-s);
    background: transparent;
    color: var(--color-text);
    font-size: var(--text-sm);
    font-weight: 600;
    cursor: pointer;
  }
  button:hover {
    background: var(--color-panel-raised);
  }
  .rec__remove {
    margin-top: var(--space-2);
    color: var(--color-text-muted);
    font-weight: 500;
  }
  .rec__hint {
    margin: var(--space-2) 0 0;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }
</style>
