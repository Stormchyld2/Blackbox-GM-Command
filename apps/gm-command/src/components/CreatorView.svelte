<script lang="ts">
  /**
   * The Character Creator as a tab: the same wizard, training ledger and GM
   * fixes as the standalone apps, saving into GM Command's own characters so
   * a finished character shows in the Characters tab. GM Command already
   * provides the dice tray and Ctrl+D, so the creator only adds its roll offer.
   */
  import { Creator, session, useCharacterStore } from "@blackbox/creator-ui";
  import { readJson } from "../lib/storage";
  import { characters } from "../lib/characters.svelte";

  useCharacterStore(characters);
  // This is the GM's program, so GM mode starts on; the person can still turn it off.
  if (readJson<boolean>("blackbox-character-creator:gm") === null) session.setGm(true);
</script>

<div class="creator-tab" data-testid="creator-tab">
  <Creator embedded />
</div>

<style>
  .creator-tab { min-height: 100%; }
</style>
