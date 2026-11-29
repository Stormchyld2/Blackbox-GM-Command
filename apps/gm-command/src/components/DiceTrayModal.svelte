<script lang="ts">
  /**
   * The shared dice tray, shown as a modal over the GM Screen.
   *
   * The tray component and its engine are unchanged from dice-tray-standalone;
   * this wrapper adds a scrim, always opens it expanded, and pins it to the
   * centre of the window (no dragging or compact mode). The tray's own close
   * button, Escape, or a click on the scrim closes it.
   */
  import { diceTray } from "@blackbox/dice-tray";
  import DiceTray from "@blackbox/dice-tray/DiceTray.svelte";
  import mutedLogo from "../assets/blackbox-protocol-logo-muted.png";
</script>

{#if diceTray.isOpen}
  <div class="dice-modal" data-testid="dice-modal">
    <div class="dice-modal__scrim" role="presentation" onclick={() => diceTray.close()}></div>
    <div class="dice-modal__frame" role="dialog" aria-modal="true" aria-label="Dice tray">
      <DiceTray matLogo={mutedLogo} />
    </div>
  </div>
{/if}

<style>
  .dice-modal {
    position: fixed;
    inset: 0;
    z-index: var(--z-modal);
  }
  .dice-modal__scrim {
    position: absolute;
    inset: 0;
    background: var(--color-scrim);
  }
  .dice-modal__frame {
    --z-overlay: calc(var(--z-modal) + 1);
  }
  /* Pin the tray to a centred modal box instead of its floating geometry. */
  .dice-modal__frame :global(.dice-tray.dice-tray--expanded) {
    left: 50% !important;
    top: 50% !important;
    width: min(1120px, calc(100vw - 48px)) !important;
    height: min(760px, calc(100dvh - 48px)) !important;
    transform: translate(-50%, -50%);
    border-radius: var(--radius-m) !important;
  }
  /* The muted main logo is already toned down, so show it as it is, faintly. */
  .dice-modal__frame :global(.dice-tray__mat-logo) {
    width: min(64%, 520px);
    filter: none;
    opacity: 0.22;
    mix-blend-mode: normal;
  }
  .dice-modal__frame :global(.dice-tray__grip) {
    cursor: default;
  }
  .dice-modal__frame :global(.dice-tray__resize),
  .dice-modal__frame :global([data-testid="dice-compact"]) {
    display: none;
  }
</style>
