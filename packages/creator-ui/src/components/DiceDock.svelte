<script lang="ts">
  /**
   * The dice tray as a floating window beside the wizard (no scrim, nothing dims).
   * The tray remembers where it was left; Ctrl+D toggles it. When the active step
   * lets a roll fill a field, a bar offers "Use for <field>" for a single D100.
   */
  import { Dices } from "lucide-svelte";
  import { diceTray } from "@blackbox/dice-tray";
  import DiceTray from "@blackbox/dice-tray/DiceTray.svelte";
  import logo from "../assets/blackbox-protocol-logo-muted.png";
  import RollOffer from "./RollOffer.svelte";

</script>

<svelte:window onkeydown={(e) => {
  if (e.ctrlKey && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "d") { e.preventDefault(); diceTray.toggle(); }
  else if (e.key === "Escape" && diceTray.isOpen) diceTray.close();
}} />

<button type="button" class="plain dock-btn no-print" data-testid="open-dice" aria-pressed={diceTray.isOpen} onclick={() => diceTray.toggle()}><Dices size={16} aria-hidden="true" /> Dice <kbd>Ctrl+D</kbd></button>

{#if diceTray.isOpen}
  <div class="dock no-print" data-testid="dice-dock" role="dialog" aria-label="Dice tray" aria-modal="false">
    <DiceTray matLogo={logo} />
  </div>
{/if}

<RollOffer />

<style>
  .dock-btn kbd { font-size: 10px; margin-left: 4px; color: var(--ink-muted); }
  .dock { --z-overlay: 60; }
  /* On a phone the tray is a fixed bottom sheet instead of a free-floating window. */
  @media (max-width: 700px) {
    .dock :global(.dice-tray.dice-tray--expanded) {
      left: 0 !important; right: 0 !important; top: auto !important; bottom: 0 !important;
      width: 100% !important; height: min(68dvh, 560px) !important; transform: none !important;
      border-radius: 14px 14px 0 0 !important;
    }
    .dock :global(.dice-tray__resize), .dock :global([data-testid="dice-compact"]) { display: none; }
    .dock :global(.dice-tray__grip) { cursor: default; }
  }
</style>
