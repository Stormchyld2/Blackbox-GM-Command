<script lang="ts">
  /** Every modal, mounted once for both the main program and the GM Screen. */
  import { jumpTo } from "../lib/jump";
  import { ui } from "../lib/ui.svelte";
  import DiceTrayModal from "./DiceTrayModal.svelte";
  import CastModal from "./CastModal.svelte";
  import MapsModal from "./MapsModal.svelte";
  import NotesModal from "./NotesModal.svelte";
  import CampaignModal from "./CampaignModal.svelte";
  import ReferenceModal from "./ReferenceModal.svelte";
  import SearchModal from "./SearchModal.svelte";
  import SettingsDialog from "./SettingsDialog.svelte";
</script>

{#if ui.searchOpen}
  <SearchModal onClose={() => (ui.searchOpen = false)} onPick={(panelId, sectionId) => jumpTo(panelId, sectionId)} />
{/if}

{#if ui.notesOpen}
  <NotesModal onClose={() => (ui.notesOpen = false)} />
{/if}

{#if ui.castOpen}
  <CastModal onClose={() => (ui.castOpen = false)} />
{/if}

{#if ui.mapsOpen}
  <MapsModal onClose={() => (ui.mapsOpen = false)} />
{/if}

{#if ui.settingsOpen}
  <SettingsDialog initialTab={ui.settingsTab} onClose={() => (ui.settingsOpen = false)} />
{/if}

{#if ui.referenceId}
  <ReferenceModal id={ui.referenceId} onClose={() => (ui.referenceId = null)} />
{/if}

{#if ui.campaignId}
  <CampaignModal id={ui.campaignId} onClose={() => (ui.campaignId = null)} />
{/if}

<DiceTrayModal />
