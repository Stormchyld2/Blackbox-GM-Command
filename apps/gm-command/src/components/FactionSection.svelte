<script lang="ts">
  /**
   * Factions with numeric standing (F16 "Standing (numeric)", F23 "Standing",
   * GM-07). Each standing is an integer toward ONE named audience, starting at
   * 0, moved only by a recorded, evidenced event (minor, significant or major),
   * clamped, one event once. Bands are cues, not modifiers. Scale, bands and
   * steps come from the verified rules data through @blackbox/engines.
   */
  import { Plus, Trash2 } from "lucide-svelte";
  import {
    STANDING_MAX,
    STANDING_MIN,
    STANDING_STEPS,
    clockTier,
    isValidStanding,
    standingBand,
    type StandingTier,
  } from "@blackbox/engines";
  import StandingMeter from "./StandingMeter.svelte";
  import { campaign, type Faction, type Standing } from "../lib/campaign.svelte";

  let { compact = false }: { compact?: boolean } = $props();

  const TIERS = Object.keys(STANDING_STEPS) as StandingTier[];
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const signed = (n: number) => (n > 0 ? `+${n}` : String(n));
  const today = () => new Date().toISOString().slice(0, 10);

  let opened = $state<string | null>(null);
  let filter = $state("");
  const factions = $derived(
    filter.trim() ? campaign.value.factions.filter((f) => `${f.name} ${f.goal} ${f.notes}`.toLowerCase().includes(filter.trim().toLowerCase())) : campaign.value.factions,
  );

  interface Form {
    tier: StandingTier;
    direction: 1 | -1;
    source: string;
    date: string;
    id: string;
    note: string;
    error: string;
  }
  // One reactive form per standing, created on first use (not during rendering state writes).
  const forms = new Map<string, Form>();
  function formFor(s: Standing): Form {
    let form = forms.get(s.id);
    if (!form) {
      const created = $state<Form>({ tier: "minor", direction: 1, source: "", date: today(), id: campaign.nextEventId(), note: "", error: "" });
      forms.set(s.id, created);
      form = created;
    }
    return form;
  }

  function record(f: Faction, s: Standing) {
    const form = formFor(s);
    const err = campaign.recordStandingEvent(f.id, s.id, { id: form.id, tier: form.tier, direction: form.direction, source: form.source, date: form.date, note: form.note });
    form.error = err ?? "";
    if (!err) {
      form.source = "";
      form.note = "";
      form.id = campaign.nextEventId();
    }
  }
  const clockDone = (f: Faction) => f.clockTarget > 0 && f.clockSteps >= f.clockTarget;
  function num(f: Faction, key: "clockSteps" | "clockTarget", raw: string) {
    const n = Number(raw);
    if (raw !== "" && Number.isFinite(n)) campaign.editFaction(f.id, { [key]: Math.min(99, Math.max(0, Math.floor(n))) });
  }
</script>

<div class="fs" class:fs--compact={compact} data-testid="faction-section">
  <div class="fs__bar">
    {#if campaign.value.factions.length > 4 || filter}
      <input type="search" class="fs__filter" placeholder="Filter" aria-label="Filter factions" bind:value={filter} />
    {/if}
    <button type="button" class="fs__add" data-testid="add-faction" onclick={() => (opened = campaign.addFaction())}><Plus size={15} aria-hidden="true" /> Add faction</button>
  </div>

  {#if campaign.value.factions.length >= 2 && !filter}
    {@const all = campaign.value.factions}
    <details class="rel" data-testid="faction-relations" open={!compact}>
      <summary>Faction relations (row toward column)</summary>
      <div class="rel__scroll">
        <table>
          <thead><tr><th></th>{#each all as col (col.id)}<th>{col.name || "Unnamed"}</th>{/each}</tr></thead>
          <tbody>
            {#each all as row (row.id)}
              <tr>
                <th>{row.name || "Unnamed"}</th>
                {#each all as col (col.id)}
                  {@const st = row.standings.filter((x) => x.audienceFactionId === col.id)}
                  <td data-testid="relation-{row.id}-{col.id}">
                    {#if row.id === col.id}<span class="rel__none">·</span>
                    {:else if st.length === 0}<span class="rel__none">–</span>
                    {:else}{#each st as x (x.id)}<span class="rel__cell" data-band={standingBand(x.value).label} title="{standingBand(x.value).label}{x.visibility === 'gm' ? ', GM only' : ', public'}">{signed(x.value)}{x.visibility === "gm" ? " GM" : ""}</span>{/each}{/if}
                  </td>
                {/each}
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      <p class="note">One way: a faction's standing toward another. A dash means none recorded. GM marks standings players do not see. Scale and bands are the same as everywhere else (F16).</p>
    </details>
  {/if}

  {#each factions as f (f.id)}
    <details class="rec" id="rec-{f.id}" data-testid="faction-row" open={!compact || opened === f.id}>
      <summary>
        <span class="rec__title">{f.name || "Unnamed faction"}</span>
        {#if f.clockTarget > 0}<span class="rec__badge">Clock {f.clockSteps}/{f.clockTarget}</span>{/if}
        {#each f.standings.slice(0, 3) as s (s.id)}
          <span class="rec__badge rec__badge--meter">{campaign.audienceName(s) || "?"}: {standingBand(s.value).label} {signed(s.value)} <StandingMeter value={s.value} small /></span>
        {/each}
        <span class="rec__badge">{f.visibility === "players" ? "Players know" : "GM only"}</span>
      </summary>

      <div class="rec__fields">
        <label>Name<input data-testid="faction-name" value={f.name} oninput={(e) => campaign.editFaction(f.id, { name: e.currentTarget.value })} /></label>
        <label>Who knows
          <select value={f.visibility} onchange={(e) => campaign.editFaction(f.id, { visibility: e.currentTarget.value === "players" ? "players" : "gm" })}>
            <option value="gm">GM only</option><option value="players">Players know</option>
          </select>
        </label>
        <label class="wide">Goal<input value={f.goal} oninput={(e) => campaign.editFaction(f.id, { goal: e.currentTarget.value })} /></label>
        <label>Progress clock (optional)<input placeholder="What the clock tracks" value={f.clock} oninput={(e) => campaign.editFaction(f.id, { clock: e.currentTarget.value })} /></label>
        <label>Steps done<input type="number" min="0" max="99" value={f.clockSteps} oninput={(e) => num(f, "clockSteps", e.currentTarget.value)} /></label>
        <label>Target steps<input type="number" min="0" max="99" value={f.clockTarget} oninput={(e) => num(f, "clockTarget", e.currentTarget.value)} /></label>
        <label class="wide">Leadership, assets, relationships, hidden objectives<textarea rows="3" value={f.notes} oninput={(e) => campaign.editFaction(f.id, { notes: e.currentTarget.value })}></textarea></label>
      </div>
      {#if clockDone(f)}
        <p class="note" data-testid="clock-note">
          {#if clockTier(f.clockTarget)}
            Clock complete. If it visibly helps or harms an audience, that is a <strong>{clockTier(f.clockTarget)}</strong> event for that audience's standing (F23). Standing never advances a clock.
          {:else}
            Clock complete. Its target of {f.clockTarget} is not one of the defined clock sizes, so the GM picks the tier for any standing event (F23).
          {/if}
        </p>
      {/if}

      <h4>Standing (<span>{STANDING_MIN} to +{STANDING_MAX}</span>, one audience each)</h4>
      {#each f.standings as s (s.id)}
        {@const form = formFor(s)}
        <div class="st" data-testid="standing-row">
          <div class="st__head">
            {#if s.audienceFactionId}
              <span class="st__audience st__audience--faction" data-testid="standing-audience-faction">Toward faction: <strong>{campaign.audienceName(s)}</strong></span>
            {:else}
              <input class="st__audience" data-testid="standing-audience" aria-label="Audience" placeholder="Audience (required): the party, a character, a settlement…" value={s.audience} oninput={(e) => campaign.editStanding(f.id, s.id, { audience: e.currentTarget.value })} />
            {/if}
            <strong class="st__value" data-testid="standing-value">{signed(s.value)} {standingBand(s.value).label}</strong>
            <StandingMeter value={s.value} />
            <button type="button" class="icon" aria-label="Remove standing: {campaign.audienceName(s) || 'Unnamed audience'}" onclick={() => { if (confirm("Remove this standing?")) campaign.removeStanding(f.id, s.id); }}><Trash2 size={14} aria-hidden="true" /></button>
          </div>
          {#if !isValidStanding(campaign.audienceName(s))}<p class="note" role="status">A standing with no audience is invalid (F16). Name one before recording events.</p>{/if}
          <label class="st__kind">Audience is
            <select data-testid="standing-audience-kind" aria-label="Audience is a faction" value={s.audienceFactionId} onchange={(e) => { const err = campaign.setAudienceFaction(f.id, s.id, e.currentTarget.value); form.error = err ?? ""; }}>
              <option value="">A named audience (the party, a character, a settlement…)</option>
              {#each campaign.value.factions.filter((o) => o.id !== f.id) as o (o.id)}<option value={o.id}>Faction: {o.name || "Unnamed faction"}</option>{/each}
            </select>
          </label>
          {#if s.audienceFactionId}<p class="note" data-testid="faction-pair-note">Faction-to-faction standing is GM-only unless the effects are observable (F23). It points one way: {f.name || "this faction"} toward {campaign.audienceName(s)}.</p>{/if}
          <div class="st__meta">
            <input aria-label="Place or topic" placeholder="Place or topic (scope)" value={s.scope} oninput={(e) => campaign.editStanding(f.id, s.id, { scope: e.currentTarget.value })} />
            <select aria-label="Verified or rumor" value={s.verified} onchange={(e) => campaign.editStanding(f.id, s.id, { verified: e.currentTarget.value === "Rumor" ? "Rumor" : "Verified" })}>
              <option>Verified</option><option>Rumor</option>
            </select>
            <select aria-label="Public or GM only" value={s.visibility} onchange={(e) => campaign.editStanding(f.id, s.id, { visibility: e.currentTarget.value === "players" ? "players" : "gm" })}>
              <option value="gm">GM only</option><option value="players">Public (players know)</option>
            </select>
          </div>
          <details class="ev">
            <summary>Record an evidenced event ({s.events.length} so far)</summary>
            <div class="ev__grid">
              <label>Size
                <select data-testid="event-tier" value={form.tier} onchange={(e) => (form.tier = e.currentTarget.value as StandingTier)}>
                  {#each TIERS as t (t)}<option value={t}>{cap(t)} (±{STANDING_STEPS[t]})</option>{/each}
                </select>
              </label>
              <label>Direction
                <select data-testid="event-direction" value={form.direction} onchange={(e) => (form.direction = Number(e.currentTarget.value) === -1 ? -1 : 1)}>
                  <option value={1}>Improves (+)</option><option value={-1}>Worsens (−)</option>
                </select>
              </label>
              <label>Event ID<input data-testid="event-id" bind:value={form.id} /></label>
              <label>Date<input data-testid="event-date" bind:value={form.date} /></label>
              <label class="wide">Evidence / source (required)<input data-testid="event-source" placeholder="What happened, and how the party or audience saw it" bind:value={form.source} /></label>
              <label class="wide">Note<input bind:value={form.note} /></label>
            </div>
            {#if form.error}<p class="note note--error" role="alert" data-testid="event-error">{form.error}</p>{/if}
            <button type="button" data-testid="record-event" onclick={() => record(f, s)}>Record event</button>
            <p class="note">GM-adjudicated only. Never automatic per roll. Clamped to {STANDING_MIN}/+{STANDING_MAX}. A band is a cue, not a modifier. Optional: Supportive or Hostile may justify one R03 step (GM-07).</p>
          </details>
          {#if s.events.length}
            <ul class="log" data-testid="event-log">
              {#each [...s.events].reverse() as e (e.id)}
                <li><strong>{e.id}</strong> {e.date}: {cap(e.tier)} {e.direction > 0 ? "+" : "−"}{STANDING_STEPS[e.tier]}, {signed(e.from)} → {signed(e.to)}. {e.source}{e.note ? ` (${e.note})` : ""}</li>
              {/each}
            </ul>
            <button type="button" class="muted" data-testid="undo-event" onclick={() => campaign.undoStandingEvent(f.id, s.id)}>Undo last event</button>
          {/if}
        </div>
      {:else}
        <p class="note">No standing recorded. Each one starts at 0 toward a named audience.</p>
      {/each}
      <button type="button" data-testid="add-standing" onclick={() => campaign.addStanding(f.id)}><Plus size={14} aria-hidden="true" /> Add audience</button>
      <button type="button" class="muted" aria-label="Remove faction: {f.name || 'Unnamed faction'}" onclick={() => { if (confirm(`Remove ${f.name || "this faction"}?`)) campaign.removeFaction(f.id); }}><Trash2 size={14} aria-hidden="true" /> Remove faction</button>
      <p class="note">F23: no universal influence score; faction strength is read from members, labour, stock and facilities. A service deficit never turns into automatic hostility.</p>
    </details>
  {:else}
    <p class="note">{filter ? "Nothing matches." : "No factions yet."}</p>
  {/each}
</div>

<style>
  .fs {
    display: grid;
    gap: var(--space-2);
  }
  .fs__bar {
    display: flex;
    gap: var(--space-2);
  }
  .fs__filter {
    flex: 1;
    min-width: 0;
  }
  .fs__add {
    margin-left: auto;
  }
  .rec {
    padding: 8px 10px;
    border: 1px solid var(--color-line);
    border-radius: var(--radius-s);
    background: var(--color-bg);
    scroll-margin-top: var(--space-2);
  }
  .rec:global(.rec--landed) {
    background: color-mix(in srgb, var(--accent) 28%, var(--color-bg));
    outline: 1px solid var(--accent);
  }
  summary {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    cursor: pointer;
    font-size: var(--text-sm);
  }
  .rec__title {
    margin-right: auto;
    font-weight: 700;
  }
  .rel { padding: 8px 10px; border: 1px solid var(--color-line); border-radius: var(--radius-s); }
  .rel__scroll { overflow-x: auto; }
  .rel table { border-collapse: collapse; font-size: var(--text-xs); }
  .rel th, .rel td { padding: 3px 8px; border: 1px solid var(--color-line); text-align: center; white-space: nowrap; }
  .rel tbody th { text-align: left; }
  .rel__none { color: var(--color-text-muted); }
  .rel__cell { font-weight: 700; }
  .st__kind { grid-column: 1 / -1; }
  .st__audience--faction { flex: 1; font-size: var(--text-sm); }
  .rec__badge--meter { display: inline-flex; align-items: center; gap: 6px; }
  .rec__badge {
    padding: 0 6px;
    border: 1px solid var(--color-line);
    border-radius: 999px;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    white-space: nowrap;
  }
  .rec__fields,
  .ev__grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
    gap: var(--space-2);
    margin: var(--space-2) 0;
  }
  .fs--compact .rec__fields {
    grid-template-columns: 1fr;
  }
  h4 {
    margin: var(--space-3) 0 var(--space-1);
    font-size: var(--text-sm);
  }
  .st {
    display: grid;
    gap: 6px;
    margin-bottom: var(--space-2);
    padding: 8px;
    border: 1px solid var(--color-line);
    border-radius: var(--radius-s);
    background: var(--color-panel);
  }
  .st > button {
    justify-self: start;
  }
  .st__head {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .st__audience {
    flex: 1;
    min-width: 0;
  }
  .st__value {
    white-space: nowrap;
  }
  .st__meta {
    display: grid;
    grid-template-columns: 2fr 1fr 1fr;
    gap: 6px;
  }
  .fs--compact .st__meta {
    grid-template-columns: 1fr;
  }
  .ev summary {
    font-weight: 600;
  }
  .log {
    margin: 0;
    padding-left: 1.2em;
    font-size: var(--text-xs);
  }
  label {
    display: grid;
    gap: 3px;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 600;
  }
  label.wide {
    grid-column: 1 / -1;
  }
  input,
  select,
  textarea {
    min-width: 0;
    padding: 5px 8px;
    border: 1px solid var(--color-line);
    border-radius: var(--radius-s);
    background: var(--color-bg);
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-sm);
  }
  button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 10px;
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
  button.muted,
  button.icon {
    color: var(--color-text-muted);
    font-weight: 500;
  }
  .note {
    margin: var(--space-1) 0;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }
  .note--error {
    color: var(--color-text);
    border-left: 3px solid var(--accent);
    padding-left: 8px;
  }
</style>
