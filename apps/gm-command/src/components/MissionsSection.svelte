<script lang="ts">
  import { toasts } from "../lib/toasts.svelte";
  /**
   * Missions and jobs. Only the GM creates them (including the Dead Zone board). Players with sharing on see what is
   * published, apply, and wait here for an answer. The weekly jobs are a software default, not a tabletop rule.
   */
  import { onMount } from "svelte";
  import { campaign } from "../lib/campaign.svelte";
  import { acceptApplication, declineApplication, payJob, waitingJobs, weeklyJobs } from "../lib/missions.svelte";
  import { era } from "../lib/finance.svelte";
  import CollectionEditor from "./CollectionEditor.svelte";

  let { compact = false }: { compact?: boolean } = $props();
  const settings = $derived(campaign.value.missionSettings);
  const waiting = $derived(waitingJobs());
  const toPay = $derived(campaign.value.missions.filter((m) => m.status === "closed" && String(m.assigned) && Number(m.paidCents) === 0 && String(m.payAmount).trim()));
  let reasons = $state<Record<string, string>>({});
  let note = $state("");
  let added = $state(0);
  onMount(() => { added = weeklyJobs(); if (added) toasts.info("Weekly jobs added", `${added} weekly job${added === 1 ? "" : "s"} added for this week.`); });
  const set = (patch: Partial<typeof settings>) => campaign.update({ missionSettings: { ...settings, ...patch } });
</script>

<div class="ms" data-testid="missions-section">
  <section class="card" aria-label="Weekly jobs">
    <h3>Weekly jobs</h3>
    <p class="muted">Software default from F26, not a tabletop rule: each in-game week, up to this many sample jobs for the current era are added from the mission boards. Edit, withdraw or turn them off any time.</p>
    <div class="row">
      <label>Jobs per week (0 is off)
        <input type="number" min="0" max="10" data-testid="missions-per-week" value={settings.perWeek} oninput={(e) => set({ perWeek: Math.min(10, Math.max(0, Math.floor(Number(e.currentTarget.value)) || 0)) })} />
      </label>
      <label class="chk"><input type="checkbox" data-testid="missions-auto" checked={settings.autoPublish} onchange={(e) => set({ autoPublish: e.currentTarget.checked })} /> Put them on the board straight away (otherwise they wait as drafts)</label>
      {#if era() === "dead-zone"}
        <label class="chk"><input type="checkbox" data-testid="missions-dz" checked={settings.useProposedDeadZone} onchange={(e) => set({ useProposedDeadZone: e.currentTarget.checked })} /> Use the proposed Dead Zone sample jobs (not yet approved)</label>
      {/if}
    </div>
    <p class="muted">Generated through week {settings.generatedThrough}. Pay on the sample jobs is described in kind; the amounts are yours to set.</p>
  </section>

  {#if waiting.length}
    <section class="card" aria-label="Applications" data-testid="applications">
      <h3>Applications ({waiting.length})</h3>
      {#each waiting as w (w.id)}
        <div class="app" data-testid="application-row">
          <span><strong>{w.pcName}</strong> for <em>{w.jobTitle}</em>{w.note ? `: “${w.note}”` : ""}</span>
          <input aria-label={`Reason for declining ${w.pcName}`} placeholder="Reason, if declining" bind:value={reasons[w.id]} />
          <button data-testid="application-accept" onclick={() => (note = acceptApplication(w.id))}>Accept</button>
          <button data-testid="application-decline" onclick={() => (note = declineApplication(w.id, reasons[w.id] ?? ""))}>Decline</button>
        </div>
      {/each}
      <small>Accepting assigns the character to the job. Nothing else changes until you close the job.</small>
    </section>
  {/if}

  {#if toPay.length}
    <section class="card" aria-label="Payment" data-testid="payments">
      <h3>Ready to pay</h3>
      {#each toPay as m (m.id)}
        <div class="app" data-testid="payment-row">
          <span><strong>{m.title}</strong>: ${String(m.payAmount)} to each assigned character, into {m.payAccount}</span>
          <button data-testid="payment-go" onclick={() => (note = payJob(m.id))}>Pay</button>
        </div>
      {/each}
    </section>
  {/if}
  {#if note}<p role="alert" data-testid="missions-note">{note}</p>{/if}

  <CollectionEditor collection="missions" {compact} />
</div>

<style>
  .ms { display: grid; gap: var(--space-3); }
  .card { padding: var(--space-3); background: var(--color-panel); border: 1px solid var(--color-line); border-radius: var(--radius-m, 6px); display: grid; gap: var(--space-2); }
  h3 { margin: 0; font-size: var(--text-base); }
  .muted, small { color: var(--color-text-muted); font-size: var(--text-sm); margin: 0; }
  .row { display: flex; gap: var(--space-3); flex-wrap: wrap; align-items: end; }
  label { display: grid; gap: 3px; font-size: var(--text-xs); font-weight: 600; color: var(--color-text-muted); }
  label.chk { display: flex; gap: 6px; align-items: center; }
  input[type="number"] { width: 90px; }
  input:not([type="checkbox"]) { padding: 6px 8px; border: 1px solid var(--color-line); border-radius: var(--radius-s); background: var(--color-bg); color: var(--color-text); font: inherit; }
  .app { display: flex; gap: var(--space-2); align-items: center; flex-wrap: wrap; }
  .app span { flex: 1 1 260px; }
  button { padding: 6px 10px; border: 1px solid var(--color-line); border-radius: var(--radius-s); background: transparent; color: var(--color-text); cursor: pointer; font: inherit; }
</style>
