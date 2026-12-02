<script lang="ts">
  import { BookOpen, Camera, FileText, Hammer, LayoutDashboard, NotebookPen, Settings } from "lucide-svelte";
  import { nav, type Screen } from "../lib/nav.svelte";

  const ITEMS: { id: Screen; label: string; icon: typeof LayoutDashboard }[] = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "library", label: "Library", icon: BookOpen },
    { id: "builder", label: "Builder", icon: Hammer },
    { id: "sheet", label: "Character Sheet", icon: FileText },
    { id: "notes", label: "Notes", icon: NotebookPen },
    { id: "studio", label: "Portrait Studio", icon: Camera },
    { id: "settings", label: "Settings", icon: Settings },
  ];
</script>

<nav class="rail no-print" aria-label="Main">
  {#each ITEMS as it (it.id)}
    {@const Icon = it.icon}
    <button type="button" class="rail__item" aria-current={nav.screen === it.id || (it.id === "sheet" && nav.screen === "editor") ? "page" : undefined} data-testid="nav-{it.id}" onclick={() => nav.go(it.id)}>
      <Icon size={18} aria-hidden="true" /> <span>{it.label}</span>
    </button>
  {/each}
</nav>

<style>
  .rail { display: grid; gap: 4px; align-content: start; padding: var(--space-3) var(--space-2); border-right: 1px solid var(--rule); background: var(--paper); min-width: 180px; }
  .rail__item { display: flex; align-items: center; gap: 10px; text-align: left; padding: 10px 12px; border: 1px solid transparent; border-radius: var(--radius-m, 8px); background: transparent; color: var(--ink); font: inherit; cursor: pointer; }
  .rail__item:hover { background: var(--paper-raised); }
  .rail__item[aria-current="page"] { background: var(--accent); color: #fff; font-weight: 700; }
  @media (max-width: 800px) {
    .rail { grid-auto-flow: column; overflow-x: auto; border-right: 0; border-bottom: 1px solid var(--rule); min-width: 0; }
    .rail__item span { display: none; }
  }
</style>
