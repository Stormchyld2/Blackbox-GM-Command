<script lang="ts">
  /**
   * The existing dice tray, unchanged (packages/dice-tray, from dice-tray-standalone). This wrapper only opens it expanded
   * over the whole screen and returns to the home screen when the tray's own close button is used. No roll modes added.
   */
  import { diceTray } from "@blackbox/dice-tray";
  import DiceTray from "@blackbox/dice-tray/DiceTray.svelte";
  import mutedLogo from "../assets/blackbox-protocol-logo-muted.png";
  import { nav } from "../lib/nav.svelte";
  import { onMount } from "svelte";

  onMount(() => {
    diceTray.open();
    return () => diceTray.close();
  });
  let seenOpen = false;
  $effect(() => {
    if (diceTray.isOpen) seenOpen = true;
    else if (seenOpen) nav.home();
  });
</script>

<div class="dice" data-testid="dice-section" role="dialog" aria-label="Dice tray">
  {#if diceTray.isOpen}<DiceTray matLogo={mutedLogo} />{/if}
</div>

<style>
  .dice { position: fixed; inset: 0; z-index: var(--z-modal, 50); background: var(--color-bg); }
  .dice :global(.dice-tray.dice-tray--expanded) {
    left: 0 !important; top: 0 !important; width: 100vw !important; height: 100dvh !important;
    transform: none; border-radius: 0 !important;
  }
  .dice :global(.dice-tray__mat-logo) { width: min(64%, 520px); filter: none; opacity: 0.22; mix-blend-mode: normal; }
  .dice :global(.dice-tray__grip) { cursor: default; }
  .dice :global(.dice-tray__resize), .dice :global([data-testid="dice-compact"]) { display: none; }
</style>
