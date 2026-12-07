<script lang="ts">
  import { undoReplacesConfirm } from "../lib/toasts.svelte";
  /**
   * Images on one handout: add (file picker or drop), see thumbnails, open one
   * large, remove one. Images live on this device (see lib/handoutImages.ts).
   */
  import { Image as ImageIcon, Trash2 } from "lucide-svelte";
  import { Modal } from "@blackbox/shared-ui";
  import { campaign } from "../lib/campaign.svelte";
  import { MAX_IMAGES_PER_HANDOUT, addImage, imageIds, imageInfo, imageUrl, joinIds } from "../lib/handoutImages";
  import type { Item } from "../lib/collections";

  let { item }: { item: Item } = $props();
  const ids = $derived(imageIds(item.images));
  let shown = $state<Record<string, { url: string | null; name: string }>>({});
  let message = $state("");
  let big = $state<string | null>(null);

  $effect(() => {
    for (const id of ids) {
      if (shown[id]) continue;
      void Promise.all([imageUrl(id), imageInfo(id)]).then(([url, info]) => {
        shown = { ...shown, [id]: { url, name: info?.name ?? "image" } };
      });
    }
  });

  async function add(files: FileList | File[] | null | undefined) {
    const list = Array.from(files ?? []);
    if (!list.length) return;
    const added: string[] = [];
    const problems: string[] = [];
    for (const f of list) {
      if (ids.length + added.length >= MAX_IMAGES_PER_HANDOUT) {
        problems.push(`A handout holds at most ${MAX_IMAGES_PER_HANDOUT} images.`);
        break;
      }
      const r = await addImage(f);
      if ("error" in r) problems.push(r.error);
      else added.push(r.id);
    }
    if (added.length) campaign.edit("handouts", item.id, { images: joinIds([...imageIds(item.images), ...added]) });
    message = problems.join(" ");
  }
  async function remove(id: string) {
    if (!undoReplacesConfirm() && !confirm("Remove this handout image?")) return;
    campaign.removeHandoutImage(item.id, id);
    if (big === id) big = null;
  }
</script>

<div class="hi" data-testid="handout-images" role="group" aria-label="Images" ondragover={(e) => e.preventDefault()} ondrop={(e) => { e.preventDefault(); void add(e.dataTransfer?.files); }}>
  <div class="hi__bar">
    <label class="hi__add">
      <ImageIcon size={14} aria-hidden="true" /> Add images
      <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden data-testid="handout-image-input" onchange={(e) => { void add(e.currentTarget.files); e.currentTarget.value = ""; }} />
    </label>
    <span class="hi__hint">PNG, JPEG, WebP or GIF up to 8 MB. Kept on this device and included in a campaign export.</span>
  </div>
  {#if message}<p class="hi__msg" role="alert" data-testid="handout-image-error">{message}</p>{/if}
  {#if ids.length}
    <ul class="hi__list">
      {#each ids as id (id)}
        <li data-testid="handout-image">
          {#if shown[id]?.url}
            <button type="button" class="hi__thumb" aria-label="View {shown[id].name}" onclick={() => (big = id)}><img src={shown[id].url} alt={shown[id].name} /></button>
          {:else}
            <span class="hi__thumb hi__thumb--missing">{shown[id] ? "Image missing" : "…"}</span>
          {/if}
          <button type="button" class="hi__rm" aria-label="Remove {shown[id]?.name ?? 'image'}" data-testid="handout-image-remove" onclick={() => remove(id)}><Trash2 size={13} aria-hidden="true" /></button>
        </li>
      {/each}
    </ul>
  {/if}
</div>

{#if big && shown[big]?.url}
  <Modal title={shown[big].name} width="min(92vw, 1100px)" onClose={() => (big = null)}>
    <img class="hi__big" data-testid="handout-image-big" src={shown[big].url} alt={shown[big].name} />
  </Modal>
{/if}

<style>
  .hi { grid-column: 1 / -1; display: grid; gap: 6px; padding: 8px; border: 1px dashed var(--color-line); border-radius: var(--radius-s); }
  .hi__bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .hi__add { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border: 1px solid var(--color-line); border-radius: var(--radius-s); font-size: var(--text-sm); font-weight: 600; cursor: pointer; }
  .hi__hint { color: var(--color-text-muted); font-size: var(--text-xs); }
  .hi__msg { margin: 0; padding-left: 8px; border-left: 3px solid var(--accent); font-size: var(--text-sm); }
  .hi__list { display: flex; flex-wrap: wrap; gap: 8px; margin: 0; padding: 0; list-style: none; }
  .hi__list li { position: relative; }
  .hi__thumb { display: grid; place-items: center; width: 96px; height: 96px; padding: 0; border: 1px solid var(--color-line); border-radius: var(--radius-s); background: var(--color-panel); overflow: hidden; cursor: zoom-in; color: var(--color-text-muted); font-size: var(--text-xs); }
  .hi__thumb img { width: 100%; height: 100%; object-fit: cover; }
  .hi__thumb--missing { cursor: default; }
  .hi__rm { position: absolute; top: 2px; right: 2px; padding: 2px 4px; border: 1px solid var(--color-line); border-radius: var(--radius-s); background: var(--color-bg); color: var(--color-text); cursor: pointer; }
  .hi__big { display: block; max-width: 100%; max-height: 80vh; margin: 0 auto; object-fit: contain; }
</style>
