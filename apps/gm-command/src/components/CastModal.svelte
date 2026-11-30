<script lang="ts">
  /**
   * Cast: pick a handout image (or any image file) and show it on the second
   * display. The GM chooses every image; nothing else reaches the TV.
   */
  import { onMount } from "svelte";
  import { MonitorPlay, MonitorOff, EyeOff } from "lucide-svelte";
  import { Modal } from "@blackbox/shared-ui";
  import { campaign } from "../lib/campaign.svelte";
  import { cast, isDesktop } from "../lib/cast.svelte";
  import { addImageBlobProblem, imageIds, imageInfo, imageUrl } from "../lib/handoutImages";

  let { onClose }: { onClose: () => void } = $props();

  interface Entry { id: string; name: string; handout: string; handoutId: string; url: string | null }
  let entries = $state<Entry[]>([]);

  const handouts = $derived(campaign.value.handouts.filter((h) => imageIds(h.images).length));
  $effect(() => {
    const wanted = handouts.flatMap((h) => imageIds(h.images).map((id) => ({ id, handoutId: h.id, handout: String(h.title || "Untitled handout") })));
    void Promise.all(
      wanted.map(async (w) => ({ ...w, name: (await imageInfo(w.id))?.name ?? "image", url: await imageUrl(w.id) })),
    ).then((list) => (entries = list));
  });

  onMount(() => {
    cast.listen();
    void cast.refreshMonitors();
  });

  /** Casting a handout image shows it to the players, so the handout counts as revealed. */
  async function showHandout(e: Entry) {
    await cast.showImage(e.id, e.name);
    if (!cast.error) campaign.edit("handouts", e.handoutId, { revealed: true });
  }
  async function pickFile(files: FileList | null) {
    const f = files?.[0];
    if (!f) return;
    const problem = addImageBlobProblem(f);
    if (problem) cast.error = problem;
    else await cast.showBlob(f.name, f);
  }
</script>

<Modal title="Cast to a second display" width="min(92vw, 860px)" {onClose}>
  <div class="cast" data-testid="cast-modal">
    <p class="cast__help">
      Shows one image at a time on a second display: a TV or projector on HDMI, or a wireless display Windows has added as an extra screen.
      Only the images you choose here are sent. Showing a handout image marks that handout as revealed.
    </p>

    <div class="cast__bar">
      {#if isDesktop() && cast.monitors.length}
        <label>Display
          <select bind:value={cast.monitor} data-testid="cast-monitor">
            {#each cast.monitors as m (m.index)}
              <option value={m.index}>{m.name} ({m.width}×{m.height}){m.primary ? " – this screen" : ""}</option>
            {/each}
          </select>
        </label>
      {/if}
      {#if cast.windowOpen}
        <button type="button" data-testid="cast-close" onclick={() => cast.closeWindow()}><MonitorOff size={15} aria-hidden="true" /> Close cast window</button>
      {:else}
        <button type="button" data-testid="cast-open" onclick={() => cast.openWindow()}><MonitorPlay size={15} aria-hidden="true" /> Open cast window</button>
      {/if}
      <button type="button" data-testid="cast-blank" disabled={!cast.windowOpen || !cast.showing} onclick={() => cast.blank()}><EyeOff size={15} aria-hidden="true" /> Blank screen</button>
      <label class="cast__file">Show an image file…
        <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden data-testid="cast-file" onchange={(e) => { void pickFile(e.currentTarget.files); e.currentTarget.value = ""; }} />
      </label>
    </div>

    <p class="cast__status" role="status" data-testid="cast-status">
      {#if cast.showing}Showing: {cast.showing}{:else if cast.windowOpen}Cast window open, screen blank.{:else}Cast window closed.{/if}
    </p>
    {#if cast.error}<p class="cast__err" role="alert" data-testid="cast-error">{cast.error}</p>{/if}

    {#if entries.length}
      <h3>Handout images</h3>
      <ul class="cast__list">
        {#each entries as e (e.id)}
          <li>
            <button type="button" class="cast__thumb" data-testid="cast-pick" aria-label="Show {e.name} from {e.handout}" onclick={() => showHandout(e)}>
              {#if e.url}<img src={e.url} alt="" />{:else}<span>missing</span>{/if}
            </button>
            <span class="cast__cap">{e.handout}</span>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="cast__help" data-testid="cast-empty">No handout images yet. Add some in the Campaign tab's Handouts, or show an image file above.</p>
    {/if}
  </div>
</Modal>

<style>
  .cast { display: grid; gap: var(--space-3); }
  .cast__help, .cast__status { margin: 0; color: var(--color-text-muted); font-size: var(--text-sm); }
  .cast__err { margin: 0; padding-left: 8px; border-left: 3px solid var(--accent); font-size: var(--text-sm); }
  .cast__bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .cast__bar button, .cast__file { display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px; border: 1px solid var(--color-line); border-radius: var(--radius-s); background: var(--color-panel); color: var(--color-text); font-size: var(--text-sm); font-weight: 600; cursor: pointer; }
  .cast__bar button:disabled { opacity: 0.5; cursor: default; }
  .cast__bar label { display: inline-flex; align-items: center; gap: 6px; font-size: var(--text-sm); }
  h3 { margin: 0; font-size: var(--text-sm); }
  .cast__list { display: flex; flex-wrap: wrap; gap: 10px; margin: 0; padding: 0; list-style: none; }
  .cast__list li { display: grid; gap: 2px; width: 120px; }
  .cast__thumb { width: 120px; height: 90px; padding: 0; border: 1px solid var(--color-line); border-radius: var(--radius-s); background: var(--color-panel); overflow: hidden; cursor: pointer; color: var(--color-text-muted); }
  .cast__thumb img { width: 100%; height: 100%; object-fit: cover; }
  .cast__cap { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--color-text-muted); font-size: var(--text-xs); }
</style>
