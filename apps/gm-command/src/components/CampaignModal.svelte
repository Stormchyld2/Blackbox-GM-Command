<script lang="ts">
  /** A campaign section as a GM Screen modal: a window onto the same record the Campaign tab edits. */
  import { Pin, PinOff } from "lucide-svelte";
  import { Modal } from "@blackbox/shared-ui";
  import { pinId, sectionById } from "../lib/sections";
  import { settings } from "../lib/settings.svelte";
  import SectionBody from "./SectionBody.svelte";

  let { id, onClose }: { id: string; onClose: () => void } = $props();
  const section = $derived(sectionById(id));
  const pinned = $derived(settings.value.pinned.includes(pinId(id)));
</script>

{#if section}
  <Modal title={section.title} {onClose} width="720px">
    <div class="cm" data-testid="campaign-modal-{id}">
      <div class="cm__bar">
        <span>Same data as the Campaign tab</span>
        <button type="button" aria-pressed={pinned} data-testid="pin-toggle" onclick={() => settings.togglePinned(pinId(id))}>
          {#if pinned}<PinOff size={15} aria-hidden="true" /> Unpin from GM Screen{:else}<Pin size={15} aria-hidden="true" /> Pin as GM Screen column{/if}
        </button>
      </div>
      <div class="cm__body no-scrollbar"><SectionBody {id} compact /></div>
    </div>
  </Modal>
{/if}

<style>
  .cm__bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    margin-bottom: var(--space-2);
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }
  .cm__bar button {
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
  .cm__bar button[aria-pressed="true"] {
    border-color: var(--accent);
    background: var(--accent-soft);
  }
  .cm__body {
    max-height: min(68vh, 640px);
    overflow-y: auto;
  }
</style>
