<script lang="ts">
  /**
   * The Character Creator as a tab: the same wizard, training ledger and GM
   * fixes as the standalone apps, saving into GM Command's own characters so
   * a finished character shows in the Characters tab. GM Command already
   * provides the dice tray and Ctrl+D, so the creator only adds its roll offer.
   */
  import { Creator, campaignContext, session, useCharacterStore } from "@blackbox/creator-ui";
  import { readJson } from "../lib/storage";
  import { characters } from "../lib/characters.svelte";
  import { campaign } from "../lib/campaign.svelte";

  useCharacterStore(characters);
  // This is the GM's program, so GM mode starts on; the person can still turn it off.
  if (readJson<boolean>("blackbox-character-creator:gm") === null) session.setGm(true);
  // The GM's own campaign is the campaign file here: no import, and it follows edits as they are made.
  $effect(() => {
    const v = campaign.value;
    campaignContext.host({ id: v.id, name: v.name, era: v.era, tier: v.resourceTier, optionalRules: v.optionalRules, issuedAt: "" });
  });
</script>

<div class="creator-tab" data-testid="creator-tab">
  <Creator embedded onAddToCampaign={(npc) => campaign.add("npcs", { name: npc.name, notes: npc.notes, archetype: npc.archetype, tier: npc.tier, location: npc.location })} />
</div>

<style>
  .creator-tab { min-height: 100%; }
</style>
