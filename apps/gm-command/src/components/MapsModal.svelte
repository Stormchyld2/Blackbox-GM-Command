<script lang="ts">
  /** Maps as a GM Screen modal (Ctrl+Shift+M): the same maps the Maps section edits. */
  import { Modal } from "@blackbox/shared-ui";
  import MapsPanel from "./MapsPanel.svelte";

  let { onClose }: { onClose: () => void } = $props();
</script>

<Modal title="Maps" width="min(94vw, 1100px)" {onClose}>
  <div data-testid="maps-modal"><MapsPanel compact /></div>
</Modal>
