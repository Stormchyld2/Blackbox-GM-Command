<script lang="ts">
  import { CharacterSheet, ImportCharacter, type PartyLink } from "@blackbox/sheet-ui";
  import { campaign } from "../lib/campaign.svelte";
  import { characters } from "../lib/characters.svelte";
  import { acceptSubmission, declineSubmission, waitingSubmissions } from "../lib/submissions.svelte";

  const waiting = $derived(waitingSubmissions());
  let reasons = $state<Record<string, string>>({});
  let note = $state("");

  /** The party link is GM Command's campaign: a sheet can push its state to a player character. */
  const party: PartyLink = {
    has: (id) => campaign.value.pcs.some((p) => p.id === id),
    edit: (id, patch) => campaign.edit("pcs", id, patch),
    add: (patch) => campaign.add("pcs", patch),
  };
</script>

{#if waiting.length}
  <section class="submitted no-print" data-testid="submitted" aria-label="Characters sent by players">
    <h3>Characters sent by players ({waiting.length})</h3>
    {#each waiting as w (w.id)}
      <div class="sub" data-testid="submitted-row">
        <span><strong>{w.name}</strong>{w.occupation ? `, ${w.occupation}` : ""} · version {w.version} · for {w.pcName}{w.update ? " · updates the sheet already here" : ""}</span>
        <input aria-label={`Reason for declining ${w.name}`} placeholder="Reason, if declining" bind:value={reasons[w.id]} />
        <button data-testid="submitted-accept" onclick={() => (note = acceptSubmission(w.id))}>Accept</button>
        <button data-testid="submitted-decline" onclick={() => (note = declineSubmission(w.id, reasons[w.id] ?? ""))}>Decline</button>
      </div>
    {/each}
    <small>Accepting adds the sheet as that player character. Fields only the GM sets (GM build, approvals, campaign rules, starting standing) are reset.</small>
    {#if note}<small role="alert">{note}</small>{/if}
  </section>
{/if}
<div class="import-bar no-print"><ImportCharacter store={characters} /> <small>Characters exported from the Blackbox Character Creator.</small></div>
<CharacterSheet store={characters} {party} />

<style>
  .submitted { margin: var(--space-3) var(--space-4) 0; padding: var(--space-3); background: var(--color-panel); border: 1px solid var(--color-line); border-radius: var(--radius-m, 6px); display: grid; gap: var(--space-2); }
  .submitted h3 { margin: 0; font-size: var(--text-base); }
  .sub { display: flex; gap: var(--space-2); align-items: center; flex-wrap: wrap; }
  .sub span { flex: 1 1 260px; }
  .import-bar { padding: var(--space-3) var(--space-4) 0; display: flex; gap: var(--space-2); align-items: center; color: var(--color-text-muted); }
</style>
