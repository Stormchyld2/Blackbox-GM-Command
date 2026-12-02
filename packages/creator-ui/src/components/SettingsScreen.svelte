<script lang="ts">
  import { campaignContext, session } from "../lib/creator.svelte";
</script>

<main class="settings" data-testid="settings-screen">
  <h2>Settings</h2>
  <label class="check">
    <input type="checkbox" data-testid="settings-gm" checked={session.gm} onchange={(e) => session.setGm(e.currentTarget.checked)} />
    <span><strong>GM mode</strong><br /><small>Lets the GM override funds, approve gear and fix creation choices after play starts.</small></span>
  </label>
  <section>
    <h3>Campaign</h3>
    {#if campaignContext.file}
      <p>Campaign file loaded: <strong>{campaignContext.file.name || "Unnamed campaign"}</strong>. Remove it from the bar above the sheet.</p>
    {:else}
      <p class="hint">No campaign file loaded. Use "Campaign file" in the top bar to load one.</p>
    {/if}
  </section>
  <section>
    <h3>Your data</h3>
    <p class="hint">Characters save on this device as you work, and the Save step at the end writes a file you can keep or send to your GM.</p>
  </section>
</main>

<style>
  .settings { display: grid; gap: var(--space-3); padding: var(--space-4); max-width: 720px; }
  h2, h3 { margin: 0; }
  .check { display: flex; gap: 10px; align-items: flex-start; }
  .hint, small { color: var(--ink-muted); }
  section { display: grid; gap: 4px; padding: 12px; border: 1px solid var(--rule); border-radius: var(--radius-l, 12px); background: var(--paper-raised); }
  p { margin: 0; }
</style>
