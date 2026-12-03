<script lang="ts">
  /**
   * Characters: the existing Character Creator and sheet viewer (packages/creator-ui, packages/sheet-ui), embedded as they are.
   * It works with no GM Command: characters are saved on this device. The creator's own screens are laid out for a wide
   * window, so a phone layout pass is a separate, device-tested step.
   */
  import { Creator } from "@blackbox/creator-ui";
</script>

<div class="characters" data-testid="characters-section"><Creator embedded /></div>

<style>
  .characters { min-height: calc(100dvh - 64px); }
</style>
