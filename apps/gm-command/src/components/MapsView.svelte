<script lang="ts">
  /** The Maps section of the main program. */
  import MapsPanel from "./MapsPanel.svelte";
</script>

<div class="mv" data-testid="maps-view">
  <section class="card">
    <MapsPanel />
  </section>
  <p class="mv__hint">Maps are kept on this device and included in a campaign export. Pins and notes are for you only: casting shows just the map image, and only once the map is revealed.</p>
</div>

<style>
  .mv { display: grid; gap: var(--space-3); max-width: 1200px; margin: 0 auto; padding: var(--space-4); }
  .card { padding: var(--space-3); border: 1px solid var(--color-line); border-radius: var(--radius-m, var(--radius-s)); background: color-mix(in srgb, var(--color-panel) 94%, transparent); }
  .mv__hint { margin: 0; color: var(--color-text-muted); font-size: var(--text-sm); }
</style>
