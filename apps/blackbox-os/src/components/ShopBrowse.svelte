<script lang="ts">
  /**
   * Shop Online with no connection: browse the catalogue bundled with this version. Ordering, financing and the GM's
   * approvals go through GM Command, so once a profile is added the shop opens the full page (cart and checkout) instead.
   * Dead Zone has its own Suppliers directory, which is not part of this build yet.
   */
  import { market } from "@blackbox/rules";
  import { STOREFRONT } from "@blackbox/synchronization";
  import { useOs } from "../lib/context";
  import { nav } from "../lib/nav.svelte";

  const os = useOs();
  const storefront = $derived(STOREFRONT[os.era.era]);
  let query = $state("");
  let retailer = $state("");
  const money = (c: number) => "$" + (c / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const found = $derived.by(() => {
    const q = query.trim().toLowerCase();
    return market.products.filter((p) => (!retailer || p.retailer === retailer) && (!q || p.name.toLowerCase().includes(q) || p.department.toLowerCase().includes(q)));
  });
  const shown = $derived(found.slice(0, 60));
</script>

<main class="shop" data-testid="shop-browse">
  {#if storefront === "dead-zone-suppliers"}
    <section class="note" data-testid="shop-deadzone">
      <h2>Dead Zone Suppliers</h2>
      <p>The Dead Zone Suppliers directory is not part of this build yet. Your GM can tell you what each settlement has.</p>
    </section>
  {:else}
    <section class="note">
      <h2>{storefront === "cindrix-marketplace" ? "Cindrix Marketplace" : "Marketplace"}</h2>
      <p class="muted">
        You are browsing the catalogue that came with this app. To place an order,
        <button class="link" onclick={() => nav.open("settings", "add-profile")}>add a profile</button>:
        your GM confirms every order, and some items need their approval first.{storefront === "shared-marketplace" ? " In Signal Lost your GM controls what is available." : ""}
      </p>
    </section>
    <div class="filters">
      <label>Search<input data-testid="shop-search" bind:value={query} autocomplete="off" /></label>
      <label>Retailer<select data-testid="shop-retailer" bind:value={retailer}><option value="">All retailers</option>{#each market.retailers as r (r)}<option value={r}>{r}</option>{/each}</select></label>
    </div>
    <p class="muted" data-testid="shop-count">{found.length} of {market.count} products{found.length > shown.length ? `, showing the first ${shown.length}` : ""}</p>
    <ul class="list">
      {#each shown as p (p.id)}
        <li data-testid="shop-item">
          <span><strong>{p.name}</strong><span class="muted">{p.retailer}{p.department ? ` · ${p.department}` : ""}</span></span>
          <span class="price">{money(p.priceCents)}{#if p.gmApproval}<small>GM approval</small>{/if}{#if p.freightQuote}<small>freight quote</small>{/if}</span>
        </li>
      {/each}
    </ul>
  {/if}
</main>

<style>
  .shop { max-width: 720px; margin: 0 auto; padding: 16px; display: grid; gap: 12px; align-content: start; }
  h2 { margin: 0 0 6px; font-size: var(--text-lg); }
  p { margin: 0; }
  .note { background: var(--color-panel); border: 1px solid var(--color-line); border-radius: 8px; padding: 12px; }
  .muted { color: var(--color-text-muted); font-size: var(--text-sm); }
  .filters { display: flex; gap: 8px; flex-wrap: wrap; }
  label { display: grid; gap: 2px; font-size: var(--text-sm); flex: 1 1 200px; }
  input, select { background: var(--color-bg); color: var(--color-text); border: 1px solid var(--color-line); border-radius: 6px; padding: 8px; font: inherit; }
  .list { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
  .list li { display: flex; justify-content: space-between; gap: 12px; background: var(--color-panel); border: 1px solid var(--color-line); border-radius: 6px; padding: 8px 12px; }
  .list li > span:first-child { display: grid; gap: 2px; }
  .price { text-align: right; font-weight: 600; display: grid; }
  .price small { font-weight: 400; color: var(--color-text-muted); }
  .link { background: none; border: 0; color: var(--accent-text); padding: 0; cursor: pointer; text-decoration: underline; font: inherit; }
</style>
