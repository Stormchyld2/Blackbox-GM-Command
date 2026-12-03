<script lang="ts">
  /**
   * Cindrix Financial and Shop Online: the existing player page (apps/blackbox-os-web/player.html), unchanged in behaviour.
   * It runs in its own frame so its styles and storage contract stay exactly as they were; it shares this origin's storage,
   * so it sees the same profiles, queue and cached views as the shell. Later blocks restyle it in place.
   */
  import page from "../../../blackbox-os-web/player.html?raw";
  import { useOs } from "../lib/context";
  import { onMount } from "svelte";

  let { focus = "" }: { focus?: "" | "shop" } = $props();
  const os = useOs();
  let frame: HTMLIFrameElement | undefined = $state();
  // A new active profile reloads the page so it starts from that profile's own queue and view.
  const key = $derived(os.active);

  function jump() {
    if (focus !== "shop") return;
    try {
      frame?.contentDocument?.querySelector('[data-testid="shop"]')?.scrollIntoView();
    } catch { /* cross-document access can fail; the page still works */ }
  }
  onMount(() => () => os.refresh());
</script>

{#key key}
  <iframe bind:this={frame} title={focus === "shop" ? "Shop Online" : "Cindrix Financial"} srcdoc={page} onload={jump} data-testid="finance-frame"></iframe>
{/key}

<style>
  iframe { width: 100%; height: calc(100dvh - 64px); border: 0; background: var(--color-bg); display: block; }
</style>
