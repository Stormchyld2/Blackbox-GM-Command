<script lang="ts">
  /**
   * What the TV shows: one image on black, nothing else. No chrome and no GM
   * information. Opened as a second window (`?cast=1`) by lib/cast.svelte.ts.
   */
  import { onMount } from "svelte";
  import { CAST_CHANNEL, type CastMessage } from "../lib/cast.svelte";

  let url = $state<string | null>(null);
  let name = $state("");

  function set(blob: Blob | null, label = "") {
    if (url) URL.revokeObjectURL(url);
    url = blob ? URL.createObjectURL(blob) : null;
    name = label;
  }

  onMount(() => {
    document.title = "Blackbox cast display";
    const channel = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(CAST_CHANNEL);
    if (!channel) return;
    channel.onmessage = (e: MessageEvent<CastMessage>) => {
      if (e.data.type === "show") set(e.data.blob, e.data.name);
      else if (e.data.type === "blank") set(null);
      else if (e.data.type === "closed") window.close();
    };
    channel.postMessage({ type: "hello" } satisfies CastMessage);
    const bye = () => channel.postMessage({ type: "closed" } satisfies CastMessage);
    window.addEventListener("beforeunload", bye);
    return () => {
      window.removeEventListener("beforeunload", bye);
      channel.close();
    };
  });
</script>

<main class="cast" data-testid="cast-view">
  {#if url}<img src={url} alt={name} data-testid="cast-image" />{/if}
</main>

<style>
  .cast { position: fixed; inset: 0; display: grid; place-items: center; background: #000; cursor: none; }
  img { max-width: 100vw; max-height: 100vh; object-fit: contain; }
</style>
