<script lang="ts">
  /** A reference modal (GM-05 to GM-10). Can be pinned as a column on the GM Screen. */
  import { Pin, PinOff } from "lucide-svelte";
  import { modal } from "@blackbox/rules";
  import { Modal } from "@blackbox/shared-ui";
  import { eraInfo } from "../lib/era";
  import { settings } from "../lib/settings.svelte";
  import ReferenceColumn from "./ReferenceColumn.svelte";

  let { id, onClose }: { id: string; onClose: () => void } = $props();
  const panel = $derived(modal(id));
  const pinned = $derived(settings.value.pinned.includes(id));
  const era = $derived(eraInfo(settings.value.era));
</script>

{#if panel}
  <Modal title={panel.title} {onClose} width="760px">
    <div class="rm" data-testid="reference-modal-{id}">
      <div class="rm__bar">
        <span class="rm__era" data-testid="reference-era">Era: {era.label}{era.id === "core" ? "" : ` (${era.status})`}</span>
        <button type="button" class="rm__pin" aria-pressed={pinned} data-testid="pin-toggle" onclick={() => settings.togglePinned(id)}>
          {#if pinned}<PinOff size={15} aria-hidden="true" /> Unpin from GM Screen{:else}<Pin size={15} aria-hidden="true" /> Pin as GM Screen column{/if}
        </button>
      </div>
      <ReferenceColumn {panel} embedded />
    </div>
  </Modal>
{/if}

<style>
  .rm__bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    margin-bottom: var(--space-2);
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }
  .rm__pin {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 10px;
    border: 1px solid var(--color-line);
    border-radius: var(--radius-s);
    background: transparent;
    color: var(--color-text);
    font-size: var(--text-sm);
    cursor: pointer;
  }
  .rm__pin[aria-pressed="true"] {
    border-color: var(--accent);
    background: var(--accent-soft);
  }
</style>
