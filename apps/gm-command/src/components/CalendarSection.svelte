<script lang="ts">
  /** In-world date and day count (as the GM records them) plus timeline events. */
  import { campaign } from "../lib/campaign.svelte";
  import { weeklyJobs } from "../lib/missions.svelte";
  import CollectionEditor from "./CollectionEditor.svelte";

  let { compact = false }: { compact?: boolean } = $props();
  const cal = $derived(campaign.value.calendar);
</script>

<div class="cal" data-testid="calendar-section">
  <div class="cal__now">
    <label>In-world date
      <input data-testid="calendar-date" value={cal.date} placeholder="e.g. 14 March 2026, 09:00" oninput={(e) => campaign.update({ calendar: { ...cal, date: e.currentTarget.value } })} />
    </label>
    <label>Day
      <input data-testid="calendar-day" type="number" min="1" value={cal.day} oninput={(e) => { campaign.update({ calendar: { ...cal, day: Math.max(1, Math.floor(Number(e.currentTarget.value)) || 1) } }); weeklyJobs(); }} />
    </label>
    <button type="button" data-testid="calendar-next-day" onclick={() => { campaign.update({ calendar: { ...cal, day: cal.day + 1 } }); weeklyJobs(); }}>Next day</button>
  </div>
  <p class="cal__note">The calendar records the GM's date. It applies no era change or clock rules (F11 owns elapsed time).</p>
  <CollectionEditor collection="events" {compact} />
</div>

<style>
  .cal {
    display: grid;
    gap: var(--space-2);
  }
  .cal__now {
    display: flex;
    align-items: end;
    gap: var(--space-2);
  }
  label {
    display: grid;
    flex: 1;
    gap: 3px;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 600;
  }
  label:nth-child(2) {
    flex: 0 0 80px;
  }
  input {
    min-width: 0;
    padding: 6px 8px;
    border: 1px solid var(--color-line);
    border-radius: var(--radius-s);
    background: var(--color-bg);
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-sm);
  }
  button {
    padding: 6px 10px;
    border: 1px solid var(--color-line);
    border-radius: var(--radius-s);
    background: transparent;
    color: var(--color-text);
    font-size: var(--text-sm);
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
  }
  button:hover {
    background: var(--color-panel-raised);
  }
  .cal__note {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }
</style>
