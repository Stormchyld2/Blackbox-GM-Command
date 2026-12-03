<script lang="ts">
  /**
   * Cindrix Financial dashboard (F18B): one clickable card per player character of the active campaign, with
   * campaign-wide counts. A card opens the character's financial modal on top of this screen, so the GM never leaves
   * the dashboard and its state (scroll, advance box, notices) is untouched when the modal closes.
   */
  import { accessibleFunds, attention, characterStatus, effectiveServices, hasRepo, monthlyFigures } from "@blackbox/engines";
  import { era, ledger, money, pcRows, runFinance } from "../lib/finance.svelte";
  import { advanceTo, resolveHold, resolvePending, type HoldChoice } from "@blackbox/engines";
  import { product } from "../lib/market.svelte";
  import FinanceModal from "./FinanceModal.svelte";
  import { companion } from "../lib/companion.svelte";

  const L = $derived(ledger());
  const rows = $derived(pcRows());
  const activeAgreements = $derived(L.agreements.filter((a) => a.status === "active" && rows.some((r) => r.id === a.characterId)).length);
  const needAttention = $derived(rows.filter((r) => attention(L, r.id)).length);
  const services = $derived(effectiveServices(L, era()));
  let selected = $state("");
  let target = $state("");
  let notice = $state<{ kind: "ok" | "error"; text: string }>({ kind: "ok", text: "" });
  const STATUS: Record<string, string> = { none: "No financing", current: "Current", overdue: "Overdue", suspended: "Financing suspended", default: "Defaulted · REPO eligible" };

  function advance(to: number) {
    const r = runFinance((l) => advanceTo(l, to, era()));
    notice = r.ok ? { kind: "ok", text: r.notes.join(" ") || `Processed through month ${to}.` } : { kind: "error", text: r.error };
  }
  function decide(characterId: string, choice: HoldChoice) {
    const r = runFinance((l) => resolveHold(l, characterId, choice, era()));
    notice = r.ok ? { kind: "ok", text: "Decision recorded. Advance again to continue." } : { kind: "error", text: r.error };
  }
  function decidePending(id: string, approve: boolean) {
    const r = runFinance((l) => {
      const d = resolvePending(l, product, id, { approve, gmApprovedFinancing: approve, approvedProducts: approve ? JSON.parse(l.commerce.pending.find((x) => x.id === id)?.payload ?? "{}").cart?.map((c: { productId: string }) => c.productId) ?? [] : [], era: era(), actor: "GM" });
      return "error" in d ? { ok: false as const, error: d.error } : { ok: true as const, ledger: d.ledger, notes: [d.ack.message] };
    });
    notice = r.ok ? { kind: "ok", text: approve ? "Request approved." : "Request declined." } : { kind: "error", text: r.error };
  }
  const nameOf = (id: string) => rows.find((r) => r.id === id)?.name ?? id;
</script>

<section class="fin" data-testid="finance-view" aria-label="Cindrix Financial">
  <header class="fin__head">
    <div>
      <h2>Cindrix Financial</h2>
      <p class="muted">Campaign finances for every player character. Payments follow the campaign's in-game months, never the real clock.</p>
    </div>
    <dl class="sum" data-testid="finance-summary">
      <div><dt>Characters</dt><dd data-testid="sum-characters">{rows.length}</dd></div>
      <div><dt>Active agreements</dt><dd data-testid="sum-agreements">{activeAgreements}</dd></div>
      <div><dt>Need attention</dt><dd data-testid="sum-attention">{needAttention}</dd></div>
    </dl>
  </header>

  <div class="bar">
    <span data-testid="finance-cycle">In-game month <strong>{L.cycle}</strong></span>
    <button type="button" data-testid="advance-one" onclick={() => advance(L.cycle + 1)}>Process next month</button>
    <label class="inline">Process through month
      <input type="number" min="0" data-testid="advance-to" bind:value={target} placeholder={String(L.cycle + 1)} />
    </label>
    <button type="button" data-testid="advance-go" disabled={target === "" || !Number.isInteger(Number(target))} onclick={() => advance(Number(target))}>Go</button>
    <span class="muted small" data-testid="finance-services">New financing {services.newFinancing ? "on" : "off"} · Collection {services.collection ? "on" : "off"} ({era()})</span>
  </div>

  {#if notice.text}<p class="notice" class:notice--error={notice.kind === "error"} role={notice.kind === "error" ? "alert" : "status"} data-testid="finance-notice">{notice.text}</p>{/if}

  <details class="comp" data-testid="companion">
    <summary>Player companion (Blackbox OS on the Wi-Fi) · {companion.on ? "On" : "Off"}</summary>
    <p class="muted small">Players open their own link on a phone or tablet to see their balances, send money and request early settlement. They see only their own figures, and nothing changes until it is confirmed here. Off until you turn it on; the link stops working when you stop sharing.</p>
    <div class="bar">
      {#if companion.on}
        <button type="button" data-testid="companion-stop" onclick={() => companion.stop()}>Stop sharing</button>
        <span class="muted small" data-testid="companion-applied">{companion.applied} player request(s) applied this session</span>
      {:else}
        <button type="button" data-testid="companion-start" onclick={() => companion.start()}>Start sharing on Wi-Fi</button>
      {/if}
    </div>
    {#if companion.error}<p class="notice notice--error" role="alert" data-testid="companion-error">{companion.error}</p>{/if}
    {#if companion.on}
      <ul class="comp__links" data-testid="companion-links">
        {#each rows as r (r.id)}
          <li><strong>{r.name}</strong> <code data-testid="companion-link-{r.id}">{companion.link(r.id) || "Waiting for address…"}</code>
            <button type="button" data-testid="companion-regen-{r.id}" onclick={() => companion.regenerate(r.id)}>New link</button></li>
        {/each}
      </ul>
    {/if}
  </details>

  {#each L.commerce.pending as p (p.id)}
    <div class="hold" data-testid="pending-{p.id}" role="group" aria-label="Player request waiting">
      <strong>{nameOf(p.characterId)}</strong> sent a purchase that needs your decision ({JSON.parse(p.payload).cart?.length ?? 0} item(s)).
      <button type="button" data-testid="pending-approve-{p.id}" onclick={() => decidePending(p.id, true)}>Approve</button>
      <button type="button" data-testid="pending-decline-{p.id}" onclick={() => decidePending(p.id, false)}>Decline</button>
    </div>
  {/each}

  {#each L.holds as h (h.characterId)}
    <div class="hold" data-testid="finance-hold" role="group" aria-label="GM decision needed">
      <strong>{nameOf(h.characterId)}</strong> cannot pay everything due in month {h.cycle}. Choose what is paid first; nothing is decided for you.
      {#if h.kind === "base"}
        <button type="button" onclick={() => decide(h.characterId, "installments-first")}>Pay installments first</button>
        <button type="button" onclick={() => decide(h.characterId, "lifestyle-first")}>Pay lifestyle first</button>
      {:else}
        <button type="button" onclick={() => decide(h.characterId, "oldest-first")}>Oldest agreement first</button>
        <button type="button" onclick={() => decide(h.characterId, "newest-first")}>Newest agreement first</button>
      {/if}
    </div>
  {/each}

  {#if rows.length === 0}
    <p class="empty" data-testid="finance-empty">No player characters in this campaign yet. Add them under Party at a glance on the Campaign tab.</p>
  {:else}
    <ul class="cards no-scrollbar" data-testid="finance-cards">
      {#each rows as r (r.id)}
        {@const f = monthlyFigures(L, r.id)}
        {@const s = characterStatus(L, r.id)}
        <li>
          <button type="button" class="card" data-testid="finance-card-{r.id}" aria-haspopup="dialog" onclick={() => (selected = r.id)}>
            <span class="card__top">
              {#if r.portrait}<img src={r.portrait} alt="" width="40" height="40" />{:else}<span class="ph" aria-hidden="true">{r.name.slice(0, 1)}</span>{/if}
              <span class="name">{r.name}</span>
              {#if hasRepo(L, r.id)}<span class="repo" data-testid="repo-badge-{r.id}" title="A completed repossession is on record for this character in this campaign">REPO</span>{/if}
            </span>
            <span class="row"><span>Physical cash</span><b data-testid="card-cash-{r.id}">{money(f.cash)}</b></span>
            <span class="row"><span>Bank balance</span><b data-testid="card-bank-{r.id}">{money(f.bank)}</b></span>
            <span class="row"><span>Accessible funds</span><b data-testid="card-funds-{r.id}">{money(accessibleFunds(L, r.id, era()))}</b></span>
            {#if accessibleFunds(L, r.id, era()) !== f.funds}<span class="row small" data-testid="card-owned-{r.id}"><span>Owned (bank unavailable)</span><b>{money(f.funds)}</b></span>{/if}
            <span class="row"><span>Net monthly income</span><b>{money(f.netIncome)}</b></span>
            <span class="row"><span>Monthly expenses</span><b data-testid="card-expenses-{r.id}">{money(f.totalExpenses)}</b></span>
            <span class="row"><span>Remaining</span><b data-testid="card-remaining-{r.id}" class:neg={f.remaining < 0}>{money(f.remaining)}</b></span>
            <span class="row"><span>Active agreements</span><b data-testid="card-agreements-{r.id}">{s.active}</b></span>
            <span class="chip chip--{s.status}" data-testid="card-status-{r.id}">{STATUS[s.status]}{s.unpaid ? ` · ${s.unpaid} unpaid` : ""}</span>
          </button>
        </li>
      {/each}
    </ul>
  {/if}

  {#if selected && rows.some((r) => r.id === selected)}
    <FinanceModal pcId={selected} onclose={() => (selected = "")} />
  {/if}
</section>

<style>
  .fin { padding: var(--space-4); display: grid; gap: var(--space-3); }
  .fin__head { display: flex; justify-content: space-between; gap: var(--space-4); flex-wrap: wrap; align-items: flex-start; }
  h2 { margin: 0 0 4px; font-size: var(--text-lg); }
  .muted { color: var(--color-text-muted); margin: 0; }
  .small { font-size: var(--text-xs); }
  .sum { display: flex; gap: var(--space-3); margin: 0; }
  .sum div { background: var(--color-panel); border: 1px solid var(--color-line); border-radius: var(--radius-m); padding: var(--space-2) var(--space-3); min-width: 110px; }
  .sum dt { font-size: var(--text-xs); color: var(--color-text-muted); }
  .sum dd { margin: 0; font-size: var(--text-lg); font-weight: 700; }
  .bar { display: flex; flex-wrap: wrap; gap: var(--space-3); align-items: center; }
  .inline { display: inline-flex; gap: var(--space-2); align-items: center; font-size: var(--text-sm); }
  .inline input { width: 80px; }
  .notice { margin: 0; padding: var(--space-2) var(--space-3); border: 1px solid var(--color-line); background: var(--color-panel); border-radius: var(--radius-s); }
  .notice--error { border-color: var(--color-critical); }
  .hold { padding: var(--space-3); border: 1px solid var(--color-line); background: var(--color-panel-raised); border-radius: var(--radius-m); display: flex; gap: var(--space-2); flex-wrap: wrap; align-items: center; }
  .empty { color: var(--color-text-muted); }
  .cards { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: var(--space-3); }
  .card { width: 100%; text-align: left; display: grid; gap: 6px; padding: var(--space-3); background: var(--color-panel); border: 1px solid var(--color-line); border-radius: var(--radius-m); color: var(--color-text); cursor: pointer; font: inherit; }
  .card:hover { background: var(--color-panel-raised); }
  .card:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 2px; }
  .card__top { display: flex; align-items: center; gap: var(--space-2); margin-bottom: 4px; }
  .card__top img, .ph { width: 40px; height: 40px; border-radius: 50%; object-fit: cover; background: var(--color-panel-raised); display: inline-grid; place-items: center; font-weight: 700; }
  .name { font-weight: 700; flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .small { font-size: var(--text-xs); }
  .row { display: flex; justify-content: space-between; gap: var(--space-2); font-size: var(--text-sm); color: var(--color-text-muted); }
  .row b { color: var(--color-text); font-weight: 600; }
  .neg { color: var(--color-critical) !important; }
  .repo { border: 1px solid var(--color-critical); color: var(--color-critical); border-radius: var(--radius-s); padding: 0 6px; font-size: var(--text-xs); font-weight: 800; letter-spacing: 0.08em; }
  .chip { justify-self: start; margin-top: 4px; padding: 2px 8px; border-radius: 999px; font-size: var(--text-xs); border: 1px solid var(--color-line); }
  .chip--current { border-color: #4f7a5a; }
  .chip--overdue { border-color: #b08a3c; }
  .chip--suspended, .chip--default { border-color: var(--color-critical); }
  .chip--none { color: var(--color-text-muted); }
  @media (max-width: 700px) { .sum { width: 100%; } .sum div { flex: 1; min-width: 0; } }
  .comp { background: var(--panel, #1d2024); border: 1px solid var(--line, #30353b); border-radius: 6px; padding: 8px 12px; }
  .comp__links { list-style: none; padding: 0; margin: 8px 0 0; display: grid; gap: 6px; }
  .comp__links code { word-break: break-all; }
</style>
