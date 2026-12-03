<script lang="ts">
  /** The content of one campaign section, in the Campaign tab or a GM Screen modal. */
  import { sectionById } from "../lib/sections";
  import CalendarSection from "./CalendarSection.svelte";
  import CollectionEditor from "./CollectionEditor.svelte";
  import FactionSection from "./FactionSection.svelte";
  import MissionsSection from "./MissionsSection.svelte";
  import MailboxSection from "./MailboxSection.svelte";
  import EncounterSection from "./EncounterSection.svelte";

  let { id, compact = false }: { id: string; compact?: boolean } = $props();
  const section = $derived(sectionById(id));
</script>

{#if id === "calendar"}
  <CalendarSection {compact} />
{:else if id === "factions"}
  <FactionSection {compact} />
{:else if id === "missions"}
  <MissionsSection {compact} />
{:else if id === "mailbox"}
  <MailboxSection {compact} />
{:else if id === "encounters"}
  <EncounterSection {compact} />
{:else if section?.collection}
  <CollectionEditor collection={section.collection} {compact} />
{/if}
