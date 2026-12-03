<script lang="ts">
  /** The main program: left nav, top bar and the current view. The background texture lives here only. */
  import { campaign } from "../lib/campaign.svelte";
  import { nav } from "../lib/nav.svelte";
  import { eraInfo } from "../lib/era";
  import { settings } from "../lib/settings.svelte";
  import background from "../assets/main-background.jpg";
  import CreatorView from "./CreatorView.svelte";
  import CharactersView from "./CharactersView.svelte";
  import CampaignView from "./CampaignView.svelte";
  import FormsView from "./FormsView.svelte";
  import MapsView from "./MapsView.svelte";
  import FinanceView from "./FinanceView.svelte";
  import MarketView from "./MarketView.svelte";
  import MainTopBar from "./MainTopBar.svelte";
  import NavBar from "./NavBar.svelte";
</script>

<div class="main" data-testid="main-app" style:--main-bg="url({background})">
  <NavBar />
  <div class="main__col">
    <MainTopBar title={nav.view === "characters" ? "Characters" : nav.view === "forms" ? "Printable forms" : nav.view === "maps" ? "Maps" : nav.view === "finance" ? "Cindrix Financial" : nav.view === "market" ? "Cindrix Marketplace" : nav.view === "creator" ? "Character Creator" : campaign.value.name || "Campaign"} />
    <main class="main__view no-scrollbar">
      {#if nav.view === "characters"}<CharactersView />{:else if nav.view === "maps"}<MapsView />{:else if nav.view === "finance"}<FinanceView />{:else if nav.view === "market"}<MarketView />{:else if nav.view === "creator"}<CreatorView />{:else if nav.view === "forms"}<FormsView />{:else}<CampaignView />{/if}
    </main>
    <footer class="main__status" data-testid="main-status">
      <span>{eraInfo(settings.value.era).full}</span>
      <span>{eraInfo(settings.value.era).status}</span>
    </footer>
  </div>
</div>

<style>
  .main {
    display: flex;
    flex: 1;
    min-height: 0;
    background:
      linear-gradient(color-mix(in srgb, var(--color-bg) 88%, transparent), color-mix(in srgb, var(--color-bg) 88%, transparent)),
      var(--main-bg) center / cover no-repeat,
      var(--color-bg);
  }
  .main__col {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }
  .main__view {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
  }
  .main__status {
    display: flex;
    justify-content: space-between;
    gap: var(--space-3);
    padding: 6px var(--space-4);
    border-top: 1px solid var(--color-line);
    background: color-mix(in srgb, var(--color-panel) 92%, transparent);
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }
</style>
