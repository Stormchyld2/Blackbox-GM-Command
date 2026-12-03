<script lang="ts">
  import { nav } from "../lib/nav.svelte";
  import { useOs } from "../lib/context";
  import type { Section } from "../lib/sections";

  let { section }: { section: Section } = $props();
  const os = useOs();
</script>

<section class="empty" data-testid={`empty-${section.id}`}>
  <h2>{section.label}</h2>
  {#if !section.built}
    <p>This part of Blackbox OS is not built yet. It will arrive in a later update.</p>
    {#if !section.standalone && !os.profile}<p class="muted">When it does, it will show what your GM shares once you add a profile.</p>{/if}
  {:else if !section.standalone && !os.profile}
    <p>Not connected yet. This section shows what your GM Command shares with your character.</p>
    <button class="primary" data-testid="empty-add-profile" onclick={() => nav.open("settings", "add-profile")}>Add profile</button>
  {/if}
</section>

<style>
  .empty { background: var(--color-panel); border: 1px solid var(--color-line); border-radius: 8px; padding: 16px; display: grid; gap: 10px; }
  h2 { margin: 0; font-size: var(--text-lg); }
  p { margin: 0; }
  .muted { color: var(--color-text-muted); font-size: var(--text-sm); }
  .primary { justify-self: start; background: var(--accent); border: 1px solid var(--accent); color: var(--on-accent); border-radius: 6px; padding: 10px 16px; cursor: pointer; }
</style>
