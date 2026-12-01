<script lang="ts">
  /**
   * The header strip of every sheet page: Jason's banner image, the Blackbox Protocol logo over its left
   * side and the page title as live white text on the black title plate at the right.
   */
  import banner from "../assets/sheet-banner.png";
  import logo from "../assets/sheet-logo.png";
  let { title }: { title: string } = $props();
</script>

<div class="sb" data-testid="sheet-banner">
  <img class="sb__bg" src={banner} alt="" aria-hidden="true" />
  <img class="sb__logo" src={logo} alt="Blackbox Protocol" />
  <h2 class="sb__title" data-testid="sheet-title" style:--len={title.length}>{title}</h2>
</div>

<style>
  .sb { position: relative; width: 100%; aspect-ratio: 2172 / 292; container-type: inline-size; -webkit-print-color-adjust: exact; print-color-adjust: exact; background: #000; }
  .sb__bg { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
  .sb__logo { position: absolute; left: 3%; top: 4%; height: 92%; width: auto; }
  /* The black plate in the banner: 65% to 97% across, 45% to 78% down. */
  .sb__title { position: absolute; left: 66%; width: 30%; top: 45%; height: 33%; margin: 0; display: flex; align-items: center; justify-content: center; text-align: center; color: #fff; font-style: italic; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em; line-height: 1; font-size: min(3.4cqw, calc(40cqw / var(--len, 15))); white-space: nowrap; }
</style>
