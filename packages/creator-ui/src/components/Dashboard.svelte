<script lang="ts">
  /**
   * The landing screen: every saved character as a card or a row, filters for player characters and NPCs,
   * search, sort, and a panel for the selected one (open, edit, duplicate, export, delete).
   * With no characters it shows one large button to start the first.
   */
  import { Copy, Download, FileText, LayoutGrid, List, Pencil, Plus, Search, Trash2, Users } from "lucide-svelte";
  import { SETTING_NAMES } from "@blackbox/engines";
  import type { Character } from "@blackbox/sheet-ui";
  import { characterFile, characterFileName, saveWithPicker } from "../lib/files";
  import { characters, newCharacter } from "../lib/creator.svelte";
  import { settings } from "../lib/settings.svelte";
  import { nav } from "../lib/nav.svelte";
  import { sheetModel } from "./sheet/model";
  import PortraitFrame from "./PortraitFrame.svelte";

  type Filter = "all" | "pc" | "npc";
  type Sort = "name-asc" | "name-desc" | "recent" | "occupation";

  let filter = $state<Filter>("all");
  let sort = $state<Sort>("name-asc");
  let query = $state("");
  let mode = $state<"grid" | "list">(settings.dashboardView);
  let pendingDelete = $state("");
  let notice = $state("");

  const isNpc = (c: Character) => c.origin === "npc";
  const ORIGIN: Record<Character["origin"], string> = { pc: "Player character", pregen: "Pregenerated", npc: "NPC" };
  const counts = $derived({ all: characters.list.length, pc: characters.list.filter((c) => !isNpc(c)).length, npc: characters.list.filter(isNpc).length });
  const shown = $derived.by(() => {
    const q = query.trim().toLowerCase();
    const list = characters.list.filter((c) => (filter === "all" || (filter === "npc") === isNpc(c)) && (!q || `${c.name} ${c.occupation} ${c.player}`.toLowerCase().includes(q)));
    const by: Record<Sort, (a: Character, b: Character) => number> = {
      "name-asc": (a, b) => (a.name || "~").localeCompare(b.name || "~"),
      "name-desc": (a, b) => (b.name || "").localeCompare(a.name || ""),
      recent: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
      occupation: (a, b) => a.occupation.localeCompare(b.occupation),
    };
    return [...list].sort(by[sort]);
  });
  const selected = $derived(characters.selected);
  const level = (c: Character) => sheetModel(c).experienceLabel;
  const label = (c: Character) => c.name.trim() || "Unnamed";

  function pick(c: Character) {
    characters.selectedId = c.id;
    pendingDelete = "";
  }
  function open(c: Character) {
    pick(c);
    nav.go("sheet");
  }
  function edit(c: Character) {
    pick(c);
    nav.go("editor");
  }
  function duplicate(c: Character) {
    // The copy gets its own id and a fresh history; everything else is carried over.
    const { id: _id, history: _h, version: _v, updatedAt: _u, ...rest } = $state.snapshot(c) as Character;
    characters.add({ ...rest, name: `${c.name.trim() || "Character"} (copy)` });
    notice = `Copied ${label(c)}.`;
  }
  async function exportOne(c: Character) {
    const r = await saveWithPicker(characterFileName(c), characterFile(c));
    notice = r === "cancelled" ? "" : `Saved ${label(c)}.`;
  }
  function remove(c: Character) {
    if (pendingDelete !== c.id) { pendingDelete = c.id; return; }
    characters.remove(c.id);
    pendingDelete = "";
    notice = `Deleted ${label(c)}.`;
  }
</script>

{#if characters.list.length === 0}
  <main class="empty" data-testid="dashboard-empty">
    <Users size={48} aria-hidden="true" />
    <h2>No characters yet</h2>
    <p>Make a player character, or load a pregenerated one or a Quick NPC from the bar above.</p>
    <button type="button" class="primary big" data-testid="start" onclick={newCharacter}><Plus size={22} aria-hidden="true" /> Start a new character</button>
  </main>
{:else}
  <main class="dash" data-testid="dashboard">
    <header class="dash__head">
      <div>
        <h2><Users size={26} aria-hidden="true" /> Character Dashboard</h2>
        <p class="hint">Manage your player characters and NPCs, create new ones, and open existing sheets.</p>
      </div>
      <button type="button" class="primary" data-testid="dash-new" onclick={newCharacter}><Plus size={16} aria-hidden="true" /> New character</button>
    </header>

    <div class="tools">
      <div class="tabs" role="tablist" aria-label="Show">
        <button type="button" role="tab" aria-selected={filter === "all"} data-testid="filter-all" onclick={() => (filter = "all")}>All characters ({counts.all})</button>
        <button type="button" role="tab" aria-selected={filter === "pc"} data-testid="filter-pc" onclick={() => (filter = "pc")}>Player characters ({counts.pc})</button>
        <button type="button" role="tab" aria-selected={filter === "npc"} data-testid="filter-npc" onclick={() => (filter = "npc")}>NPCs ({counts.npc})</button>
      </div>
      <label class="search"><Search size={16} aria-hidden="true" /><input type="search" placeholder="Search characters…" aria-label="Search characters" data-testid="dash-search" bind:value={query} /></label>
      <select aria-label="Sort" data-testid="dash-sort" bind:value={sort}>
        <option value="name-asc">Sort: Name (A–Z)</option>
        <option value="name-desc">Sort: Name (Z–A)</option>
        <option value="recent">Sort: Recently changed</option>
        <option value="occupation">Sort: Occupation</option>
      </select>
      <span class="view" role="group" aria-label="View">
        <button type="button" aria-pressed={mode === "grid"} aria-label="Grid view" data-testid="view-grid" onclick={() => (mode = "grid")}><LayoutGrid size={18} /></button>
        <button type="button" aria-pressed={mode === "list"} aria-label="List view" data-testid="view-list" onclick={() => (mode = "list")}><List size={18} /></button>
      </span>
    </div>
    {#if notice}<p class="notice" role="status" data-testid="dash-notice">{notice}</p>{/if}

    <div class="body">
      {#if shown.length === 0}
        <p class="hint" data-testid="dash-none">No characters match.</p>
      {:else}
        <ul class="cards" class:list={mode === "list"} data-testid="dash-cards">
          {#each shown as c (c.id)}
            <li class="card" class:on={selected?.id === c.id} data-testid="card-{c.id}">
              <button type="button" class="card__pick" aria-label="Select {label(c)}" aria-pressed={selected?.id === c.id} onclick={() => pick(c)}>
                {#if c.portrait}<img class="thumb" src={c.portrait} alt="" />{:else}<span class="thumb thumb--empty" aria-hidden="true"></span>{/if}
                <span class="card__text">
                  <strong>{label(c)}</strong>
                  <span class="occ">{c.occupation || "No occupation yet"}</span>
                  <span class="meta">{ORIGIN[c.origin]}</span>
                  <span class="meta">{SETTING_NAMES[c.setting]} · Level {level(c)}</span>
                </span>
              </button>
              <span class="card__actions">
                <button type="button" class="primary" data-testid="open-{c.id}" onclick={() => open(c)}><FileText size={15} aria-hidden="true" /> Open</button>
                <button type="button" class="plain" data-testid="edit-{c.id}" onclick={() => edit(c)}><Pencil size={15} aria-hidden="true" /> Edit</button>
                <button type="button" class="plain icon" aria-label="Duplicate {label(c)}" data-testid="dup-{c.id}" onclick={() => duplicate(c)}><Copy size={15} /></button>
                <button type="button" class="plain icon" aria-label="Delete {label(c)}" data-testid="del-{c.id}" onclick={() => remove(c)}><Trash2 size={15} /></button>
              </span>
              {#if pendingDelete === c.id}<p class="confirm" data-testid="confirm-{c.id}">Delete {label(c)}? Click the bin again to confirm.</p>{/if}
            </li>
          {/each}
        </ul>
      {/if}

      {#if selected}
        <aside class="panel" aria-label="Selected character" data-testid="dash-selected">
          <h3>Selected character</h3>
          <div class="panel__top">
            <PortraitFrame src={selected.portrait} width="84px" />
            <div>
              <strong>{label(selected)}</strong>
              <div class="meta">{ORIGIN[selected.origin]}</div>
              <div class="occ">{selected.occupation || "No occupation yet"}</div>
            </div>
          </div>
          <dl>
            <dt>Era</dt><dd>{SETTING_NAMES[selected.setting]}</dd>
            <dt>Level</dt><dd>{level(selected)}</dd>
            <dt>Resources</dt><dd>{selected.tier}</dd>
            <dt>Status</dt><dd>{selected.playStarted ? "In play" : "Being built"}</dd>
            <dt>Changed</dt><dd>{selected.updatedAt.slice(0, 10)}</dd>
          </dl>
          <button type="button" class="primary" data-testid="panel-open" onclick={() => open(selected)}><FileText size={16} aria-hidden="true" /> Open character sheet</button>
          <button type="button" class="plain" data-testid="panel-edit" onclick={() => edit(selected)}><Pencil size={16} aria-hidden="true" /> Edit character</button>
          <button type="button" class="plain" data-testid="panel-dup" onclick={() => duplicate(selected)}><Copy size={16} aria-hidden="true" /> Duplicate</button>
          <button type="button" class="plain" data-testid="panel-export" onclick={() => exportOne(selected)}><Download size={16} aria-hidden="true" /> Export character file</button>
          <button type="button" class="plain" data-testid="panel-delete" onclick={() => remove(selected)}><Trash2 size={16} aria-hidden="true" /> {pendingDelete === selected.id ? "Click again to delete" : "Delete"}</button>
        </aside>
      {/if}
    </div>
    <footer class="status" data-testid="dash-status">Characters: {counts.all} | Player characters: {counts.pc} | NPCs: {counts.npc}</footer>
  </main>
{/if}

<style>
  .empty { display: grid; justify-items: center; align-content: center; gap: var(--space-3); text-align: center; padding: 64px var(--space-4); color: var(--ink-muted); min-height: 50vh; }
  .empty h2 { margin: 0; color: var(--ink); }
  .empty p { margin: 0; max-width: 420px; }
  .big { display: inline-flex; align-items: center; gap: 10px; padding: 16px 28px; font-size: 1.15rem; }
  .dash { display: grid; gap: var(--space-3); padding: var(--space-4); }
  .dash__head { display: flex; justify-content: space-between; align-items: center; gap: var(--space-3); flex-wrap: wrap; }
  .dash__head h2 { margin: 0; display: flex; align-items: center; gap: 10px; }
  .hint { margin: 2px 0 0; color: var(--ink-muted); font-size: var(--text-sm); }
  .tools { display: flex; gap: var(--space-2); align-items: center; flex-wrap: wrap; }
  .tabs { display: inline-flex; gap: 6px; flex-wrap: wrap; }
  .tabs button, .view button { padding: 8px 14px; border: 1px solid var(--rule); border-radius: var(--radius-m, 8px); background: transparent; color: var(--ink); font: inherit; cursor: pointer; }
  .tabs button[aria-selected="true"], .view button[aria-pressed="true"] { background: var(--accent); border-color: var(--accent); color: #fff; }
  .search { flex: 1; min-width: 200px; display: flex; align-items: center; gap: 8px; padding: 0 10px; border: 1px solid var(--rule); border-radius: var(--radius-m, 8px); background: var(--paper); }
  .search input { flex: 1; border: 0; background: transparent; color: var(--ink); font: inherit; padding: 8px 0; outline: none; }
  select { padding: 8px; font: inherit; border: 1px solid var(--rule); border-radius: var(--radius-m, 8px); background: var(--paper); color: var(--ink); }
  .view { display: inline-flex; gap: 4px; }
  .notice { margin: 0; color: var(--ok); font-size: var(--text-sm); }
  .body { display: grid; grid-template-columns: minmax(0, 1fr) 280px; gap: var(--space-3); align-items: start; }
  .cards { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: var(--space-3); }
  .cards.list { grid-template-columns: 1fr; gap: 6px; }
  .card { display: grid; gap: 8px; padding: 12px; border: 1px solid var(--rule); border-radius: var(--radius-l, 12px); background: var(--paper-raised); box-shadow: var(--shadow-card, none); }
  .card.on { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent); }
  .list .card { grid-template-columns: minmax(0, 1fr) auto; align-items: center; }
  .card__pick { display: flex; gap: 12px; text-align: left; padding: 0; border: 0; background: transparent; color: inherit; font: inherit; cursor: pointer; min-width: 0; }
  .thumb { width: 76px; height: 96px; object-fit: cover; border-radius: var(--radius-m, 8px); border: 1px solid var(--rule); background: var(--paper); flex: none; }
  .list .thumb { width: 44px; height: 56px; }
  .thumb--empty { display: block; }
  .card__text { display: grid; gap: 2px; align-content: start; min-width: 0; }
  .occ { color: var(--accent-text); font-weight: 600; }
  .meta { color: var(--ink-muted); font-size: var(--text-sm); }
  .card__actions { display: flex; gap: 6px; flex-wrap: wrap; }
  .card__actions .icon { padding: 6px 9px; }
  .confirm { grid-column: 1 / -1; margin: 0; color: var(--accent-text); font-size: var(--text-sm); }
  .panel { display: grid; gap: 8px; padding: 14px; border: 1px solid var(--rule); border-radius: var(--radius-l, 12px); background: var(--paper-raised); position: sticky; top: 8px; }
  .panel h3 { margin: 0; font-size: var(--text-sm); text-transform: uppercase; letter-spacing: 0.1em; color: var(--ink-muted); }
  .panel__top { display: flex; gap: 12px; align-items: flex-start; }
  dl { display: grid; grid-template-columns: auto 1fr; gap: 4px 12px; margin: 0; font-size: var(--text-sm); }
  dt { color: var(--ink-muted); }
  dd { margin: 0; text-align: right; }
  .status { color: var(--ink-muted); font-size: var(--text-sm); border-top: 1px solid var(--rule); padding-top: 8px; }
  @media (max-width: 900px) { .body { grid-template-columns: 1fr; } .panel { position: static; } }
</style>
