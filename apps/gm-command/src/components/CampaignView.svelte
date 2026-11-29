<script lang="ts">
  /** The short campaign builder: one screen, saved on this device. */
  import { Download, Plus, Trash2, Upload } from "lucide-svelte";
  import { campaign, parseCampaign } from "../lib/campaign.svelte";
  import { ERAS, isEra } from "../lib/era";
  import { settings } from "../lib/settings.svelte";

  const c = $derived(campaign.value);
  let message = $state("");
  let fileInput: HTMLInputElement;

  const slug = () => (c.name || "campaign").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "campaign";

  function exportFile() {
    const url = URL.createObjectURL(new Blob([campaign.toJson()], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slug()}.blackbox-campaign.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    message = "Campaign exported to a file.";
  }

  async function importFile(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    try {
      const next = parseCampaign(await file.text());
      campaign.replace(next);
      settings.update({ era: next.era });
      message = `Imported “${next.name || "unnamed campaign"}”.`;
    } catch (e) {
      message = e instanceof Error ? e.message : "Could not import that file.";
    }
  }

  function setEra(value: string) {
    if (!isEra(value)) return;
    campaign.update({ era: value });
    settings.update({ era: value });
  }
</script>

<div class="cv" data-testid="campaign-view">
  <div class="cv__bar">
    <p class="cv__hint">Saved on this device as you type. Export a file to back it up or move it.</p>
    <div class="cv__actions">
      <button type="button" data-testid="campaign-export" onclick={exportFile}><Download size={16} aria-hidden="true" /> Export</button>
      <button type="button" data-testid="campaign-import" onclick={() => fileInput.click()}><Upload size={16} aria-hidden="true" /> Import</button>
      <input bind:this={fileInput} type="file" accept=".json,application/json" hidden data-testid="campaign-import-input" onchange={importFile} />
    </div>
  </div>
  <p class="cv__message" role="status" data-testid="campaign-message">{message}</p>

  <div class="cv__grid">
    <section class="card" aria-labelledby="cv-basics">
      <h2 id="cv-basics">Campaign</h2>
      <label>Name<input data-testid="campaign-name" value={c.name} oninput={(e) => campaign.update({ name: e.currentTarget.value })} /></label>
      <div class="row">
        <label>Default era
          <select data-testid="campaign-era" value={c.era} onchange={(e) => setEra(e.currentTarget.value)}>
            {#each ERAS as e (e.id)}<option value={e.id}>{e.label}</option>{/each}
          </select>
        </label>
        <label>Era label<input placeholder="e.g. Winter, Year 2" value={c.eraLabel} oninput={(e) => campaign.update({ eraLabel: e.currentTarget.value })} /></label>
      </div>
      <div class="row">
        <label>Start date<input value={c.startDate} placeholder="In-game date" oninput={(e) => campaign.update({ startDate: e.currentTarget.value })} /></label>
        <label>Location<input value={c.location} oninput={(e) => campaign.update({ location: e.currentTarget.value })} /></label>
      </div>
      <label>Premise<textarea rows="4" value={c.premise} oninput={(e) => campaign.update({ premise: e.currentTarget.value })}></textarea></label>
      <label>Optional rules in play<textarea rows="3" value={c.optionalRules} oninput={(e) => campaign.update({ optionalRules: e.currentTarget.value })}></textarea></label>
    </section>

    <div class="stack">
      <section class="card" aria-labelledby="cv-pcs">
        <header><h2 id="cv-pcs">Player characters</h2>
          <button type="button" data-testid="add-pc" onclick={() => campaign.addPc()}><Plus size={15} aria-hidden="true" /> Add</button></header>
        {#each c.pcs as pc (pc.id)}
          <div class="item" data-testid="pc-row">
            <input aria-label="Character name" placeholder="Character" value={pc.name} oninput={(e) => campaign.editPc(pc.id, { name: e.currentTarget.value })} />
            <input aria-label="Player" placeholder="Player" value={pc.player} oninput={(e) => campaign.editPc(pc.id, { player: e.currentTarget.value })} />
            <button type="button" class="icon" aria-label="Remove character" onclick={() => campaign.removePc(pc.id)}><Trash2 size={15} aria-hidden="true" /></button>
          </div>
        {:else}
          <p class="empty">No characters yet.</p>
        {/each}
      </section>

      <section class="card" aria-labelledby="cv-sessions">
        <header><h2 id="cv-sessions">Sessions</h2>
          <button type="button" data-testid="add-session" onclick={() => campaign.addSession()}><Plus size={15} aria-hidden="true" /> Add</button></header>
        {#each c.sessions as s (s.id)}
          <div class="item item--session" data-testid="session-row">
            <input aria-label="Session title" value={s.title} oninput={(e) => campaign.editSession(s.id, { title: e.currentTarget.value })} />
            <input aria-label="Session date" type="date" value={s.date} oninput={(e) => campaign.editSession(s.id, { date: e.currentTarget.value })} />
            <button type="button" class="icon" aria-label="Remove session" onclick={() => campaign.removeSession(s.id)}><Trash2 size={15} aria-hidden="true" /></button>
            <textarea rows="2" aria-label="Session summary" placeholder="What happened, loose ends" value={s.summary} oninput={(e) => campaign.editSession(s.id, { summary: e.currentTarget.value })}></textarea>
          </div>
        {:else}
          <p class="empty">No sessions yet.</p>
        {/each}
      </section>
    </div>
  </div>
</div>

<style>
  .cv {
    max-width: 1100px;
    margin: 0 auto;
    padding: var(--space-4);
  }
  .cv__bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }
  .cv__hint,
  .cv__message {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
  .cv__message {
    min-height: 1.4em;
    margin: 4px 0 var(--space-2);
  }
  .cv__actions,
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .cv__grid {
    display: grid;
    grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
    gap: var(--space-3);
    align-items: start;
  }
  .stack {
    display: grid;
    gap: var(--space-3);
  }
  .card {
    display: grid;
    gap: var(--space-2);
    padding: var(--space-3);
    border: 1px solid var(--color-line);
    border-radius: var(--radius-m);
    background: color-mix(in srgb, var(--color-panel) 94%, transparent);
  }
  h2 {
    margin: 0;
    font-size: var(--text-base);
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  label {
    display: grid;
    gap: 4px;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 600;
  }
  .row {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--space-2);
  }
  input,
  select,
  textarea {
    min-width: 0;
    padding: 7px 9px;
    border: 1px solid var(--color-line);
    border-radius: var(--radius-s);
    background: var(--color-bg);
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
    padding: 5px 10px;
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
  .item {
    display: grid;
    grid-template-columns: 1fr 1fr auto;
    gap: 6px;
  }
  .item--session textarea {
    grid-column: 1 / -1;
  }
  .empty {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
  @media (max-width: 900px) {
    .cv__grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
