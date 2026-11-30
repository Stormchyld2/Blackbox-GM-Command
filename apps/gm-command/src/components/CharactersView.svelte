<script lang="ts">
  import { CharacterSheet, type PartyLink } from "@blackbox/sheet-ui";
  import { campaign } from "../lib/campaign.svelte";
  import { characters } from "../lib/characters.svelte";

  /** The party link is GM Command's campaign: a sheet can push its state to a player character. */
  const party: PartyLink = {
    has: (id) => campaign.value.pcs.some((p) => p.id === id),
    edit: (id, patch) => campaign.edit("pcs", id, patch),
    add: (patch) => campaign.add("pcs", patch),
  };
</script>

<CharacterSheet store={characters} {party} />
