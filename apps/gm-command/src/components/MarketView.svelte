<script lang="ts">
  /**
   * Cindrix Marketplace for the GM: browse the canonical catalogue, build a cart for a player character, and confirm it.
   * Confirmation is one atomic ledger change (wallet, stock, financing agreement); delivery grants the item later.
   */
  import { confirmCheckout, financeCategory, quoteCart, allowedTerms, minimumDown, type CartLine, type CheckoutRequest } from "@blackbox/engines";
  import { CATEGORY_LABELS } from "@blackbox/engines";
  import { era, ledger, money, newId, pcRows, runFinance, toCents } from "../lib/finance.svelte";
  import { product, retailers, search } from "../lib/market.svelte";
  import { stockOf, storefrontOpen } from "@blackbox/engines";

  const L = $derived(ledger());
  const rows = $derived(pcRows().filter((r) => L.profiles[r.id]));
  let text = $state("");
  let seller = $state("");
  let page = $state(0);
  let who = $state("");
  let method = $state<"debit" | "cash">("debit");
  let cart = $state<CartLine[]>([]);
  let expedited = $state(false);
  let fin = $state<Record<string, { on: boolean; term: string; down: string }>>({});
  let quotes = $state<Record<string, string>>({});
  let approvals = $state<Record<string, boolean>>({});
  let gmFin = $state(false);
  let reviewed = $state(false);
  let notice = $state<{ kind: "ok" | "error"; text: string }>({ kind: "ok", text: "" });
  const PAGE = 40;
  const found = $derived(search(text, seller));
  const shown = $derived(found.slice(page * PAGE, page * PAGE + PAGE));
  const open = $derived(storefrontOpen(L, era()));
  const buyer = $derived(who || rows[0]?.id || "");
  const gmQuotes = $derived(Object.fromEntries(Object.entries(quotes).map(([k, v]) => [k, toCents(v) ?? 0]).filter(([, v]) => (v as number) > 0)));
  const quoted = $derived(cart.length ? quoteCart(L, product, cart, { expedited, gmQuotes }) : null);
  const hasRepo = $derived(L.repossessions.some((r) => r.characterId === buyer));

  function add(id: string) {
    const i = cart.findIndex((c) => c.productId === id);
    if (i >= 0) cart[i].qty += 1; else cart.push({ productId: id, qty: 1 });
  }
  function setQty(id: string, v: string) {
    const q = Math.floor(Number(v));
    if (q < 1) cart = cart.filter((c) => c.productId !== id); else { const c = cart.find((x) => x.productId === id); if (c) c.qty = q; }
  }
  function financeOf(id: string) {
    const p = product(id)!;
    const cat = financeCategory(L.commerce, p);
    return { cat, terms: cat ? allowedTerms(cat, L.config) : [] };
  }
  const needs = $derived(quoted?.ok ? quoted.orders.flatMap((o) => o.needs.map((n) => ({ group: `${o.seller}|${o.shippingClass}`, text: n, order: o }))) : []);
  function confirm() {
    const finance: NonNullable<CheckoutRequest["finance"]> = {};
    for (const c of cart) {
      const f = fin[c.productId];
      if (!f?.on) continue;
      const down = toCents(f.down);
      if (!down || !f.term) { notice = { kind: "error", text: "Choose a term and a down payment for each financed item." }; return; }
      finance[c.productId] = { term: Number(f.term), down };
    }
    const approvedProducts = Object.entries(approvals).filter(([, v]) => v).map(([k]) => k);
    const req: CheckoutRequest = { checkoutId: newId("co"), characterId: buyer, cart: $state.snapshot(cart), method, finance, options: { expedited, gmQuotes }, approvedProducts, gmApprovedFinancing: gmFin, reviewedRepo: reviewed, actor: "GM", era: era() };
    const r = runFinance((l) => confirmCheckout(l, product, req));
    if (r.ok) { notice = { kind: "ok", text: r.notes[0] ?? "Confirmed." }; cart = []; fin = {}; approvals = {}; quotes = {}; gmFin = false; reviewed = false; }
    else notice = { kind: "error", text: r.error };
  }
  function toggleTax() { const t = L.commerce.tax; runFinance((l) => ({ ok: true, ledger: { ...l, commerce: { ...l.commerce, tax: { ...t, enabled: !t.enabled } } }, notes: [] })); }
  function setFinanceable(id: string, v: string) {
    runFinance((l) => { const f = { ...l.commerce.financeable }; if (v) f[id] = v as never; else delete f[id]; return { ok: true, ledger: { ...l, commerce: { ...l.commerce, financeable: f } }, notes: [] }; });
  }
</script>

<section class="mk" data-testid="market-view" aria-label="Cindrix Marketplace">
  <header>
    <h2>Cindrix Marketplace</h2>
    <p class="muted">The canonical catalogue of {retailers.length} sellers. Prices are 2026 reference estimates; the GM's local quote always prevails.</p>
    <div class="bar">
      <span data-testid="market-state">{open ? "Storefronts open" : "Storefronts offline in this era"}</span>
      <label class="chk"><input type="checkbox" data-testid="market-tax" checked={L.commerce.tax.enabled} onchange={toggleTax} /> Charge tax (default 6% general, 0% grocery and medical)</label>
    </div>
  </header>
  {#if notice.text}<p class="notice" class:err={notice.kind === "error"} role={notice.kind === "error" ? "alert" : "status"} data-testid="market-notice">{notice.text}</p>{/if}
  <div class="cols">
    <div class="cat">
      <div class="filters">
        <input type="search" placeholder="Search products" aria-label="Search products" data-testid="market-search" bind:value={text} oninput={() => (page = 0)} />
        <select aria-label="Seller" data-testid="market-seller" bind:value={seller} onchange={() => (page = 0)}><option value="">All sellers</option>{#each retailers as r (r)}<option value={r}>{r}</option>{/each}</select>
      </div>
      <p class="muted small" data-testid="market-count">{found.length} products</p>
      <ul class="list no-scrollbar">
        {#each shown as p (p.id)}
          {@const left = stockOf(L.commerce, p)}
          <li data-testid="product-{p.id}">
            <div class="pn"><strong>{p.name}</strong><span class="muted small">{p.retailer} · {p.id} · {p.shippingClass.replace("_", " ")} · {left} in stock{p.gmApproval ? " · GM approval" : ""}</span></div>
            <b>{money(p.priceCents)}</b>
            <button type="button" data-testid="add-{p.id}" disabled={left < 1} onclick={() => add(p.id)}>Add</button>
          </li>
        {/each}
      </ul>
      <div class="pager"><button type="button" disabled={page === 0} onclick={() => page--}>Previous</button><span class="small">Page {page + 1} of {Math.max(1, Math.ceil(found.length / PAGE))}</span><button type="button" disabled={(page + 1) * PAGE >= found.length} onclick={() => page++}>Next</button></div>
    </div>

    <aside class="cart" aria-label="Cart">
      <h3>Cart</h3>
      {#if rows.length === 0}<p class="muted" data-testid="market-nochars">Set up a character's finances on the Finance tab first.</p>{:else}
      <label>Buyer<select data-testid="cart-buyer" bind:value={who}>{#each rows as r (r.id)}<option value={r.id}>{r.name}</option>{/each}</select></label>
      <label>Pay with<select data-testid="cart-method" bind:value={method}><option value="debit">Debit (bank)</option><option value="cash">Cash</option></select></label>
      <label class="chk"><input type="checkbox" bind:checked={expedited} /> Expedited parcel shipping</label>
      {#if cart.length === 0}<p class="muted" data-testid="cart-empty">The cart is empty.</p>{/if}
      {#each cart as c (c.productId)}
        {@const p = product(c.productId)!}
        {@const f = financeOf(c.productId)}
        <div class="line" data-testid="cart-line-{c.productId}">
          <div><strong>{p.name}</strong> <span class="muted small">{money(p.priceCents)} each</span></div>
          <input type="number" min="0" aria-label="Quantity" value={c.qty} onchange={(e) => setQty(c.productId, e.currentTarget.value)} />
          {#if !f.cat}
            <label class="small muted">GM: allow financing for this item as
              <select data-testid="allow-fin-{c.productId}" onchange={(e) => setFinanceable(c.productId, e.currentTarget.value)}><option value="">Not financeable</option>{#each ["personal-durable", "professional", "commercial", "agricultural", "vehicle"] as k (k)}<option value={k}>{CATEGORY_LABELS[k as never]}</option>{/each}</select></label>
          {:else}
            <label class="chk"><input type="checkbox" data-testid="fin-on-{c.productId}" checked={fin[c.productId]?.on ?? false} onchange={(e) => { fin[c.productId] = { on: e.currentTarget.checked, term: fin[c.productId]?.term ?? "", down: fin[c.productId]?.down ?? (minimumDown(p.priceCents, L.config) / 100).toFixed(2) }; }} /> Finance with Cindrix Financial ({CATEGORY_LABELS[f.cat]})</label>
            {#if fin[c.productId]?.on}
              <div class="fin">
                <select aria-label="Term" data-testid="fin-term-{c.productId}" bind:value={fin[c.productId].term}><option value="">Term…</option>{#each f.terms as t (t)}<option value={String(t)}>{t} months</option>{/each}</select>
                <label>Down ($)<input data-testid="fin-down-{c.productId}" bind:value={fin[c.productId].down} /></label>
              </div>
            {/if}
          {/if}
        </div>
      {/each}
      {#if quoted && !quoted.ok}<p class="err small" data-testid="quote-error">{quoted.error}</p>{/if}
      {#if quoted?.ok}
        {#each quoted.orders as o (o.seller + o.shippingClass)}
          <div class="ord" data-testid="quote-{o.seller}">
            <strong>{o.seller}</strong> <span class="muted small">{o.shippingClass.replace("_", " ")}</span>
            <dl><div><dt>Merchandise</dt><dd>{money(o.merchandise)}</dd></div><div><dt>Tax</dt><dd>{money(o.tax)}</dd></div><div><dt>Shipping</dt><dd>{money(o.shipping)}</dd></div><div><dt>Total</dt><dd data-testid="quote-total">{money(o.total)}</dd></div></dl>
          </div>
        {/each}
        {#each needs as n (n.group + n.text)}
          <div class="need" data-testid="need">
            <span>{n.text}</span>
            {#if n.text.includes("quote")}<input placeholder="Quote ($)" aria-label="GM quote" data-testid="gm-quote" bind:value={quotes[n.group]} />{:else}
              <label class="chk"><input type="checkbox" data-testid="gm-approve" bind:checked={approvals[n.order.lines.find((x) => n.text.endsWith(x.name))?.productId ?? n.order.lines[0].productId]} /> Approve</label>{/if}
          </div>
        {/each}
        {#if Object.values(fin).some((f) => f.on)}
          <label class="chk"><input type="checkbox" data-testid="gm-fin" bind:checked={gmFin} /> GM authorizes this financing</label>
          {#if hasRepo}<p class="notice small" data-testid="repo-note">This character has a repossession on record in this campaign. Review it before authorizing.</p><label class="chk"><input type="checkbox" data-testid="gm-reviewed" bind:checked={reviewed} /> I reviewed it</label>{/if}
        {/if}
      {/if}
      <button type="button" data-testid="cart-confirm" disabled={!cart.length || !buyer} onclick={confirm}>Confirm purchase</button>
      {/if}
    </aside>
  </div>
</section>

<style>
  .mk { padding: var(--space-4); display: grid; gap: var(--space-3); }
  h2, h3 { margin: 0; } .muted { color: var(--color-text-muted); margin: 0; } .small { font-size: var(--text-xs); } .err { color: var(--color-critical); }
  .bar { display: flex; gap: var(--space-4); flex-wrap: wrap; align-items: center; }
  .cols { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(280px, 1fr); gap: var(--space-4); align-items: start; }
  .filters { display: flex; gap: var(--space-2); } .filters input { flex: 1; }
  .list { list-style: none; margin: 0; padding: 0; max-height: 62vh; overflow-y: auto; display: grid; gap: 4px; }
  .list li { display: grid; grid-template-columns: 1fr auto auto; gap: var(--space-2); align-items: center; padding: 6px 8px; background: var(--color-panel); border: 1px solid var(--color-line-soft); border-radius: var(--radius-s); }
  .pn { display: grid; min-width: 0; } .pn strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pager { display: flex; gap: var(--space-3); align-items: center; margin-top: var(--space-2); }
  .cart { background: var(--color-panel); border: 1px solid var(--color-line); border-radius: var(--radius-m); padding: var(--space-3); display: grid; gap: var(--space-2); }
  label { display: grid; gap: 2px; font-size: var(--text-sm); } label.chk { display: flex; gap: 6px; align-items: center; }
  .line { border-top: 1px solid var(--color-line-soft); padding-top: var(--space-2); display: grid; gap: 4px; } .line input[type="number"] { width: 70px; }
  .fin { display: flex; gap: var(--space-2); align-items: end; }
  .ord dl { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; margin: 4px 0 0; } dt { font-size: var(--text-xs); color: var(--color-text-muted); } dd { margin: 0; font-weight: 600; }
  .need { display: flex; gap: var(--space-2); align-items: center; justify-content: space-between; padding: 4px 8px; border: 1px solid var(--color-line); border-radius: var(--radius-s); font-size: var(--text-sm); }
  .notice { margin: 0; padding: var(--space-2) var(--space-3); border: 1px solid var(--color-line); background: var(--color-panel); border-radius: var(--radius-s); } .notice.err { border-color: var(--color-critical); }
  @media (max-width: 900px) { .cols { grid-template-columns: 1fr; } }
</style>
