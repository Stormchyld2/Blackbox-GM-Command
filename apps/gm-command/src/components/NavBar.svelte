<script lang="ts">
  /** Left navigation of the main program. */
  import { ShoppingCart, Landmark, ClipboardList, LayoutDashboard, FileText, Map as MapIcon, Settings, UserPlus, Users } from "lucide-svelte";
  import emblem from "../assets/bp-emblem-128.png";
  import { nav, type View } from "../lib/nav.svelte";
  import { ui } from "../lib/ui.svelte";

  const items: { view: View; label: string; Icon: typeof ClipboardList }[] = [
    { view: "campaign", label: "Campaign", Icon: ClipboardList },
    { view: "maps", label: "Maps", Icon: MapIcon },
    { view: "finance", label: "Finance", Icon: Landmark },
    { view: "market", label: "Marketplace", Icon: ShoppingCart },
    { view: "characters", label: "Characters", Icon: Users },
    { view: "creator", label: "Character Creator", Icon: UserPlus },
    { view: "forms", label: "Printable forms", Icon: FileText },
    { view: "gm-screen", label: "GM Screen", Icon: LayoutDashboard },
  ];
</script>

<nav class="nav" aria-label="Main">
  <div class="nav__brand">
    <img src={emblem} alt="" width="34" height="34" />
    <span>GM Command</span>
  </div>
  <ul>
    {#each items as { view, label, Icon } (view)}
      <li>
        <button
          type="button"
          class="nav__item"
          aria-current={nav.view === view ? "page" : undefined}
          data-testid="nav-{view}"
          onclick={() => nav.go(view)}
        >
          <Icon size={18} aria-hidden="true" />
          <span>{label}</span>
        </button>
      </li>
    {/each}
  </ul>
  <div class="nav__foot">
    <button type="button" class="nav__item" data-testid="nav-settings" onclick={() => ui.openSettings()}>
      <Settings size={18} aria-hidden="true" />
      <span>Settings</span>
    </button>
  </div>
</nav>

<style>
  .nav {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    width: 190px;
    padding: var(--space-3) var(--space-2);
    border-right: 1px solid var(--color-line);
    background: var(--color-panel);
  }
  .nav__brand {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 0 var(--space-2) var(--space-2);
    border-bottom: 1px solid var(--color-line);
    font-size: var(--text-sm);
    font-weight: 800;
    letter-spacing: 0.14em;
    text-transform: uppercase;
  }
  ul {
    display: grid;
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .nav__foot {
    margin-top: auto;
  }
  .nav__item {
    display: flex;
    width: 100%;
    align-items: center;
    gap: 10px;
    padding: 9px var(--space-2);
    border: 1px solid transparent;
    border-radius: var(--radius-s);
    background: transparent;
    color: var(--color-text);
    font-size: var(--text-base);
    font-weight: 600;
    text-align: left;
    cursor: pointer;
  }
  .nav__item:hover {
    background: var(--color-panel-raised);
  }
  .nav__item[aria-current="page"] {
    border-color: var(--accent);
    background: var(--accent-soft);
  }
  @media (max-width: 900px) {
    .nav {
      width: 56px;
      align-items: center;
    }
    .nav span {
      display: none;
    }
  }
</style>
