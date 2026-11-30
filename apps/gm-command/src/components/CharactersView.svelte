<script lang="ts">
  import { CharacterSheet, ImportCharacter, type PartyLink } from "@blackbox/sheet-ui";
  import { campaign } from "../lib/campaign.svelte";
  import { characters } from "../lib/characters.svelte";

  /** The party link is GM Command's campaign: a sheet can push its state to a player character. */
  const party: PartyLink = {
    has: (id) => campaign.value.pcs.some((p) => p.id === id),
    edit: (id, patch) => campaign.edit("pcs", id, patch),
    add: (patch) => campaign.add("pcs", patch),
  };
</script>

<div class="import-bar no-print"><ImportCharacter store={characters} /> <small>Characters exported from the Blackbox Character Creator.</small></div>
<CharacterSheet store={characters} {party} />

<style>
  .import-bar { padding: var(--space-3) var(--space-4) 0; display: flex; gap: var(--space-2); align-items: center; color: var(--color-text-muted); }
</style>
