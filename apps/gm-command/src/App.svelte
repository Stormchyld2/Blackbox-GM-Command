<script lang="ts">
  /**
   * Blackbox GM Command shell. The main program (left nav, campaign) and the
   * GM Screen (full-window, no nav) share one set of modals, shortcuts and
   * settings.
   */
  import { onMount } from "svelte";
  import { diceTray } from "@blackbox/dice-tray";
  import CastView from "./components/CastView.svelte";
  import GmScreen from "./components/GmScreen.svelte";
  import MainApp from "./components/MainApp.svelte";
  import Modals from "./components/Modals.svelte";
  import Notifier from "./components/Notifier.svelte";
  import Toasts from "./components/Toasts.svelte";
  import { isCastWindow } from "./lib/cast.svelte";
  import { fullscreen } from "./lib/fullscreen.svelte";
  import { nav } from "./lib/nav.svelte";
  import { settings } from "./lib/settings.svelte";
  import { shortcutFor } from "./lib/shortcuts";
  import { ui } from "./lib/ui.svelte";

  const s = $derived(settings.value);

  $effect(() => {
    void s.accent;
    void s.textSize;
    settings.apply();
  });

  function onKeydown(event: KeyboardEvent) {
    if (event.key === "Escape") {
      // Dialogs and the tray handle Escape from inside first; this catches
      // the rest (focus on the page behind the tray, or the fallback fullscreen).
      if (diceTray.isOpen) diceTray.close();
      else if (!ui.anyOpen && fullscreen.active && fullscreen.fallback) fullscreen.exit();
      return;
    }
    if (!s.shortcuts || event.repeat) return;
    const action = shortcutFor(event);
    if (!action) return;
    const onScreen = nav.view === "gm-screen";
    if ((action === "fullscreen" || action === "index" || action === "side") && !onScreen) return;
    event.preventDefault();
    if (action.startsWith("modal:")) ui.openReference(action.slice(6));
    else if (action.startsWith("campaign:")) ui.openCampaign(action.slice(9));
    else if (action === "search") ui.openSearch();
    else if (action === "notes") ui.openNotes();
    else if (action === "cast") ui.openCast();
    else if (action === "maps") ui.openMaps();
    else if (action === "dice") ui.toggleDice();
    else if (action === "fullscreen") fullscreen.toggle();
    else if (action === "index") settings.update({ showIndex: !s.showIndex });
    else if (action === "side") settings.update({ showSide: !s.showSide });
  }

  onMount(() => fullscreen.listen());
</script>

<svelte:window onkeydown={onKeydown} />

{#if isCastWindow()}
  <CastView />
{:else}
{#if nav.view === "gm-screen"}
  <GmScreen />
{:else}
  <MainApp />
{/if}

<Modals />
<Toasts />
<Notifier />
{/if}
