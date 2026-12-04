<script lang="ts">
  /**
   * Dead Zone Suppliers: the regional trade directory from the website, bundled so it works with no connection.
   * Settlement, then supplier, then inventory by category, with a search across every supplier. The source page is
   * labelled illustrative: no prices or availability are shown, and the GM decides actual stock, access and terms.
   */
  import data from "../data/dead-zone-suppliers.json";

  type Store = { name: string; settlement: string; specialty: string; categories: { category: string; items: string[] }[] };
  const stores = data.stores as Store[];
  const settlements = [...new Set(stores.map((s) => s.settlement))];

  let settlement = $state("");
  let query = $state("");
  let category = $state("");
  let openName = $state("");

  const q = $derived(query.trim().toLowerCase());
  const inScope = $derived(stores.filter((s) => !settlement || s.settlement === settlement));
  const categories = $derived([...new Set(inScope.flatMap((s) => s.categories.map((c) => c.category)))].sort());
  const hits = $derived.by(() => {
    if (!q) return [];
    const m = new Map<string, Store[]>();
    for (const s of inScope) for (const c of s.categories) for (const it of c.items) {
      if (!it.toLowerCase().includes(q)) continue;
      const list = m.get(it) ?? [];
      if (!list.includes(s)) list.push(s);
      m.set(it, list);
    }
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  });
  const open = $derived(stores.find((s) => s.name === openName));
  const openCats = $derived(open ? open.categories.filter((c) => !category || c.category === category).map((c) => ({ ...c, items: c.items.filter((i) => !q || i.toLowerCase().includes(q)) })).filter((c) => c.items.length) : []);
  function show(name: string) { openName = openName === name ? "" : name; }
</script>

<main class="dz" data-testid="shop-deadzone">
  <section class="note">
    <h2>Dead Zone Suppliers</h2>
    <p class="muted">Trade, supply, salvage, survive. Regional directory for 2046 onward. This directory is illustrative: confirm stock, access and barter terms with your GM.</p>
  </section>
  <div class="filters">
    <label>Settlement<select data-testid="dz-settlement" bind:value={settlement} onchange={() => { category = ""; openName = ""; }}><option value="">All settlements</option>{#each settlements as s (s)}<option value={s}>{s}</option>{/each}</select></label>
    <label>Find an item<input data-testid="dz-search" bind:value={query} type="search" autocomplete="off" placeholder="Item or catalogue ID" /></label>
  </div>

  {#if q}
    <p class="muted" data-testid="dz-count">{hits.length} matching items. These are listed sources, not guaranteed stock.</p>
    <ul class="list">
      {#each hits.slice(0, 60) as [name, from] (name)}
        <li data-testid="dz-hit"><strong>{name}</strong><span class="muted">{from.map((s) => s.name).join(" · ")}</span></li>
      {/each}
    </ul>
  {/if}

  <ul class="stores">
    {#each inScope as s (s.name)}
      <li>
        <button class="store" data-testid="dz-store" aria-expanded={openName === s.name} onclick={() => show(s.name)}>
          <strong>{s.name}</strong>
          <span class="muted">{s.settlement} · {s.specialty}</span>
        </button>
        {#if openName === s.name}
          <div class="stock" data-testid="dz-stock">
            <label>Category<select data-testid="dz-category" bind:value={category}><option value="">All categories</option>{#each s.categories as c (c.category)}<option value={c.category}>{c.category}</option>{/each}</select></label>
            {#each openCats as c (c.category)}
              <h3>{c.category}</h3>
              <ul>{#each c.items as it (it)}<li>{it}</li>{/each}</ul>
            {:else}
              <p class="muted">Nothing here matches.</p>
            {/each}
          </div>
        {/if}
      </li>
    {/each}
  </ul>
  {#if !inScope.length}<p class="muted">No suppliers listed.</p>{/if}
  <p class="muted fine">{inScope.length} suppliers, {categories.length} categories. Expanded catalogue and reference prices await approval.</p>
</main>

<style>
  .dz { max-width: 720px; margin: 0 auto; padding: 16px; display: grid; gap: 12px; align-content: start; }
  .filters { display: grid; gap: 8px; grid-template-columns: 1fr 1fr; }
  label { display: grid; gap: 4px; font-size: 0.85rem; }
  input, select { min-height: 44px; }
  .list, .stores, .stock ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
  .list li { display: grid; gap: 2px; padding: 8px 0; border-bottom: 1px solid var(--line, #444); }
  .store { width: 100%; min-height: 44px; text-align: left; display: grid; gap: 2px; padding: 10px 12px; }
  .stock { padding: 8px 12px 12px; display: grid; gap: 6px; }
  .stock li { padding: 2px 0; }
  h3 { font-size: 0.95rem; margin: 8px 0 2px; }
  .fine { font-size: 0.8rem; }
  @media (max-width: 480px) { .filters { grid-template-columns: 1fr; } }
</style>
