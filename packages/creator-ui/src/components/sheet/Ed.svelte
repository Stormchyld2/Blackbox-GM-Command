<script lang="ts">
  /** One editable value on the sheet: plain text normally, a typing box in edit mode. Saves as you type. */
  import { getContext } from "svelte";
  import { SHEET_EDIT, type SheetEdit } from "../../lib/sheetEdit";

  let { value, save, long = false, label = "" }: { value: string; save: (v: string) => void; long?: boolean; label?: string } = $props();
  const edit = getContext<SheetEdit | undefined>(SHEET_EDIT);
</script>

{#if edit?.on}
  {#if long}
    <textarea class="ed ed--long" rows="3" aria-label={label || "Edit"} {value} oninput={(e) => save(e.currentTarget.value)}></textarea>
  {:else}
    <input class="ed" aria-label={label || "Edit"} {value} oninput={(e) => save(e.currentTarget.value)} />
  {/if}
{:else}{value}{/if}

<style>
  .ed { width: 100%; box-sizing: border-box; font: inherit; color: inherit; background: #fff8d6; border: 1px dashed #b58900; border-radius: 3px; padding: 1px 3px; margin: 0; }
  .ed--long { display: block; resize: vertical; min-height: 5.5em; line-height: 1.45em; }
</style>
