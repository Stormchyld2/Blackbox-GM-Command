<script lang="ts">
  /** Versioned F28 preset selection plus independent Session Zero switches. */
  import { COMPLEXITY_PRESETS, F28_CONFIGURATION_OPTIONS, F28_MANIFEST_VERSION, OPTIONAL_RULES, optionalRuleValue, resolveIndependentConfigurationOptions } from "@blackbox/rules";
  import { campaign } from "../lib/campaign.svelte";

  const switches = $derived(campaign.value.optionalRuleSwitches);
  const complexityOptions = F28_CONFIGURATION_OPTIONS.filter((option) =>
    option.dimension === "complexity" && option.availablePresets.includes("custom") &&
    (option.status === "approved" || option.status === "owner-governed")
  );
  const activeOptionLabels = $derived(campaign.value.configuration.activeOptionIds.map((id) =>
    F28_CONFIGURATION_OPTIONS.find((option) => option.id === id)?.label ?? id
  ));
  let pendingPreset = $state(campaign.value.configuration.preset);
  let customOptionIds = $state([...campaign.value.configuration.activeOptionIds]);
  let boundaryConfirmed = $state(false);
  let statusMessage = $state("");
  let recoveryApproval = $state<Record<string, boolean>>({});
  let recoveryPrerequisites = $state<Record<string, boolean>>({});
  let recoveryMessage = $state("");
  const suspendedEvents = $derived(campaign.value.moduleEvents.filter((event) => event.status === "suspended"));
  const reviewEvents = $derived(campaign.value.moduleEvents.filter((event) => event.status === "review-required"));

  const independentOptionLabels: Record<string, string> = {
    tone: "F28B tone/lethality dials",
    lethality: "F28B tone/lethality dials",
    resolve: "F28A Resolve",
    mortality: "F07A Gentle death",
    "group-conflict": "F12C force clashes",
    anomalies: "F25 anomaly/horror content",
    "circumstance-d20": "R02 Push and R04 circumstance D20",
    "crafting-quality-risk": "F21 workmanship/quality detail",
    "map-exploration": "F19D detailed exploration applications",
  };
  function set(id: string, choice: string, def: string) {
    if (choice !== def && independentOptionLabels[id]) {
      const option = F28_CONFIGURATION_OPTIONS.find((item) => item.label.startsWith(independentOptionLabels[id]));
      if (!option) {
        statusMessage = `Optional rule not applied: missing canonical manifest entry for ${id}.`;
        return;
      }
      try {
        resolveIndependentConfigurationOptions([option.id]);
      } catch (error) {
        statusMessage = `Optional rule not applied: ${error instanceof Error ? error.message : "dependency validation failed"}`;
        return;
      }
    }
    const next = { ...campaign.value.optionalRuleSwitches };
    if (choice === def) delete next[id];
    else next[id] = choice;
    campaign.update({ optionalRuleSwitches: next });
  }
  function toggleCustomOption(id: string, checked: boolean) {
    customOptionIds = checked
      ? [...new Set([...customOptionIds, id])]
      : customOptionIds.filter((value) => value !== id);
  }
  function recoverEvent(eventId: string) {
    const commandId = `f28-recovery-${eventId}-${campaign.value.configuration.revision}`;
    const result = campaign.recoverModuleEvent(eventId, commandId, { gmApproved: recoveryApproval[eventId] === true, prerequisitesValid: recoveryPrerequisites[eventId] === true });
    recoveryMessage = result.ok ? (result.status === "review-required" ? `Event ${eventId} requires separate GM adjudication; it was not replayed.` : `Event ${eventId} returned to the future queue.`) : `Recovery not applied: ${result.reason}`;
  }
  function applyPreset() {
    const result = campaign.applyComplexityChange(
      pendingPreset,
      pendingPreset === "custom" ? customOptionIds : [],
      { gmApproved: true, meaningfulBoundary: boundaryConfirmed },
    );
    if (!result.ok) {
      statusMessage = `Preset not applied: ${result.reason}`;
      return;
    }
    statusMessage = `Applied ${pendingPreset}. ${result.suspendedEventIds.length} pending module event(s) suspended; ${result.disabledOptionIds.length} module(s) disabled.`;
    boundaryConfirmed = false;
    customOptionIds = [...campaign.value.configuration.activeOptionIds];
  }
</script>

<details class="rules" data-testid="campaign-rules-card">
  <summary>Campaign rules and complexity</summary>
  <p class="hint">Complexity changes alter record depth and approved detail, never core arithmetic. Changes create a pre-change backup and must be applied at a meaningful campaign boundary. Pending effects owned by disabled modules are suspended, not deleted or replayed.</p>

  <section class="complexity" aria-label="F28 complexity preset">
    <label for="complexity-preset">Complexity preset</label>
    <select id="complexity-preset" data-testid="complexity-preset" bind:value={pendingPreset}>
      {#each COMPLEXITY_PRESETS as preset (preset.id)}
        <option value={preset.id}>{preset.label}{preset.default ? " (default)" : ""}</option>
      {/each}
    </select>
    {#if pendingPreset === "custom"}
      <p class="hint">Select only approved complexity modules. Independent Session Zero choices remain separate.</p>
      {#each complexityOptions as option (option.id)}
        <label class="module-option">
          <input
            type="checkbox"
            data-testid="complexity-option-{option.id}"
            checked={customOptionIds.includes(option.id)}
            onchange={(event) => toggleCustomOption(option.id, event.currentTarget.checked)}
          />
          <span>{option.label}</span>
        </label>
      {/each}
    {:else}
      <p class="hint">Active complexity detail: {activeOptionLabels.length ? activeOptionLabels.join(", ") : "preset-defined core detail only"}.</p>
    {/if}
    <label class="boundary-confirm">
      <input type="checkbox" data-testid="complexity-boundary" bind:checked={boundaryConfirmed} />
      <span>I confirm this change is being applied at a meaningful campaign boundary and has GM approval.</span>
    </label>
    <button type="button" data-testid="apply-complexity-preset" disabled={!boundaryConfirmed || pendingPreset === campaign.value.configuration.preset && campaign.value.configuration.manifestVersion === F28_MANIFEST_VERSION && (pendingPreset !== "custom" || customOptionIds.join("|") === campaign.value.configuration.activeOptionIds.join("|"))} onclick={applyPreset}>Apply preset</button>
    <p class="hint" data-testid="complexity-status" aria-live="polite">{statusMessage}</p>
    <p class="hint">Manifest {campaign.value.configuration.manifestVersion} · revision {campaign.value.configuration.revision}</p>
  </section>

  {#if suspendedEvents.length || reviewEvents.length}
    <hr />
    <section class="event-recovery" data-testid="module-event-recovery" aria-label="Suspended module events">
      <strong>Suspended module events</strong>
      <p class="hint">Re-enabling a module does not automatically resume its events. Each event requires GM approval and prerequisite review. Overdue events are held for adjudication, never replayed automatically.</p>
      {#each suspendedEvents as event (event.id)}
        <div class="event-row" data-testid="suspended-event-{event.id}">
          <span>{F28_CONFIGURATION_OPTIONS.find((option) => option.id === event.optionId)?.label ?? event.optionId} · Event {event.id} · Due day {event.dueDay}</span>
          <label class="module-option"><input type="checkbox" data-testid="approve-recovery-{event.id}" checked={recoveryApproval[event.id] === true} onchange={(e) => recoveryApproval = { ...recoveryApproval, [event.id]: e.currentTarget.checked }} /> I approve recovery</label>
          <label class="module-option"><input type="checkbox" data-testid="verify-recovery-{event.id}" checked={recoveryPrerequisites[event.id] === true} onchange={(e) => recoveryPrerequisites = { ...recoveryPrerequisites, [event.id]: e.currentTarget.checked }} /> I verified prerequisites remain valid</label>
          <p class="hint">{campaign.value.configuration.activeOptionIds.includes(event.optionId) ? "Owning module is active; review may proceed." : "Re-enable the owning module before recovering this event."}</p>
          <button type="button" data-testid="recover-event-{event.id}" disabled={!campaign.value.configuration.activeOptionIds.includes(event.optionId) || !recoveryApproval[event.id] || !recoveryPrerequisites[event.id]} onclick={() => recoverEvent(event.id)}>Review and recover</button>
        </div>
      {/each}
      {#each reviewEvents as event (event.id)}
        <p class="hint" data-testid="event-review-required-{event.id}">Event {event.id} is held for separate GM adjudication. No catch-up or replay has occurred.</p>
      {/each}
      <p class="hint" aria-live="polite" data-testid="event-recovery-status">{recoveryMessage}</p>
    </section>
  {/if}

  <hr />
  <p class="hint">Independent Session Zero and optional rule choices are not inferred from complexity. Proposed and provisional procedures are shown but cannot be enabled as official rules here.</p>
  {#each OPTIONAL_RULES.filter((rule) => rule.id !== "complexity") as r (r.id)}
    <label title={r.effect}>{r.name}
      <select
        data-testid="rule-{r.id}"
        value={optionalRuleValue(switches, r.id)}
        disabled={r.status === "proposed" || r.status === "provisional"}
        onchange={(e) => set(r.id, e.currentTarget.value, r.default)}
      >
        {#each r.choices as ch (ch.id)}<option value={ch.id}>{ch.label}{ch.id === r.default ? " (default)" : ""}</option>{/each}
      </select>
      {#if r.status === "proposed" || r.status === "provisional"}
        <small class="status">{r.status === "proposed" ? "Proposed — playtest only" : "Provisional — approval boundary required"}</small>
      {/if}
    </label>
  {/each}
</details>

<style>
  .rules { border: 1px solid var(--border, #444); border-radius: 6px; padding: 8px 12px; }
  .rules summary { cursor: pointer; font-weight: 600; }
  .rules label { display: grid; grid-template-columns: minmax(180px, 1fr) minmax(160px, 1fr); gap: 8px; align-items: center; margin-top: 6px; }
  .complexity { margin-top: 10px; display: grid; gap: 8px; }
  .event-recovery { display: grid; gap: 8px; margin-top: 10px; }
  .event-row { display: grid; gap: 6px; padding: 8px; border: 1px solid var(--border, #444); border-radius: 5px; }
  .complexity > label:first-child { font-weight: 600; }
  .module-option, .boundary-confirm { grid-template-columns: auto 1fr !important; align-items: start !important; }
  .module-option input, .boundary-confirm input { margin-top: 3px; }
  .hint { margin: 6px 0 0; opacity: 0.8; font-size: 0.9em; }
  .status { grid-column: 1 / -1; opacity: 0.75; font-size: 0.82em; }
</style>
