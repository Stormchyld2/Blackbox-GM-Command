<script lang="ts">
  /** The short campaign builder: one screen, saved on this device. */
  import { Download, Share2, Upload } from "lucide-svelte";
  import { TIERS } from "@blackbox/engines";
  import { campaignFileJson, campaignFileName } from "@blackbox/sheet-ui";
  import CampaignRulesCard from "./CampaignRulesCard.svelte";
  import { campaign, parseCampaignFile } from "../lib/campaign.svelte";
  import { exportImages } from "../lib/handoutImages";
  import { replaceCampaignFile } from "../lib/campaignBackups";
  import { maps } from "../lib/maps.svelte";
  import { mailImageIds } from "../lib/mail.svelte";
  import { ERAS, isEra } from "../lib/era";
  import { nav } from "../lib/nav.svelte";
  import { SECTIONS } from "../lib/sections";
  import { settings } from "../lib/settings.svelte";
  import CollectionEditor from "./CollectionEditor.svelte";
  import SectionBody from "./SectionBody.svelte";

  const c = $derived(campaign.value);
  let message = $state("");
  let fileInput = $state<HTMLInputElement>();

  const slug = () => (c.name || "campaign").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "campaign";

  async function exportFile() {
    const url = URL.createObjectURL(new Blob([maps.embed(campaign.toJson(await exportImages([...campaign.handoutImageIds(), ...maps.imageIds(), ...mailImageIds()])))], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slug()}.blackbox-campaign.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    message = "Campaign exported to a file.";
  }

  const TIER_LABEL = { constrained: "Constrained", ordinary: "Ordinary", "well-supported": "Well-supported" } as const;
  function shareFile() {
    const file = campaign.shareFile();
    const url = URL.createObjectURL(new Blob([campaignFileJson(file)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = campaignFileName(file);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    message = "Campaign file for players saved: it carries only the era, resource tier and optional rules. Send it to each player.";
  }

  async function importFile(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    try {
      if (file.size > 256 * 1024 * 1024) throw new Error("Campaign file exceeds 256 MB.");
      const text = await file.text();
      const { campaign: next } = parseCampaignFile(text);
      if (!confirm(`Replace "${c.name || "Unnamed campaign"}" with "${next.name || "Unnamed campaign"}"?`)) { message = "Import cancelled."; return; }
      const { restored, mapCount } = await replaceCampaignFile(text);
      message = `Imported “${next.name || "unnamed campaign"}”. The previous campaign, maps and referenced images were backed up on this device.${restored ? ` ${restored} handout image${restored === 1 ? "" : "s"} restored.` : ""}${mapCount ? ` ${mapCount} map${mapCount === 1 ? "" : "s"} restored.` : ""}`;
    } catch (e) {
      message = e instanceof Error ? e.message : "Could not import that file.";
    }
  }

  function onTabKeydown(event: KeyboardEvent) {
    const i = SECTIONS.findIndex(s => s.id === nav.campaignSection);
    const next = event.key === "Home" ? SECTIONS[0] : event.key === "End" ? SECTIONS[SECTIONS.length - 1] : event.key === "ArrowRight" ? SECTIONS[(i + 1) % SECTIONS.length] : event.key === "ArrowLeft" ? SECTIONS[(i + SECTIONS.length - 1) % SECTIONS.length] : undefined;
    if (!next) return;
    event.preventDefault();
    nav.campaignSection = next.id;
    document.getElementById("campaign-tab-" + next.id)?.focus();
  }
  function setupStock() {
    if (!confirm("Initialize inventory once for this campaign's selected era? Existing stock and reservations will be preserved.")) return;
    const result=campaign.initializeStock();
    message=result.ok ? `Stock setup complete: ${result.summary.initialized} initialized, ${result.summary.preserved} preserved, ${result.summary.unresolved} offers awaiting released quantities or access.` : `Stock setup failed: ${result.reason}`;
  }
  function setEra(value: string) {
    if (!isEra(value)) return;
    campaign.update({ era: value });
    settings.update({ era: value });
  }
</script>

<div class="cv" data-testid="campaign-view">
  {#if campaign.saveFailed}
    {#if campaign.persistenceError}<p role="alert">{campaign.persistenceError}</p>{/if}
    <div role="alert" class="card">Not saved — changes may be lost on reload. Export your campaign or retry saving.
      <div class="cv__actions"><button type="button" onclick={() => campaign.save()}>Retry save</button><button type="button" onclick={exportFile}>Emergency export</button><button type="button" onclick={() => { if (confirm("Discard unsaved changes and reopen the saved campaign?")) campaign.reloadFromDisk(); }}>Reload saved campaign</button></div>
    </div>
  {/if}
  <div class="cv__tabs" role="tablist" aria-label="Campaign sections" tabindex="-1" onkeydown={onTabKeydown}>
    {#each SECTIONS as s (s.id)}
      <button
        type="button"
        role="tab"
        id="campaign-tab-{s.id}"
        aria-controls="campaign-panel-{s.id}"
        tabindex={nav.campaignSection === s.id ? 0 : -1}
        class="cv__tab"
        aria-selected={nav.campaignSection === s.id}
        data-testid="section-{s.id}"
        onclick={() => (nav.campaignSection = s.id)}>{s.title}</button
      >
    {/each}
  </div>

  <div role="tabpanel" id="campaign-panel-{nav.campaignSection}" aria-labelledby="campaign-tab-{nav.campaignSection}">
  {#if nav.campaignSection === "overview"}
    <div class="cv__bar">
      <p class="cv__hint">{campaign.saveFailed ? "Not saved" : "Changes save on this device as you type."} Export a file to back it up or move it.</p>
      <div class="cv__actions">
        <button type="button" data-testid="campaign-export" onclick={exportFile}><Download size={16} aria-hidden="true" /> Export</button>
        <button type="button" data-testid="campaign-import" onclick={() => fileInput?.click()}><Upload size={16} aria-hidden="true" /> Import</button>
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
        <label>Resource tier (F07.8)
          <select data-testid="campaign-tier" value={c.resourceTier} onchange={(e) => campaign.update({ resourceTier: TIERS.find((t) => t === e.currentTarget.value) ?? "ordinary" })}>
            {#each TIERS as t (t)}<option value={t}>{TIER_LABEL[t]}</option>{/each}
          </select>
        </label>
        <label>Optional rules in play<textarea rows="3" value={c.optionalRules} oninput={(e) => campaign.update({ optionalRules: e.currentTarget.value })}></textarea></label>
        <CampaignRulesCard />
        {#if !campaign.stockReady}
          <button type="button" data-testid="campaign-initialize-stock" onclick={setupStock}>Initialize campaign inventory</button>
          <p class="cv__hint">One-time setup for the selected era. Known quantities are populated automatically; unresolved offers remain unavailable until confirmed.</p>
        {:else}
          <p class="cv__hint">Campaign inventory initialized. Reloading will not refill stock.</p>
        {/if}
        <div class="row">
          <button type="button" data-testid="campaign-share" onclick={shareFile}><Share2 size={16} aria-hidden="true" /> Save campaign file for players</button>
          <span class="cv__hint">Era, resource tier, optional rules and switches, and starting standing only. Players import it in the Character Creator.</span>
        </div>
      </section>

      <section class="card" aria-labelledby="cv-prep">
        <h2 id="cv-prep">Next session prep</h2>
        <CollectionEditor collection="prep" />
        <p class="cv__hint">Every other section is in the tabs above. On the GM Screen they open as modals with Ctrl+Shift shortcuts.</p>
      </section>
    </div>
  {:else}
    <section class="card" data-testid="campaign-section-body">
      <SectionBody id={nav.campaignSection} />
    </section>
  {/if}
  </div>
</div>

<style>
  .cv {
    max-width: 1100px;
    margin: 0 auto;
    padding: var(--space-4);
  }
  .cv__tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-bottom: var(--space-3);
    padding-bottom: var(--space-2);
    border-bottom: 1px solid var(--color-line);
  }
  .cv__tab {
    border-color: transparent;
  }
  .cv__tab[aria-selected="true"] {
    border-color: var(--accent);
    background: var(--accent-soft);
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
  .cv__actions {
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
  @media (max-width: 900px) {
    .cv__grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
