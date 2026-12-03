<script lang="ts">
  /** Confirmation for one repossession. Cancel changes nothing; the ledger revalidates everything when confirmed. */
  import { onMount } from "svelte";
  import { CATEGORY_LABELS, outstandingBalance, repossess, unpaidCount, type FinancingAgreement } from "@blackbox/engines";
  import { campaign } from "../lib/campaign.svelte";
  import { ledger, money, newId, runFinance, toCents } from "../lib/finance.svelte";

  let { agreement, characterName, onclose, onresult }: { agreement: FinancingAgreement; characterName: string; onclose: () => void; onresult: (r: { kind: "ok" | "error"; text: string }) => void } = $props();
  // One request ID per dialog: pressing Confirm twice, or a replay, cannot repossess twice.
  const requestId = newId("req");
  let recovered = $state(false);
  let settlement = $state<"closed" | "residual">("closed");
  let residual = $state("");
  let terms = $state("");
  let reason = $state("");
  let error = $state("");
  let box: HTMLDivElement;
  let opener: Element | null = null;
  onMount(() => { opener = document.activeElement; box.focus(); return () => { if (opener instanceof HTMLElement) opener.focus(); }; });

  function confirm() {
    error = "";
    const amount = settlement === "residual" ? toCents(residual) : 0;
    if (settlement === "residual" && (!amount || !terms.trim())) { error = "A residual debt needs an amount and written terms."; return; }
    const r = runFinance((l) => repossess(l, { requestId, agreementId: agreement.id, recovered, settlement, residualAmount: amount ?? 0, residualTerms: terms, gmReason: reason, actor: "GM", date: campaign.value.calendar.date || `day ${campaign.value.calendar.day}` }));
    if (!r.ok) { error = r.error; return; }
    onresult({ kind: "ok", text: r.notes[0] ?? `Repossession of ${agreement.asset.name} recorded.` });
    onclose();
  }
  function key(e: KeyboardEvent) {
    if (e.key === "Escape") { e.stopPropagation(); onclose(); }
    if (e.key === "Tab") {
      const els = [...box.querySelectorAll<HTMLElement>("button, input, select, textarea")].filter((x) => !x.hasAttribute("disabled"));
      const first = els[0], last = els[els.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === box)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  }
  const current = $derived(ledger().agreements.find((a) => a.id === agreement.id) ?? agreement);
</script>

<div class="scrim" role="presentation" onclick={onclose}></div>
<div class="box no-scrollbar" role="alertdialog" aria-modal="true" aria-labelledby="repo-title" aria-describedby="repo-desc" tabindex="-1" bind:this={box} onkeydown={key} data-testid="repo-dialog">
  <h3 id="repo-title">Repossess {agreement.asset.name}?</h3>
  <dl id="repo-desc" class="grid">
    <div><dt>Character</dt><dd data-testid="rd-character">{characterName}</dd></div>
    <div><dt>Financed asset</dt><dd data-testid="rd-asset">{agreement.asset.name}</dd></div>
    <div><dt>Asset instance ID</dt><dd>{agreement.asset.instanceId || "none"}</dd></div>
    <div><dt>Agreement</dt><dd>{agreement.id} · {CATEGORY_LABELS[agreement.category]} · {money(agreement.total)} over {agreement.term} months</dd></div>
    <div><dt>Outstanding balance</dt><dd data-testid="rd-balance">{money(outstandingBalance(current))}</dd></div>
    <div><dt>Unpaid installments</dt><dd data-testid="rd-unpaid">{unpaidCount(current)}</dd></div>
  </dl>
  <ul class="cons">
    <li><b>Financial:</b> the agreement is closed and its monthly installment leaves recurring expenses. Payments already made stay in the history. No refund is paid and no cash is created.</li>
    <li><b>Inventory:</b> only this asset ({agreement.asset.name}) leaves the character's possession and goes to the lender. Nothing else is removed.</li>
    <li><b>Record:</b> a repossession event is saved and REPO stays on this character's card for this campaign.</li>
  </ul>
  <label class="chk"><input type="checkbox" data-testid="rd-recovered" bind:checked={recovered} /> The lender has actually recovered this asset</label>
  {#if !recovered}<p class="small muted">Leave this unticked if recovery has not happened. The agreement then stays defaulted with recovery pending and no repossession is recorded.</p>{/if}
  <fieldset>
    <legend>Settlement outcome</legend>
    <label class="chk"><input type="radio" name="settle" value="closed" bind:group={settlement} /> Close and settle the remaining obligation (default)</label>
    <label class="chk"><input type="radio" name="settle" value="residual" data-testid="rd-residual" bind:group={settlement} /> Record an agreed residual debt</label>
    {#if settlement === "residual"}
      <label>Residual amount ($)<input data-testid="rd-amount" bind:value={residual} /></label>
      <label>Terms<input data-testid="rd-terms" bind:value={terms} /></label>
    {/if}
  </fieldset>
  <label>GM-only reason (optional)<input data-testid="rd-reason" bind:value={reason} /></label>
  {#if error}<p class="err" role="alert" data-testid="rd-error">{error}</p>{/if}
  <div class="acts">
    <button type="button" data-testid="rd-cancel" onclick={onclose}>Cancel</button>
    <button type="button" class="danger" data-testid="rd-confirm" onclick={confirm}>{recovered ? "Confirm repossession" : "Record recovery as pending"}</button>
  </div>
</div>

<style>
  .scrim { position: fixed; inset: 0; background: var(--color-scrim); z-index: calc(var(--z-modal) + 10); }
  .box { position: fixed; z-index: calc(var(--z-modal) + 11); top: 8vh; left: 50%; transform: translateX(-50%); width: min(620px, 94vw); max-height: 84vh; overflow-y: auto; background: var(--color-panel); border: 1px solid var(--color-critical); border-radius: var(--radius-m); padding: var(--space-4); display: grid; gap: var(--space-3); }
  .box:focus { outline: none; }
  h3 { margin: 0; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: var(--space-2); margin: 0; }
  .grid div { background: var(--color-panel-raised); border-radius: var(--radius-s); padding: 6px 10px; }
  dt { font-size: var(--text-xs); color: var(--color-text-muted); } dd { margin: 0; font-weight: 600; }
  .cons { margin: 0; padding-left: 1.1em; display: grid; gap: 4px; font-size: var(--text-sm); }
  label { display: grid; gap: 2px; font-size: var(--text-sm); } label.chk { display: flex; gap: 6px; align-items: center; }
  fieldset { border: 1px solid var(--color-line); border-radius: var(--radius-s); display: grid; gap: var(--space-2); }
  .small { font-size: var(--text-xs); margin: 0; } .muted { color: var(--color-text-muted); } .err { color: var(--color-critical); margin: 0; }
  .acts { display: flex; justify-content: flex-end; gap: var(--space-2); }
  .danger { border-color: var(--color-critical); color: var(--color-text); background: color-mix(in srgb, var(--color-critical) 28%, var(--color-panel)); }
</style>
