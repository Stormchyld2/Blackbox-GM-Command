<script lang="ts">
  /** One character's finances: figures, every agreement with GM controls, history, repossession record, and new financing. */
  import { onMount } from "svelte";
  import {
    CATEGORY_LABELS, PURCHASE_CATEGORIES, accessibleFunds, adjustBalance, allowedTerms, deposit, historyOf, transfer, withdraw, characterStatus, checkNew, createAgreement, deliverAsset, hasRepo, minimumDown, monthlyFigures, outstandingBalance, paidCount, payArrears,
    quoteFinancing, remainingCount, repoEligibility, setCollectionSuspended, setProfile, settleEarly, unpaidCount, waiveInstallment, type FinancingAgreement, type PurchaseCategory,
  } from "@blackbox/engines";
  import { era, ledger, money, newId, pcRows, runFinance, sheetSeed, toCents } from "../lib/finance.svelte";
  import RepoDialog from "./RepoDialog.svelte";
  import { advanceOrder, cancelOrder, returnOrder } from "@blackbox/engines";
  import { product } from "../lib/market.svelte";
  import { campaign } from "../lib/campaign.svelte";

  let { pcId, onclose }: { pcId: string; onclose: () => void } = $props();
  const row = $derived(pcRows().find((r) => r.id === pcId));
  const L = $derived(ledger());
  const f = $derived(monthlyFigures(L, pcId));
  const st = $derived(characterStatus(L, pcId));
  const mine = $derived(L.agreements.filter((a) => a.characterId === pcId));
  const active = $derived(mine.filter((a) => a.status === "active"));
  const closed = $derived(mine.filter((a) => a.status !== "active"));
  const repos = $derived(L.repossessions.filter((r) => r.characterId === pcId));
  const accessible = $derived(accessibleFunds(L, pcId, era()));
  const others = $derived(pcRows().filter((r) => r.id !== pcId && L.profiles[r.id]));
  const history = $derived(historyOf(L, pcId));
  const hasProfile = $derived(!!L.profiles[pcId]);
  let msg = $state<{ kind: "ok" | "error"; text: string }>({ kind: "ok", text: "" });
  let repoFor = $state<FinancingAgreement | null>(null);
  let dialog: HTMLDivElement;
  let opener: Element | null = null;

  // ---- figures
  // The modal is mounted fresh for each character, so reading the id once here is intended.
  // svelte-ignore state_referenced_locally
  const p0 = ledger().profiles[pcId];
  const dollars = (c: number) => (c / 100).toFixed(2);
  let fig = $state({ cash: dollars(p0?.cash ?? 0), bank: dollars(p0?.bank ?? 0), income: dollars(p0?.netIncome ?? 0), lifestyle: dollars(p0?.lifestyle ?? 0), debt: dollars(p0?.otherDebt ?? 0), means: p0?.means ?? false });
  function seedFromSheet() { const s = sheetSeed(pcId); fig.cash = dollars(s.cash); fig.bank = dollars(s.bank); }
  function saveFigures() {
    const v = [fig.cash, fig.bank, fig.income, fig.lifestyle, fig.debt].map(toCents);
    if (v.some((x) => x === null)) { msg = { kind: "error", text: "Enter dollar amounts like 2500 or 2500.00." }; return; }
    const [cash, bank, netIncome, lifestyle, otherDebt] = v as number[];
    done(runFinance((l) => setProfile(l, pcId, { cash, bank, netIncome, lifestyle, otherDebt, means: fig.means }, { actor, note: "GM saved character financial figures", date: dateNow() })), "Figures saved.");
  }
  function done(r: ReturnType<typeof runFinance>, ok: string) { msg = r.ok ? { kind: "ok", text: r.notes[0] ?? ok } : { kind: "error", text: r.error }; }
  const actor = "GM";

  // ---- banking
  let bk = $state({ amount: "", access: false, to: "", consent: false, adjAccount: "bank" as "cash" | "bank", adjAmount: "", adjNote: "" });
  const dateNow = () => campaign.value.calendar.date || `day ${campaign.value.calendar.day}`;
  function bank(kind: "deposit" | "withdraw" | "transfer") {
    const amount = toCents(bk.amount);
    if (!amount) { msg = { kind: "error", text: "Enter a dollar amount greater than zero." }; return; }
    const base = { requestId: newId("tx"), characterId: pcId, amount, actor, date: dateNow(), era: era(), accessConfirmed: bk.access };
    const r = runFinance((l) => kind === "deposit" ? deposit(l, base) : kind === "withdraw" ? withdraw(l, base) : transfer(l, { ...base, toCharacterId: bk.to, consent: bk.consent }));
    done(r, kind === "transfer" ? "Transfer completed." : kind === "deposit" ? "Deposit completed." : "Withdrawal completed.");
    if (r.ok) bk = { ...bk, amount: "", consent: false };
  }
  function adjust() {
    const neg = bk.adjAmount.trim().startsWith("-");
    const c = toCents(bk.adjAmount.replace(/^[-+]/, ""));
    if (!c) { msg = { kind: "error", text: "Enter an amount such as 50 or -50." }; return; }
    const r = runFinance((l) => adjustBalance(l, { requestId: newId("adj"), characterId: pcId, account: bk.adjAccount, delta: neg ? -c : c, note: bk.adjNote, actor, date: dateNow() }));
    done(r, "Adjustment recorded.");
    if (r.ok) bk = { ...bk, adjAmount: "", adjNote: "" };
  }
  const nameFor = (id: string | undefined) => (id ? pcRows().find((r) => r.id === id)?.name ?? id : "");
  const KIND: Record<string, string> = { income: "Direct deposit (income)", expense: "Monthly expenses paid", installment: "Financing installment", down: "Down payment", settle: "Early settlement", arrears: "Arrears payment", deposit: "Deposit", withdrawal: "Withdrawal", "transfer-out": "Transfer sent", "transfer-in": "Transfer received", debit: "Debit purchase", "cash-payment": "Cash purchase", adjustment: "GM adjustment" };
  const OUT = new Set(["expense", "installment", "down", "settle", "arrears", "withdrawal", "transfer-out", "debit", "cash-payment"]);

  // ---- agreement actions
  let waiveN = $state<Record<string, string>>({});
  let waiveNote = $state<Record<string, string>>({});
  let instance = $state<Record<string, string>>({});
  let openHistory = $state<Record<string, boolean>>({});

  // ---- new financing
  let nf = $state({ item: "", retailer: "", sku: "", category: "vehicle" as PurchaseCategory, price: "", down: "", term: "", upfront: "0", payWith: "bank" as "bank" | "cash", delivered: true, instanceId: "", approved: false, reviewed: false, extraDown: "0" });
  const terms = $derived(allowedTerms(nf.category, L.config));
  const price = $derived(toCents(nf.price));
  const down = $derived(toCents(nf.down));
  const upfront = $derived(toCents(nf.upfront) ?? 0);
  const extraDown = $derived(toCents(nf.extraDown) ?? 0);
  const draft = $derived.by(() => {
    if (price === null || down === null || !nf.term) return null;
    return { id: "draft", characterId: pcId, input: { price, down, term: Number(nf.term), category: nf.category }, assetName: nf.item || "Item", actor: "GM", payWith: nf.payWith, upfrontCharges: upfront, gmApproved: nf.approved, reviewed: nf.reviewed, gmRequiredDown: extraDown, era: era() };
  });
  const check = $derived(draft ? checkNew(L, draft) : null);
  const minDown = $derived(price ? minimumDown(price, L.config) + extraDown : 0);
  function create() {
    if (!draft || !check?.eligible) return;
    const id = newId("agr");
    const r = runFinance((l) => createAgreement(l, { ...draft, id, assetName: nf.item.trim() || "Financed item", retailerId: nf.retailer.trim(), sku: nf.sku.trim(), delivered: nf.delivered, instanceId: nf.instanceId.trim() || id, actor }));
    done(r, "Agreement created.");
    if (r.ok) nf = { ...nf, item: "", price: "", down: "", term: "", approved: false, reviewed: false, sku: "" };
  }

  // ---- orders and holdings
  const orders = $derived(L.commerce.orders.filter((o) => o.characterId === pcId).slice().reverse());
  const held = $derived(L.commerce.inventory.filter((h) => h.characterId === pcId));
  let ret = $state<Record<string, { refund: string; note: string }>>({});
  const step = (id: string, to: "processing" | "dispatched" | "delivered" | "collected") => done(runFinance((l) => advanceOrder(l, { orderId: id, to, actor })), "Order updated.");
  const isCollection = (c: string) => c === "local_collection" || c === "controlled_collection";
  void product;

  // ---- focus and keyboard
  onMount(() => { opener = document.activeElement; dialog.focus(); return () => { if (opener instanceof HTMLElement) opener.focus(); }; });
  function key(e: KeyboardEvent) {
    if (repoFor) return;
    if (e.key === "Escape") { e.stopPropagation(); onclose(); }
    if (e.key === "Tab") {
      const els = [...dialog.querySelectorAll<HTMLElement>("button, input, select, textarea, [tabindex]:not([tabindex='-1'])")].filter((x) => !x.hasAttribute("disabled") && x.offsetParent !== null || x === dialog);
      if (!els.length) return;
      const first = els[0], last = els[els.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === dialog)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  }
</script>

<div class="scrim" role="presentation" onclick={onclose}></div>
<div class="modal no-scrollbar" role="dialog" aria-modal="true" aria-labelledby="fin-title" tabindex="-1" bind:this={dialog} onkeydown={key} data-testid="finance-modal">
  <header class="mh">
    <h3 id="fin-title">{row?.name} <span class="muted">· finances</span>{#if hasRepo(L, pcId)} <span class="repo" data-testid="modal-repo-badge">REPO</span>{/if}</h3>
    <button type="button" onclick={onclose} data-testid="finance-close" aria-label="Close finances">Close</button>
  </header>
  {#if msg.text}<p class="notice" class:err={msg.kind === "error"} role={msg.kind === "error" ? "alert" : "status"} data-testid="modal-notice">{msg.text}</p>{/if}

  <section aria-labelledby="h-bank">
    <h4 id="h-bank">Banking</h4>
    <dl class="grid" data-testid="modal-banking">
      <div><dt>Physical cash</dt><dd data-testid="m-cash">{money(f.cash)}</dd></div>
      <div><dt>Bank balance</dt><dd data-testid="m-bank">{money(f.bank)}</dd></div>
      <div><dt>Total funds owned</dt><dd data-testid="m-owned">{money(f.funds)}</dd></div>
      <div><dt>Accessible funds</dt><dd data-testid="m-funds">{money(accessible)}</dd></div>
    </dl>
    {#if accessible !== f.funds}<p class="notice" data-testid="m-inaccessible">Banking is unavailable here. The bank balance is still owned and recorded, but only physical cash can be spent.</p>{/if}
    <div class="form">
      <label>Amount ($)<input data-testid="bk-amount" bind:value={bk.amount} /></label>
      <label class="chk"><input type="checkbox" data-testid="bk-access" bind:checked={bk.access} /> Can reach a bank, ATM or service</label>
      <span class="acts"><button type="button" data-testid="bk-deposit" onclick={() => bank("deposit")}>Deposit cash</button><button type="button" data-testid="bk-withdraw" onclick={() => bank("withdraw")}>Withdraw cash</button></span>
      <label>Send to<select data-testid="bk-to" bind:value={bk.to}><option value="">Choose a character…</option>{#each others as o (o.id)}<option value={o.id}>{o.name}</option>{/each}</select></label>
      <label class="chk"><input type="checkbox" data-testid="bk-consent" bind:checked={bk.consent} /> Sender consents to this transfer</label>
      <button type="button" data-testid="bk-transfer" onclick={() => bank("transfer")}>Transfer from bank</button>
    </div>
    <details><summary>GM financial adjustment</summary>
      <div class="form">
        <label>Balance<select data-testid="adj-account" bind:value={bk.adjAccount}><option value="bank">Bank</option><option value="cash">Cash</option></select></label>
        <label>Amount ($, negative removes)<input data-testid="adj-amount" bind:value={bk.adjAmount} /></label>
        <label>Reason (recorded)<input data-testid="adj-note" bind:value={bk.adjNote} /></label>
        <button type="button" data-testid="adj-go" onclick={adjust}>Record adjustment</button>
      </div>
    </details>
  </section>

  <section aria-labelledby="h-fig">
    <h4 id="h-fig">Monthly finances</h4>
    <dl class="grid" data-testid="modal-figures">
      <div><dt>Established monthly income</dt><dd>{money(f.netIncome)}</dd></div>
      <div><dt>Lifestyle expenses</dt><dd>{money(f.lifestyle)}</dd></div>
      <div><dt>Other significant debt</dt><dd>{money(f.otherDebt)}</dd></div>
      <div><dt>Financing expenses</dt><dd data-testid="m-financing">{money(f.financing)}</dd></div>
      <div><dt>Total monthly expenses</dt><dd data-testid="m-expenses">{money(f.totalExpenses)}</dd></div>
      <div><dt>Remaining monthly income</dt><dd data-testid="m-remaining" class:neg={f.remaining < 0}>{money(f.remaining)}</dd></div>
    </dl>
    <details>
      <summary>{hasProfile ? "Edit figures" : "Set up figures"}</summary>
      <div class="form">
        {#if !hasProfile}<button type="button" onclick={seedFromSheet}>Start from linked character sheet</button>{/if}
        <label>Physical cash ($)<input data-testid="fig-cash" bind:value={fig.cash} disabled={hasProfile} /></label>
        <label>Bank balance ($)<input data-testid="fig-bank" bind:value={fig.bank} disabled={hasProfile} /></label>
        {#if hasProfile}<span class="muted small">Change balances with the banking controls or a GM adjustment so the change is recorded.</span>{/if}
        <label>Net monthly income ($)<input data-testid="fig-income" bind:value={fig.income} /></label>
        <label>Lifestyle expenses ($)<input data-testid="fig-lifestyle" bind:value={fig.lifestyle} /></label>
        <label>Other significant debt payments ($)<input data-testid="fig-debt" bind:value={fig.debt} /></label>
        <label class="chk"><input type="checkbox" bind:checked={fig.means} /> Uses Means (no cash financing)</label>
        <button type="button" data-testid="fig-save" onclick={saveFigures}>Save figures</button>
      </div>
    </details>
  </section>

  <section aria-labelledby="h-act">
    <h4 id="h-act">Financing and repossession: agreements ({active.length} active) <span class="muted small">{st.unpaid ? `· ${st.unpaid} unpaid` : ""}</span></h4>
    {#if active.length === 0}<p class="muted" data-testid="no-active">No active financing.</p>{/if}
    {#each active as a (a.id)}
      {@const el = repoEligibility(a, L.config)}
      <article class="agr" data-testid="agreement-{a.id}">
        <header>
          <strong data-testid="agr-name-{a.id}">{a.asset.name}</strong>
          <span class="muted small">{CATEGORY_LABELS[a.category]} · {a.lender}{a.retailerId ? ` · ${a.retailerId}` : ""} · {a.id}</span>
        </header>
        <dl class="grid">
          <div><dt>Monthly installment</dt><dd>{money(a.installment)}</dd></div>
          <div><dt>Outstanding balance</dt><dd data-testid="agr-balance-{a.id}">{money(outstandingBalance(a))}</dd></div>
          <div><dt>Payments</dt><dd data-testid="agr-paid-{a.id}">{paidCount(a)} of {a.installments.length} paid · {remainingCount(a)} left</dd></div>
          <div><dt>Overdue installments</dt><dd data-testid="agr-unpaid-{a.id}">{unpaidCount(a)}</dd></div>
          <div><dt>Asset</dt><dd>{a.asset.custody === "pending-delivery" ? "Awaiting delivery" : a.asset.custody === "character" ? `With character (${a.asset.instanceId})` : "With lender"}</dd></div>
          <div><dt>Collection</dt><dd>{a.collectionSuspended ? "Suspended by GM" : "Automatic"}</dd></div>
        </dl>
        {#if a.recovery === "pending"}<p class="notice" data-testid="agr-pending-{a.id}">Recovery is pending: the asset could not be recovered yet. No repossession is recorded.</p>{/if}
        <div class="acts">
          {#if a.asset.custody === "pending-delivery"}
            <input aria-label="Asset instance ID" placeholder="Asset instance ID" bind:value={instance[a.id]} />
            <button type="button" onclick={() => done(runFinance((l) => deliverAsset(l, { agreementId: a.id, actor, instanceId: (instance[a.id] ?? "").trim() || a.id })), "Marked delivered.")}>Mark delivered</button>
          {/if}
          <button type="button" data-testid="arrears-{a.id}" disabled={!a.installments.some((i) => i.state === "unpaid" || i.state === "deferred")} onclick={() => done(runFinance((l) => payArrears(l, { agreementId: a.id, actor })), "Arrears paid.")}>Pay arrears</button>
          <button type="button" data-testid="settle-{a.id}" onclick={() => done(runFinance((l) => settleEarly(l, { agreementId: a.id, actor })), "Settled early.")}>Settle early</button>
          <button type="button" data-testid="suspend-{a.id}" onclick={() => done(runFinance((l) => setCollectionSuspended(l, { agreementId: a.id, actor, suspended: !a.collectionSuspended })), "Updated.")}>{a.collectionSuspended ? "Resume collection" : "Suspend collection"}</button>
          <select aria-label="Installment to waive" bind:value={waiveN[a.id]}>
            <option value="">Waive installment…</option>
            {#each a.installments.filter((i) => i.state === "unpaid" || i.state === "deferred") as i (i.n)}<option value={String(i.n)}>#{i.n} ({money(i.amount)}, {i.state})</option>{/each}
          </select>
          <input aria-label="Waiver note" placeholder="Reason" bind:value={waiveNote[a.id]} />
          <button type="button" data-testid="waive-{a.id}" disabled={!waiveN[a.id]} onclick={() => done(runFinance((l) => waiveInstallment(l, { agreementId: a.id, actor, n: Number(waiveN[a.id]), note: waiveNote[a.id] ?? "" })), "Waived.")}>Waive</button>
          <button type="button" class="repo-btn" data-testid="repo-{a.id}" disabled={!el.eligible} title={el.eligible ? "" : el.reasons.join(" ")} onclick={() => (repoFor = a)}>REPO: {a.asset.name}</button>
        </div>
        {#if !el.eligible}<p class="muted small" data-testid="repo-why-{a.id}">REPO unavailable: {el.reasons.join(" ")}</p>{/if}
        <button type="button" class="link" aria-expanded={!!openHistory[a.id]} onclick={() => (openHistory[a.id] = !openHistory[a.id])}>{openHistory[a.id] ? "Hide" : "Show"} payment history</button>
        {#if openHistory[a.id]}
          <table data-testid="history-{a.id}"><thead><tr><th>#</th><th>Due month</th><th>Amount</th><th>State</th><th>Paid month</th></tr></thead>
            <tbody>{#each a.installments as i (i.n)}<tr class={i.state}><td>{i.n}</td><td>{i.dueCycle}</td><td>{money(i.amount)}</td><td>{i.state}</td><td>{i.paidCycle ?? ""}</td></tr>{/each}</tbody></table>
        {/if}
      </article>
    {/each}
  </section>

  <section aria-labelledby="h-new">
    <h4 id="h-new">New financing</h4>
    <details>
      <summary>Add an agreement</summary>
      <p class="muted small">Stands in for the marketplace checkout until it is connected. The down payment leaves the character's funds; no loan money is paid to them.</p>
      {#if repos.length}<p class="notice" data-testid="repo-review-note">This character has {repos.length} repossession on record in this campaign. Review it, then tick “reviewed”. You may require a larger down payment or decline.</p>{/if}
      <div class="form">
        <label>Item<input data-testid="nf-item" bind:value={nf.item} /></label>
        <label>Retailer ID<input bind:value={nf.retailer} /></label>
        <label>Product SKU<input bind:value={nf.sku} /></label>
        <label>Category<select data-testid="nf-category" bind:value={nf.category} onchange={() => (nf.term = "")}>{#each PURCHASE_CATEGORIES.filter((c) => c !== "consumable") as c (c)}<option value={c}>{CATEGORY_LABELS[c]}</option>{/each}</select></label>
        <label>Purchase price ($)<input data-testid="nf-price" bind:value={nf.price} oninput={() => { const p = toCents(nf.price); if (p) nf.down = (minimumDown(p, L.config) / 100).toFixed(2); }} /></label>
        <label>Down payment ($) <span class="muted small">min {money(minDown)}</span><input data-testid="nf-down" bind:value={nf.down} /></label>
        <label>Term<select data-testid="nf-term" bind:value={nf.term}><option value="">Choose…</option>{#each terms as t (t)}<option value={String(t)}>{t} months</option>{/each}</select></label>
        <label>Upfront charges: tax, shipping ($)<input bind:value={nf.upfront} /></label>
        <label>Pay down payment from<select bind:value={nf.payWith}><option value="bank">Bank (debit)</option><option value="cash">Physical cash</option></select></label>
        {#if repos.length}<label>Extra down payment required ($)<input data-testid="nf-extra" bind:value={nf.extraDown} /></label>{/if}
        <label class="chk"><input type="checkbox" bind:checked={nf.delivered} /> Already delivered or collected</label>
        {#if nf.delivered}<label>Asset instance ID<input bind:value={nf.instanceId} placeholder="from inventory" /></label>{/if}
        <label class="chk"><input type="checkbox" data-testid="nf-approved" bind:checked={nf.approved} /> GM authorizes this financing</label>
        {#if repos.length}<label class="chk"><input type="checkbox" data-testid="nf-reviewed" bind:checked={nf.reviewed} /> I reviewed the repossession history</label>{/if}
      </div>
      {#if draft && price !== null && down !== null}
        {@const q = quoteFinancing(draft.input, L.config)}
        {#if q.ok}
          <dl class="grid" data-testid="nf-quote">
            <div><dt>Financed amount</dt><dd>{money(q.quote.principal)}</dd></div>
            <div><dt>Financing charge</dt><dd>{money(q.quote.charge)}</dd></div>
            <div><dt>Monthly payment</dt><dd>{money(q.quote.installment)}{q.quote.finalInstallment !== q.quote.installment ? ` (last ${money(q.quote.finalInstallment)})` : ""}</dd></div>
            <div><dt>Total repayment</dt><dd>{money(q.quote.total)}</dd></div>
          </dl>
        {/if}
      {/if}
      {#if check}
        {#each [...check.blockers, ...check.needs.map((n) => "Needs: " + n)] as b (b)}<p class="err small" data-testid="nf-issue">{b}</p>{/each}
        {#if check.eligible && !check.needs.length}<p class="small" data-testid="nf-ok">Affordable. Remaining income after this payment: {money(check.monthly?.remaining ?? 0)}.</p>{/if}
      {/if}
      <button type="button" data-testid="nf-create" disabled={!check?.eligible || !!check?.needs.length} onclick={create}>Create agreement</button>
    </details>
  </section>

  <section aria-labelledby="h-done">
    <h4 id="h-done">Completed and closed agreements</h4>
    {#if closed.length === 0}<p class="muted">None.</p>{/if}
    {#each closed as a (a.id)}
      <p data-testid="closed-{a.id}"><strong>{a.asset.name}</strong> · {a.status === "completed" ? "Paid in full" : "Repossessed"} · {money(a.total)} · {paidCount(a)} payments made{#if a.residual} · residual {money(a.residual.amount)}: {a.residual.terms}{/if}</p>
    {/each}
  </section>

  <section aria-labelledby="h-repo">
    <h4 id="h-repo">Repossession history</h4>
    {#if repos.length === 0}<p class="muted" data-testid="no-repo">None in this campaign.</p>{/if}
    {#each repos as r (r.id)}
      <p data-testid="repo-event-{r.agreementId}"><strong>{L.agreements.find((a) => a.id === r.agreementId)?.asset.name ?? r.assetInstanceId}</strong> · month {r.cycle} · {r.date} · {r.unpaidAtEvent} unpaid, {money(r.outstandingAtEvent)} outstanding · {r.settlement === "residual" ? `residual ${money(r.residualAmount)}` : "closed and settled"}{#if r.gmReason} · GM note: {r.gmReason}{/if}</p>
    {/each}
  </section>

  <section aria-labelledby="h-ord">
    <h4 id="h-ord">Orders and items held</h4>
    {#if orders.length === 0}<p class="muted" data-testid="no-orders">No marketplace orders.</p>{/if}
    {#each orders as o (o.id)}
      <article class="agr" data-testid="order-{o.id}">
        <header><strong>{o.seller}</strong> <span class="muted small">{o.id} · {o.shippingClass.replace("_", " ")} · {o.lines.map((x) => `${x.qty} × ${x.name}`).join(", ")}</span></header>
        <p class="small">State <b data-testid="order-state-{o.id}">{o.state}</b> · total {money(o.total)} · paid {money(o.paid)}{o.refunded ? ` · refunded ${money(o.refunded)}` : ""}{o.financed ? ` · financed (down ${money(o.financed.down)})` : ""}</p>
        <div class="acts">
          {#if o.state === "paid"}<button type="button" onclick={() => step(o.id, "processing")}>Start processing</button>{/if}
          {#if (o.state === "paid" || o.state === "processing") && isCollection(o.shippingClass)}<button type="button" data-testid="collect-{o.id}" onclick={() => step(o.id, "collected")}>Collected</button>{/if}
          {#if (o.state === "paid" || o.state === "processing") && !isCollection(o.shippingClass)}<button type="button" data-testid="dispatch-{o.id}" onclick={() => step(o.id, "dispatched")}>Dispatch</button>{/if}
          {#if o.state === "dispatched"}<button type="button" data-testid="deliver-{o.id}" onclick={() => step(o.id, "delivered")}>Delivered</button>{/if}
          {#if o.state === "paid" || o.state === "processing"}<button type="button" data-testid="cancel-{o.id}" onclick={() => done(runFinance((l) => cancelOrder(l, { orderId: o.id, actor })), "Order cancelled and refunded.")}>Cancel and refund</button>{/if}
          {#if o.state === "dispatched" || o.state === "delivered" || o.state === "collected"}
            <input aria-label="Refund ($)" placeholder="Refund ($)" data-testid="ret-refund-{o.id}" value={ret[o.id]?.refund ?? ""} oninput={(e) => (ret[o.id] = { refund: e.currentTarget.value, note: ret[o.id]?.note ?? "" })} />
            <input aria-label="Reason" placeholder="Reason" data-testid="ret-note-{o.id}" value={ret[o.id]?.note ?? ""} oninput={(e) => (ret[o.id] = { refund: ret[o.id]?.refund ?? "", note: e.currentTarget.value })} />
            <button type="button" data-testid="return-{o.id}" onclick={() => { const r = ret[o.id]; done(runFinance((l) => returnOrder(l, { orderId: o.id, refundCents: toCents(r?.refund || "0") ?? 0, actor, note: r?.note ?? "" })), "Return recorded."); }}>Record return</button>
          {/if}
        </div>
      </article>
    {/each}
    {#if held.length}
      <ul data-testid="holdings">{#each held as h (h.instanceId)}<li>{h.qty} × {h.name} <span class="muted small">{h.instanceId} · {h.custody === "character" ? "held" : h.custody}</span></li>{/each}</ul>
    {/if}
  </section>

  <section aria-labelledby="h-hist">
    <h4 id="h-hist">Transaction history</h4>
    {#if history.length === 0}<p class="muted" data-testid="no-history">No recorded transactions.</p>{:else}
    <table data-testid="history-table"><thead><tr><th>Date</th><th>Type</th><th>Amount</th><th>From / to</th><th>Status</th><th>Reference</th></tr></thead>
      <tbody>{#each history as h (h.key)}
        <tr><td>{h.date || `month ${h.cycle}`}</td><td>{KIND[h.kind] ?? h.kind}</td><td>{OUT.has(h.kind) ? "-" : "+"}{money(h.amount)}</td><td>{nameFor(h.counterpartyId)}{h.kind === "deposit" ? "cash → bank" : h.kind === "withdrawal" ? "bank → cash" : ""}</td><td>Completed</td><td>{h.agreementId || h.note || ""}</td></tr>
      {/each}</tbody></table>
    {/if}
  </section>
</div>

{#if repoFor}
  <RepoDialog agreement={repoFor} characterName={row?.name ?? ""} onclose={() => (repoFor = null)} onresult={(r) => { msg = r; }} />
{/if}

<style>
  .scrim { position: fixed; inset: 0; background: var(--color-scrim); z-index: var(--z-modal); }
  .modal { position: fixed; z-index: calc(var(--z-modal) + 1); top: 4vh; left: 50%; transform: translateX(-50%); width: min(880px, 96vw); max-height: 92vh; overflow-y: auto; background: var(--color-panel); border: 1px solid var(--color-line); border-radius: var(--radius-m); padding: var(--space-4); display: grid; gap: var(--space-3); }
  .modal:focus { outline: none; }
  .mh { display: flex; justify-content: space-between; align-items: center; }
  h3, h4 { margin: 0; } h4 { margin-bottom: var(--space-2); font-size: var(--text-base); }
  .muted { color: var(--color-text-muted); font-weight: 400; } .small { font-size: var(--text-xs); }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: var(--space-2); margin: 0 0 var(--space-2); }
  .grid div { background: var(--color-panel-raised); border-radius: var(--radius-s); padding: 6px 10px; }
  dt { font-size: var(--text-xs); color: var(--color-text-muted); } dd { margin: 0; font-weight: 600; }
  .neg, .err { color: var(--color-critical); }
  .repo { border: 1px solid var(--color-critical); color: var(--color-critical); border-radius: var(--radius-s); padding: 0 6px; font-size: var(--text-xs); font-weight: 800; letter-spacing: 0.08em; vertical-align: middle; }
  .notice { margin: 0; padding: var(--space-2) var(--space-3); border: 1px solid var(--color-line); border-radius: var(--radius-s); background: var(--color-panel-raised); } .notice.err { border-color: var(--color-critical); }
  .form { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: var(--space-2); margin: var(--space-2) 0; align-items: end; }
  label { display: grid; gap: 2px; font-size: var(--text-sm); } label.chk { display: flex; gap: 6px; align-items: center; }
  .agr { border: 1px solid var(--color-line); border-radius: var(--radius-m); padding: var(--space-3); margin-bottom: var(--space-3); display: grid; gap: var(--space-2); }
  .agr header { display: grid; }
  .acts { display: flex; flex-wrap: wrap; gap: var(--space-2); align-items: center; }
  .repo-btn { border-color: var(--color-critical); color: var(--color-text); background: color-mix(in srgb, var(--color-critical) 28%, var(--color-panel)); }
  .repo-btn:disabled { opacity: 0.45; }
  .link { background: none; border: 0; color: var(--accent-text); text-align: left; padding: 0; cursor: pointer; }
  table { width: 100%; border-collapse: collapse; font-size: var(--text-sm); } th, td { text-align: left; padding: 3px 6px; border-bottom: 1px solid var(--color-line-soft); }
  tr.unpaid td { color: var(--color-critical); } tr.waived td, tr.settled td { color: var(--color-text-muted); }
</style>
