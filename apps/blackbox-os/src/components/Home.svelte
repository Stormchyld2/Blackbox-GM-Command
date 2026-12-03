<script lang="ts">
  import { Briefcase, Contact, Dices, FileSearch, Map, Mail, NotebookPen, Package, Settings, ShoppingBag, UserRound, Wallet } from "lucide-svelte";
  import { DOCK_SECTIONS, HOME_SECTIONS, type SectionId } from "../lib/sections";
  import { nav } from "../lib/nav.svelte";
  import { useOs } from "../lib/context";
  import { ERA_LABEL } from "@blackbox/sheet-ui";
  import { characters } from "@blackbox/creator-ui";

  const ICONS: Record<SectionId, typeof Package> = {
    characters: UserRound, inventory: Package, shop: ShoppingBag, financial: Wallet, dice: Dices, evidence: FileSearch,
    notes: NotebookPen, missions: Briefcase, maps: Map, mailbox: Mail, contacts: Contact, settings: Settings,
  };
  const os = useOs();
  const money = (c: number) => `${c < 0 ? "-" : ""}$${(Math.abs(c) / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;
  const era = $derived(os.era);
  const v = $derived(os.view);
  const linkText = $derived(os.link === "connected" ? "Connected to GM Command" : os.link === "offline" ? "Offline: showing what GM Command last confirmed" : "Not connected");
  // A character made on this device, even with no GM Command link: the widget shows it instead of the empty box.
  const local = $derived(characters.list.find((c) => c.id === os.characterId) ?? characters.list[0]);
  const portrait = $derived(os.profile ? v?.character?.portrait : local?.portrait);
  const eraName = $derived(ERA_LABEL[era.era]);
</script>

<main class="home" data-testid="home">
  <header class="brand"><span class="logo" aria-label="Blackbox OS">BLACKBOX <b>OS</b></span></header>

  {#if os.notice}
    <p class="notice" role="status" data-testid="home-notice">{os.notice} <button class="chip" onclick={() => (os.notice = "")}>Dismiss</button></p>
  {/if}

  {#if os.character && !os.linkOf(os.character.id) && os.looseProfiles.length}
    <p class="notice" data-testid="attach-banner">
      This phone has a GM link that is not attached to a character.
      <button class="chip" data-testid="attach-banner-go" onclick={() => os.attach(os.character!.id, os.looseProfiles[0]!.token)}>Use it for {os.character.name || "this character"}</button>
    </p>
  {/if}

  <section class="widget" aria-label="Profile">
    {#if os.roster.length > 1}
      <label class="switch">Character
        <select data-testid="character-switch" value={os.characterId} onchange={(e) => os.selectCharacter(e.currentTarget.value)}>
          {#each os.roster as r (r.id)}<option value={r.id}>{r.name || "Unnamed"}</option>{/each}
        </select>
      </label>
    {/if}
    {#if os.profile}
      <button class="widget__main" data-testid="widget-profile" onclick={() => nav.open("characters")}>
        {#if portrait}<img class="avatar" src={portrait} alt="" />{/if}
        <span class="who">
          <strong>{v?.name || local?.name || "Linked character"}</strong>
          <span class="muted">{v?.character?.occupation || local?.occupation || "Occupation not shared yet"} · {eraName}</span>
        </span>
      </button>
      <div class="widget__row">
        <button class="chip" data-testid="widget-connection" onclick={() => nav.open("settings", "connection")}>{linkText}</button>
        {#if v?.balances}<button class="chip" data-testid="widget-funds" onclick={() => nav.open("financial")}>Funds {money(v.balances.accessible)}{os.link === "connected" ? "" : " (last confirmed)"}</button>{/if}
        {#if v?.character?.conditions?.length}<button class="chip" data-testid="widget-conditions" onclick={() => nav.open("characters")}>Conditions: {v.character.conditions.join(", ")}</button>{/if}
      </div>
    {:else if local}
      <button class="widget__main" data-testid="widget-profile" onclick={() => nav.open("characters")}>
        {#if portrait}<img class="avatar" src={portrait} alt="" />{/if}
        <span class="who">
          <strong>{local.name || "Unnamed character"}</strong>
          <span class="muted">{local.occupation || "No occupation yet"} · {eraName}</span>
        </span>
      </button>
      <div class="widget__row">
        <button class="chip" data-testid="widget-connection" onclick={() => nav.open("settings", "add-profile")}>Not linked to GM Command: tap to link this character</button>
        {#if local.conditions.length}<button class="chip" data-testid="widget-conditions" onclick={() => nav.open("characters")}>Conditions: {local.conditions.join(", ")}</button>{/if}
      </div>
    {:else}
      <div class="widget__main" data-testid="widget-profile-empty">
        <strong>No profile yet</strong>
        <span class="muted">You can look around and make a character without GM Command. Add a profile when your GM gives you a link.</span>
      </div>
      <div class="widget__row">
        <button class="primary" data-testid="add-profile" onclick={() => nav.open("settings", "add-profile")}>Add profile</button>
        <button class="chip" data-testid="make-character" onclick={() => nav.open("characters")}>Make a character</button>
      </div>
    {/if}
  </section>

  {#if os.view?.sync}
    <section class="widget" aria-label="Campaign clock">
      <button class="widget__main" data-testid="widget-clock" onclick={() => nav.open("missions")}>
        <strong>Day {os.view.sync.day}</strong>
        <span class="muted">{os.link === "connected" ? "Campaign clock" : "Campaign clock, last confirmed"}</span>
      </button>
    </section>
  {/if}

  <nav class="icons" aria-label="Applications">
    {#each HOME_SECTIONS as s (s.id)}
      {@const Icon = ICONS[s.id]}
      <button class="icon" data-testid={`icon-${s.id}`} onclick={() => nav.open(s.id)}>
        <span class="icon__glyph"><Icon size={28} aria-hidden="true" /></span>
        <span class="icon__label">{s.label}</span>
      </button>
    {/each}
  </nav>

  <nav class="dock" aria-label="Dock">
    {#each DOCK_SECTIONS as s (s.id)}
      {@const Icon = ICONS[s.id]}
      <button class="icon" data-testid={`icon-${s.id}`} onclick={() => nav.open(s.id)}>
        <span class="icon__glyph"><Icon size={26} aria-hidden="true" /></span>
        <span class="icon__label">{s.label}</span>
      </button>
    {/each}
  </nav>
</main>

<style>
  .home { max-width: 520px; margin: 0 auto; padding: 16px; display: flex; flex-direction: column; gap: 14px; min-height: 100dvh; }
  /* The dock sits at the bottom whatever else is showing; it never takes the spare height itself. */
  .dock { margin-top: auto; }
  .brand { display: flex; justify-content: center; padding: 6px 0; }
  /* The logo stays Blackbox red in every theme. */
  .logo { color: var(--color-brand); letter-spacing: 0.22em; font-weight: 700; font-size: var(--text-lg); }
  .logo b { font-weight: 800; }
  .switch { display: grid; gap: 2px; font-size: var(--text-sm); }
  .switch select { background: var(--color-bg); color: var(--color-text); border: 1px solid var(--color-line); border-radius: 6px; padding: 8px; font: inherit; }
  .notice { margin: 0; display: flex; gap: 8px; align-items: center; justify-content: space-between; padding: 10px 12px; border: 1px solid var(--color-line); border-left: 4px solid var(--ok, #4f7a5a); border-radius: 8px; background: var(--color-panel); font-size: var(--text-sm); }
  .widget { background: var(--color-panel); border: 1px solid var(--color-line); border-radius: 8px; padding: 12px; display: grid; gap: 8px; }
  .widget__main { all: unset; box-sizing: border-box; display: flex; align-items: center; gap: 10px; cursor: pointer; }
  .who { display: grid; gap: 2px; min-width: 0; }
  .avatar { width: 48px; height: 48px; border-radius: 8px; object-fit: cover; border: 1px solid var(--color-line); flex: none; }
  div.widget__main { cursor: default; display: grid; gap: 2px; }
  .widget__main:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 2px; }
  .widget__row { display: flex; flex-wrap: wrap; gap: 6px; }
  .muted { color: var(--color-text-muted); font-size: var(--text-sm); }
  .chip, .primary { border: 1px solid var(--color-line); background: var(--color-panel-raised); border-radius: 999px; padding: 6px 12px; cursor: pointer; font-size: var(--text-sm); }
  .primary { background: var(--accent); border-color: var(--accent); color: var(--on-accent); border-radius: 6px; padding: 10px 16px; font-size: var(--text-base); }
  .icons { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; align-content: start; padding-top: 6px; }
  .dock { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; background: var(--color-panel); border: 1px solid var(--color-line); border-radius: 12px; padding: 10px; }
  .icon { all: unset; box-sizing: border-box; display: grid; justify-items: center; gap: 6px; padding: 8px 4px; border-radius: 10px; cursor: pointer; text-align: center; }
  .icon:hover { background: var(--color-panel-raised); }
  .icon:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 2px; }
  .icon__glyph { display: grid; place-items: center; width: 56px; height: 56px; border-radius: 14px; background: var(--color-panel-raised); border: 1px solid var(--color-line); color: var(--color-text); }
  .icon__label { font-size: var(--text-sm); line-height: 1.2; }
</style>
