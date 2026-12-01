<script lang="ts">
  /**
   * The portrait box: Jason's metal frame as the border (an image, so it prints), and the character's
   * picture in the inner panel. With no picture the panel is left plain to draw or paste into.
   */
  import frame from "../assets/portrait-frame.png";
  let { src = "", width = "120px" }: { src?: string; width?: string } = $props();
</script>

<div class="pf" style:width data-testid="portrait">
  <img class="pf__frame" src={frame} alt="" aria-hidden="true" />
  <div class="pf__pic">
    {#if src}<img src={src} alt="Portrait" data-testid="portrait-img" />{:else}<span class="pf__empty" data-testid="portrait-empty">Portrait</span>{/if}
  </div>
</div>

<style>
  .pf { position: relative; aspect-ratio: 1122 / 1402; flex: none; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .pf__frame { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
  /* The frame's inner panel, with the photo tucked just under the bezel. */
  .pf__pic { position: absolute; inset: 5.6% 6.8% 6.6% 6.8%; overflow: hidden; background: #8d949b; display: grid; place-items: center; }
  .pf__pic img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .pf__empty { color: #2a2e33; font-size: 0.7rem; letter-spacing: 0.15em; text-transform: uppercase; opacity: 0.55; }
</style>
