<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { Home as HomeIcon } from "lucide-svelte";
  import Toasts from "./components/Toasts.svelte";
  import Home from "./components/Home.svelte";
  import Settings from "./components/Settings.svelte";
  import EmptyState from "./components/EmptyState.svelte";
  import FinancialFrame from "./components/FinancialFrame.svelte";
  import DiceSection from "./components/DiceSection.svelte";
  import CharactersSection from "./components/CharactersSection.svelte";
  import NotesSection from "./components/NotesSection.svelte";
  import ContactsSection from "./components/ContactsSection.svelte";
  import EvidenceSection from "./components/EvidenceSection.svelte";
  import MailboxSection from "./components/MailboxSection.svelte";
  import MapsSection from "./components/MapsSection.svelte";
  import MissionsSection from "./components/MissionsSection.svelte";
  import ShopBrowse from "./components/ShopBrowse.svelte";
  import { STOREFRONT } from "@blackbox/synchronization";
  import { provideOs } from "./lib/context";
  import { OsState } from "./lib/os.svelte";
  import { nav } from "./lib/nav.svelte";
  import { sectionById } from "./lib/sections";
  import { ERA_SETTING } from "@blackbox/sheet-ui";
  import { characters } from "@blackbox/creator-ui";

  let { state: injected }: { state?: OsState } = $props();
  // svelte-ignore state_referenced_locally
  const os = injected ?? new OsState();
  provideOs(os);

  // The character is the profile: the roster of characters on this phone drives the active profile, and the creator's
  // own selection follows it so the widget, the sheet and Settings always agree.
  $effect(() => {
    const list = characters.list.map((c) => ({ id: c.id, name: c.name, occupation: c.occupation }));
    untrack(() => os.setRoster(list));
  });
  $effect(() => {
    const sel = characters.selectedId;
    if (sel) untrack(() => { if (sel !== os.characterId) os.selectCharacter(sel); });
  });
  $effect(() => {
    const id = os.characterId;
    if (id) untrack(() => { if (id !== characters.selectedId) characters.selectedId = id; });
  });

  // The era of the active character decides the standalone era (Era Selection).
  $effect(() => {
    const setting = characters.list.find((c) => c.id === os.characterId)?.setting ?? characters.list[0]?.setting;
    const era = (Object.entries(ERA_SETTING).find(([, s]) => s === setting)?.[0] ?? "core") as "core" | "signal-lost" | "dead-zone";
    os.sheetEra = era;
  });

  onMount(() => {
    void os.poll();
    const t = setInterval(() => { if (!document.hidden) { os.refresh(); void os.poll(); } }, 3000);
    return () => clearInterval(t);
  });

  const section = $derived(nav.current === "home" ? null : sectionById(nav.current));
</script>

<Toasts />
{#if !section}
  <Home />
{:else}
  <header class="bar">
    <button class="homebtn" data-testid="home-button" aria-label="Blackbox OS home" onclick={() => nav.home()}><HomeIcon size={20} aria-hidden="true" /> Home</button>
    <h1>{section.label}</h1>
  </header>
  {#if section.id === "settings"}
    <Settings />
  {:else if section.id === "dice"}
    <DiceSection />
  {:else if section.id === "missions"}
    <MissionsSection />
  {:else if section.id === "maps"}
    <MapsSection />
  {:else if section.id === "mailbox"}
    <MailboxSection />
  {:else if section.id === "evidence"}
    <EvidenceSection />
  {:else if section.id === "contacts"}
    <ContactsSection />
  {:else if section.id === "notes"}
    <NotesSection />
  {:else if section.id === "characters"}
    <CharactersSection />
  {:else if (section.id === "financial" || (section.id === "shop" && STOREFRONT[os.era.era] !== "dead-zone-suppliers")) && os.profile}
    <FinancialFrame focus={section.id === "shop" ? "shop" : ""} />
  {:else if section.id === "shop"}
    <ShopBrowse />
  {:else}
    <main class="page"><EmptyState {section} /></main>
  {/if}
{/if}

<style>
  .bar { display: flex; align-items: center; gap: 12px; padding: 10px 16px; border-bottom: 1px solid var(--color-line); background: var(--color-panel); position: sticky; top: 0; z-index: 5; }
  h1 { margin: 0; font-size: var(--text-lg); }
  .homebtn { display: inline-flex; align-items: center; gap: 6px; border: 1px solid var(--color-line); background: var(--color-panel-raised); border-radius: 6px; padding: 6px 10px; cursor: pointer; }
  .page { max-width: 640px; margin: 0 auto; padding: 16px; }
</style>
