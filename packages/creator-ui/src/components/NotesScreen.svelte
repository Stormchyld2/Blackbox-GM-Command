<script lang="ts">
  /** Free notes for the selected character (printed in the Notes box on page 1). */
  import { characters } from "../lib/creator.svelte";
  const c = $derived(characters.selected);
</script>

<main class="notes" data-testid="notes-screen">
  <h2>Notes</h2>
  {#if c}
    <label>
      <span>Notes for <strong>{c.name.trim() || "this character"}</strong>. They print in the Notes box on page 1 and save as you type.</span>
      <textarea rows="16" data-testid="notes-text" value={c.notes} oninput={(e) => characters.edit(c.id, { notes: e.currentTarget.value })}></textarea>
    </label>
  {:else}
    <p class="hint">Select a character on the dashboard to write notes for it.</p>
  {/if}
</main>

<style>
  .notes { display: grid; gap: var(--space-3); padding: var(--space-4); max-width: 900px; }
  h2 { margin: 0; }
  label { display: grid; gap: 6px; font-size: var(--text-sm); color: var(--ink-muted); }
  textarea { padding: 10px; font: inherit; color: var(--ink); background: var(--paper); border: 1px solid var(--rule); border-radius: var(--radius-m, 8px); resize: vertical; }
  .hint { color: var(--ink-muted); }
</style>
