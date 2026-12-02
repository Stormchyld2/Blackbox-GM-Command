<script lang="ts">
  /** Fills the blank descriptive fields at random; pressing it again re-rolls only what it filled before. */
  import { Dices } from "lucide-svelte";
  import type { Character } from "@blackbox/sheet-ui";
  import { characters } from "../lib/creator.svelte";
  import { randomFill } from "../lib/randomInfo";

  let { c }: { c: Character } = $props();
  let used = $state<string>("");
  let note = $state("");

  function fill() {
    const { patch, filled } = randomFill(c);
    if (filled.length) characters.edit(c.id, patch);
    used = c.id;
    note = filled.length ? `Filled ${filled.length} field${filled.length === 1 ? "" : "s"}. Press again to re-roll them; anything you typed stays.` : "Everything is already filled in. Clear a field to have it filled.";
  }
</script>

<span class="rf">
  <button type="button" class="plain" data-testid="random-fill" title="Fills blank names, birth, appearance and identity prompts. Never changes points, skills, gear or money." onclick={fill}><Dices size={16} aria-hidden="true" /> {used === c.id ? "Re-roll random info" : "Random info fill-in"}</button>
  {#if note}<small role="status" data-testid="random-fill-note">{note}</small>{/if}
</span>

<style>
  .rf { display: inline-flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  small { color: var(--ink-muted); }
</style>
