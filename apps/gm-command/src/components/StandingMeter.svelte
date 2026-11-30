<script lang="ts">
  /**
   * A meter for one standing: the whole scale (−10 to +10) as segments grouped
   * into the five bands, with a marker at the current value. The scale and band
   * edges come from the verified rules (F16 Standing) through the engines, so
   * the meter cannot drift from them. A band is a cue, never a modifier.
   */
  import { STANDING_BANDS, STANDING_MAX, STANDING_MIN, standingBand } from "@blackbox/engines";

  let { value, small = false }: { value: number; small?: boolean } = $props();

  const v = $derived(Math.min(STANDING_MAX, Math.max(STANDING_MIN, Math.round(value))));
  const band = $derived(standingBand(v));
  const signed = (n: number) => (n > 0 ? `+${n}` : String(n));
  const span = STANDING_MAX - STANDING_MIN + 1;
  const bandIndex = (b: { label: string }) => STANDING_BANDS.findIndex((x) => x.label === b.label);
  const pos = $derived(((v - STANDING_MIN + 0.5) / span) * 100);
</script>

<div
  class="meter"
  class:meter--small={small}
  role="meter"
  aria-label="Standing"
  aria-valuemin={STANDING_MIN}
  aria-valuemax={STANDING_MAX}
  aria-valuenow={v}
  aria-valuetext="{signed(v)}, {band.label}"
  data-testid="standing-meter"
  data-band={band.label}
>
  <div class="meter__track">
    {#each STANDING_BANDS as b (b.label)}
      <span class="meter__band meter__band--{bandIndex(b)}" style:flex-grow={b.max - b.min + 1} data-testid="meter-band-{b.label}" title="{b.label}: {signed(b.min)} to {signed(b.max)}"></span>
    {/each}
    <span class="meter__mid" aria-hidden="true"></span>
    <span class="meter__marker" style:left="{pos}%" data-testid="meter-marker" aria-hidden="true"></span>
  </div>
  {#if !small}
    <div class="meter__scale" aria-hidden="true"><span>{signed(STANDING_MIN)}</span><span>0</span><span>{signed(STANDING_MAX)}</span></div>
  {/if}
</div>

<style>
  .meter { min-width: 120px; }
  .meter--small { min-width: 64px; width: 64px; }
  .meter__track { position: relative; display: flex; height: 12px; border: 1px solid var(--color-line); border-radius: 3px; overflow: visible; }
  .meter--small .meter__track { height: 8px; }
  .meter__band { flex: 1 1 0; opacity: 0.55; }
  .meter__band--0 { background: color-mix(in srgb, var(--color-critical, #a82d32) 70%, var(--color-bg)); }
  .meter__band--1 { background: color-mix(in srgb, var(--color-critical, #a82d32) 28%, var(--color-panel-raised)); }
  .meter__band--2 { background: var(--color-panel-raised); }
  .meter__band--3 { background: color-mix(in srgb, var(--color-text-muted) 35%, var(--color-panel-raised)); }
  .meter__band--4 { background: color-mix(in srgb, var(--color-text-muted) 65%, var(--color-bg)); }
  .meter__mid { position: absolute; left: 50%; top: -2px; bottom: -2px; width: 1px; background: var(--color-text-muted); }
  .meter__marker { position: absolute; top: -4px; bottom: -4px; width: 4px; margin-left: -2px; background: var(--color-text); border: 1px solid var(--color-bg); border-radius: 2px; }
  .meter__scale { display: flex; justify-content: space-between; margin-top: 2px; color: var(--color-text-muted); font-size: var(--text-xs); }
</style>
