<script lang="ts">
  /**
   * The Portrait Studio: a small photo editor, not a creator. Load a picture, then crop (zoom and drag),
   * rotate, flip, and adjust brightness, contrast and colour. "Use as portrait" saves the result to the character.
   */
  import { FlipHorizontal, ImageUp, RotateCcw, RotateCw, Undo2 } from "lucide-svelte";
  import { PORTRAIT_H, PORTRAIT_W } from "../lib/portraits";
  import { STUDIO_DEFAULTS, drawStudio, type StudioParams } from "../lib/studio";
  import { characters } from "../lib/creator.svelte";
  import { PORTRAIT_MAX_CHARS } from "@blackbox/sheet-ui";

  let { initial = "", file = null, onDone }: { initial?: string; file?: File | null; onDone?: () => void } = $props();

  const c = $derived(characters.selected);
  let canvas = $state<HTMLCanvasElement | undefined>();
  let img = $state.raw<HTMLImageElement | null>(null);
  let p = $state<StudioParams>({ ...STUDIO_DEFAULTS });
  let error = $state("");
  let canDraw = $state(true);
  let drag: { x: number; y: number; panX: number; panY: number } | null = null;

  function load(src: string) {
    error = "";
    const i = new Image();
    i.onload = () => { img = i; p = { ...STUDIO_DEFAULTS }; };
    i.onerror = () => { error = "That picture could not be opened."; };
    i.src = src;
  }
  async function readFile(f: File) {
    if (!/^image\/(png|jpe?g|webp|gif|bmp)$/.test(f.type)) { error = "Choose a PNG, JPG, WebP, GIF or BMP picture."; return; }
    load(await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => reject(new Error("The picture could not be read."));
      r.readAsDataURL(f);
    }).catch((e: Error) => { error = e.message; return ""; }));
  }
  function onFile(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const f = input.files?.[0];
    input.value = "";
    if (f) void readFile(f);
  }

  // Load the picture handed in (a picked file, or the character's current portrait) once.
  let started = false;
  $effect(() => {
    if (started) return;
    started = true;
    if (file) void readFile(file);
    else if (initial) load(initial);
  });
  $effect(() => {
    const snapshot = { ...p };
    if (canvas && img) canDraw = drawStudio(canvas, img, snapshot);
  });

  const set = <K extends keyof StudioParams>(k: K, v: StudioParams[K]) => { p = { ...p, [k]: v }; };
  const reset = () => { p = { ...STUDIO_DEFAULTS }; };

  function down(e: PointerEvent) {
    if (!img) return;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    drag = { x: e.clientX, y: e.clientY, panX: p.panX, panY: p.panY };
  }
  function move(e: PointerEvent) {
    if (!drag || !canvas) return;
    const box = canvas.getBoundingClientRect();
    const clamp = (n: number) => Math.max(-0.5, Math.min(0.5, n));
    p = { ...p, panX: clamp(drag.panX + (e.clientX - drag.x) / (box.width || PORTRAIT_W)), panY: clamp(drag.panY + (e.clientY - drag.y) / (box.height || PORTRAIT_H)) };
  }
  const up = () => { drag = null; };
  function wheel(e: WheelEvent) {
    if (!img) return;
    e.preventDefault();
    set("zoom", Math.max(1, Math.min(4, Math.round((p.zoom + (e.deltaY < 0 ? 0.1 : -0.1)) * 100) / 100)));
  }

  function apply() {
    if (!canvas || !img || !c) return;
    let out = canvas.toDataURL("image/jpeg", 0.88);
    if (out.length > PORTRAIT_MAX_CHARS) out = canvas.toDataURL("image/jpeg", 0.6);
    if (!characters.setPortrait(c.id, out)) { error = "That picture could not be kept with the character. Try zooming in or a smaller picture."; return; }
    error = "";
    onDone?.();
  }
</script>

<section class="studio" data-testid="portrait-studio">
  <div class="stage">
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="frame" onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} onwheel={wheel} class:has={!!img}>
      <canvas bind:this={canvas} width={PORTRAIT_W} height={PORTRAIT_H} data-testid="studio-canvas"></canvas>
      {#if !img}<p class="blank">No picture yet.<br />Open one to start editing.</p>{/if}
    </div>
    <p class="hint">Drag the picture to move it, scroll to zoom.</p>
  </div>

  <div class="controls">
    <div class="row">
      <label class="plain open"><ImageUp size={16} aria-hidden="true" /> Open a picture
        <input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/bmp" hidden data-testid="studio-file" onchange={onFile} />
      </label>
      {#if c?.portrait}<button type="button" class="plain" data-testid="studio-current" onclick={() => load(c.portrait)}>Edit current portrait</button>{/if}
    </div>

    <fieldset disabled={!img}>
      <legend>Crop and position</legend>
      <label>Zoom <input type="range" min="1" max="4" step="0.05" value={p.zoom} data-testid="studio-zoom" oninput={(e) => set("zoom", Number(e.currentTarget.value))} /> <output>{Math.round(p.zoom * 100)}%</output></label>
      <label>Move left or right <input type="range" min="-0.5" max="0.5" step="0.01" value={p.panX} aria-label="Move left or right" oninput={(e) => set("panX", Number(e.currentTarget.value))} /></label>
      <label>Move up or down <input type="range" min="-0.5" max="0.5" step="0.01" value={p.panY} aria-label="Move up or down" oninput={(e) => set("panY", Number(e.currentTarget.value))} /></label>
    </fieldset>

    <fieldset disabled={!img}>
      <legend>Rotate and flip</legend>
      <div class="row">
        <button type="button" class="plain" data-testid="studio-rotate-left" onclick={() => set("turns", (p.turns + 3) % 4)}><RotateCcw size={16} aria-hidden="true" /> Left</button>
        <button type="button" class="plain" data-testid="studio-rotate-right" onclick={() => set("turns", (p.turns + 1) % 4)}><RotateCw size={16} aria-hidden="true" /> Right</button>
        <button type="button" class="plain" aria-pressed={p.flip} data-testid="studio-flip" onclick={() => set("flip", !p.flip)}><FlipHorizontal size={16} aria-hidden="true" /> Flip</button>
      </div>
      <label>Straighten <input type="range" min="-20" max="20" step="0.5" value={p.tilt} data-testid="studio-tilt" oninput={(e) => set("tilt", Number(e.currentTarget.value))} /> <output>{p.tilt}°</output></label>
    </fieldset>

    <fieldset disabled={!img}>
      <legend>Light and colour</legend>
      <label>Brightness <input type="range" min="40" max="180" value={p.brightness} data-testid="studio-brightness" oninput={(e) => set("brightness", Number(e.currentTarget.value))} /> <output>{p.brightness}%</output></label>
      <label>Contrast <input type="range" min="40" max="180" value={p.contrast} data-testid="studio-contrast" oninput={(e) => set("contrast", Number(e.currentTarget.value))} /> <output>{p.contrast}%</output></label>
      <label>Colour <input type="range" min="0" max="200" value={p.saturation} data-testid="studio-saturation" oninput={(e) => set("saturation", Number(e.currentTarget.value))} /> <output>{p.saturation}%</output></label>
      <label class="check"><input type="checkbox" checked={p.grayscale} data-testid="studio-gray" onchange={(e) => set("grayscale", e.currentTarget.checked)} /> Black and white</label>
    </fieldset>

    {#if !canDraw}<p class="bad" role="alert">This device cannot edit pictures here. The picture can still be imported as it is.</p>{/if}
    {#if error}<p class="bad" role="alert" data-testid="studio-error">{error}</p>{/if}
    <div class="row">
      <button type="button" class="primary" disabled={!img || !c || !canDraw} data-testid="studio-apply" onclick={apply}>{c ? "Use as portrait" : "Choose a character first"}</button>
      <button type="button" class="plain" disabled={!img} data-testid="studio-reset" onclick={reset}><Undo2 size={16} aria-hidden="true" /> Reset edits</button>
    </div>
  </div>
</section>

<style>
  .studio { display: grid; grid-template-columns: minmax(200px, 300px) minmax(220px, 1fr); gap: var(--space-4); align-items: start; }
  .stage { display: grid; gap: 6px; justify-items: center; }
  .frame { position: relative; width: 100%; max-width: 300px; aspect-ratio: 360 / 458; border: 2px solid var(--rule); border-radius: var(--radius-m, 8px); overflow: hidden; background: #8d949b; touch-action: none; }
  .frame.has { cursor: grab; }
  .frame canvas { width: 100%; height: 100%; display: block; }
  .blank { position: absolute; inset: 0; display: grid; place-content: center; text-align: center; margin: 0; color: #2a2e33; font-size: var(--text-sm); }
  .controls { display: grid; gap: var(--space-3); min-width: 0; }
  fieldset { display: grid; gap: 8px; margin: 0; padding: 10px 12px; border: 1px solid var(--rule); border-radius: var(--radius-m, 8px); }
  legend { padding: 0 6px; font-size: var(--text-sm); color: var(--ink-muted); text-transform: uppercase; letter-spacing: 0.08em; }
  label { display: grid; grid-template-columns: 9em 1fr 3.4em; align-items: center; gap: 8px; font-size: var(--text-sm); }
  label.check { grid-template-columns: auto 1fr; justify-content: start; }
  label.open { display: inline-flex; gap: 6px; cursor: pointer; }
  output { color: var(--ink-muted); text-align: right; }
  .row { display: flex; gap: var(--space-2); flex-wrap: wrap; align-items: center; }
  .hint { margin: 0; color: var(--ink-muted); font-size: var(--text-sm); }
  .bad { margin: 0; color: var(--accent-text); font-size: var(--text-sm); }
  button[aria-pressed="true"] { border-color: var(--accent); }
  @media (max-width: 700px) { .studio { grid-template-columns: 1fr; } }
</style>
