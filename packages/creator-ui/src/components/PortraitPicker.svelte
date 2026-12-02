<script lang="ts">
  import { Camera, Trash2, Upload } from "lucide-svelte";
  import { Modal } from "@blackbox/shared-ui";
  import PortraitStudio from "./PortraitStudio.svelte";
  import { characters } from "../lib/creator.svelte";
  import { PORTRAIT_CHOICES, fileToPortrait } from "../lib/portraits";
  import PortraitFrame from "./PortraitFrame.svelte";

  const c = $derived(characters.selected);
  let error = $state("");
  let studio = $state(false);

  async function pick(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file || !c) return;
    try {
      const ok = characters.setPortrait(c.id, await fileToPortrait(file));
      error = ok ? "" : "That picture could not be kept with the character.";
    } catch (err) {
      error = err instanceof Error ? err.message : "That picture could not be used.";
    }
  }
</script>

{#if c}
  <section class="portrait" data-testid="portrait-picker">
    <h3>Portrait</h3>
    <div class="row">
      <PortraitFrame src={c.portrait} width="110px" />
      <div class="side">
        <p class="hint">Optional. Pick one below or import your own picture; it is saved with the character file and printed in the frame. With none, the frame prints empty.</p>
        <div class="choices" role="group" aria-label="Portraits">
          {#each PORTRAIT_CHOICES as p (p.id)}
            <button type="button" class="choice" class:on={c.portrait === p.src} data-testid={`portrait-choice-${p.id}`} title={p.label} aria-label={p.label} aria-pressed={c.portrait === p.src} onclick={() => { error = characters.setPortrait(c.id, p.src) ? "" : "That picture could not be kept with the character."; }}>
              <img src={p.src} alt="" />
            </button>
          {/each}
        </div>
        <div class="actions">
          <label class="plain import"><Upload size={16} aria-hidden="true" /> Import a picture
            <input type="file" accept="image/png,image/jpeg,image/webp" hidden data-testid="portrait-file" onchange={pick} />
          </label>
          <button type="button" class="plain" data-testid="studio-open" onclick={() => (studio = true)}><Camera size={16} aria-hidden="true" /> Edit in Portrait Studio</button>
          {#if c.portrait}<button type="button" class="plain" data-testid="portrait-clear" onclick={() => { characters.setPortrait(c.id, ""); error = ""; }}><Trash2 size={16} aria-hidden="true" /> Remove</button>{/if}
        </div>
        {#if error}<p class="bad" data-testid="portrait-error">{error}</p>{/if}
      </div>
    </div>
  </section>
  {#if studio}
    <Modal title="Portrait Studio" onClose={() => (studio = false)} width="860px">
      <PortraitStudio initial={c.portrait} onDone={() => (studio = false)} />
    </Modal>
  {/if}
{/if}

<style>
  .portrait h3 { margin: 0 0 var(--space-2); }
  .row { display: flex; gap: var(--space-3); align-items: flex-start; flex-wrap: wrap; }
  .side { display: grid; gap: var(--space-2); flex: 1; min-width: 220px; }
  .hint { margin: 0; font-size: var(--text-sm); color: var(--ink-muted); }
  .choices { display: flex; gap: var(--space-2); flex-wrap: wrap; }
  .choice { width: 56px; height: 70px; padding: 0; border: 2px solid var(--rule); background: var(--paper); cursor: pointer; overflow: hidden; }
  .choice.on { border-color: var(--accent); }
  .choice img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .actions { display: flex; gap: var(--space-2); flex-wrap: wrap; }
  .import { cursor: pointer; display: inline-flex; gap: 6px; align-items: center; }
  .bad { margin: 0; color: var(--accent-text); }
</style>
