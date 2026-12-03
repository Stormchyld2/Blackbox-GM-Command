<script lang="ts">
  /** Notes: a private notebook on this device, per profile, saved on every change, fully offline. See lib/notes.ts. */
  import { useOs } from "../lib/context";
  import {
    JOURNAL, addFolder, addNote, deleteFolder, deleteNote, duplicateNote, loadNotebook, noteTitle, parseMarkdown,
    saveNotebook, toggleCheck, visibleNotes, type Inline, type Notebook,
  } from "../lib/notes";

  const os = useOs();
  const scope = $derived(os.profile?.token ?? "device");
  let nb = $state<Notebook>({ version: 1, folders: [JOURNAL], notes: [] });
  let loadedScope = "";
  $effect(() => {
    if (scope !== loadedScope) { nb = loadNotebook(os.store, scope); loadedScope = scope; openId = ""; folder = null; }
  });

  let folder = $state<string | null>(null);
  let query = $state("");
  let openId = $state("");
  let preview = $state(false);
  let newFolder = $state("");
  let error = $state("");
  let confirmDelete = $state("");

  const list = $derived(visibleNotes(nb, { folder, query }));
  const open = $derived(nb.notes.find((n) => n.id === openId));
  const parsed = $derived(open ? parseMarkdown(open.body) : []);

  /** Every change writes straight away; if the device is full, say so. */
  function persist() {
    error = saveNotebook(os.store, scope, $state.snapshot(nb) as Notebook) ? "" : "This device could not save your notes. Free some space; what you just typed is not stored yet.";
  }
  function touch() { if (open) open.updated = Date.now(); persist(); }
  function create() {
    const n = addNote(nb, folder ?? "");
    openId = n.id; preview = false; persist();
  }
  function copy() { if (!open) return; const c = duplicateNote(nb, open.id); if (c) openId = c.id; persist(); }
  function remove(id: string) {
    if (confirmDelete !== id) { confirmDelete = id; return; }
    deleteNote(nb, id); confirmDelete = ""; if (openId === id) openId = ""; persist();
  }
  function makeFolder() {
    error = addFolder(nb, newFolder);
    if (!error) { folder = newFolder.trim(); newFolder = ""; persist(); }
  }
  function dropFolder() {
    if (folder === null) return;
    error = deleteFolder(nb, folder);
    if (!error) { folder = null; persist(); }
  }
  function tick(line: number) { if (open) { open.body = toggleCheck(open.body, line); touch(); } }
</script>

{#snippet rich(parts: Inline[])}{#each parts as p, i (i)}{#if p.bold}<strong>{p.text}</strong>{:else if p.italic}<em>{p.text}</em>{:else}{p.text}{/if}{/each}{/snippet}

<main class="notes" data-testid="notes-section">
  {#if error}<p class="err" role="alert" data-testid="notes-error">{error}</p>{/if}
  {#if !open}
    <div class="top">
      <button class="primary" data-testid="note-new" onclick={create}>New note</button>
      <label class="search">Search<input type="search" data-testid="note-search" bind:value={query} autocomplete="off" /></label>
    </div>
    <nav class="folders" aria-label="Folders">
      <button class="chip" aria-pressed={folder === null} data-testid="folder-all" onclick={() => (folder = null)}>All notes</button>
      {#each nb.folders as f (f)}<button class="chip" aria-pressed={folder === f} data-testid="folder-chip" onclick={() => (folder = f)}>{f}</button>{/each}
    </nav>
    <div class="folderbar">
      <input aria-label="New folder name" placeholder="New folder" data-testid="folder-name" bind:value={newFolder} onkeydown={(e) => e.key === "Enter" && makeFolder()} />
      <button class="chip" data-testid="folder-add" onclick={makeFolder}>Add folder</button>
      {#if folder !== null && folder !== JOURNAL}<button class="chip" data-testid="folder-delete" onclick={dropFolder}>Delete folder (keeps notes)</button>{/if}
    </div>
    {#if !list.length}
      <p class="muted" data-testid="notes-empty">{query ? "No notes match." : folder === JOURNAL ? "Your Session Journal is empty. Write up what happened after each session." : "No notes yet."}</p>
    {/if}
    <ul class="list">
      {#each list as n (n.id)}
        <li data-testid="note-item">
          <button class="row" onclick={() => { openId = n.id; preview = false; }}>
            <strong>{#if n.pinned}<span aria-label="Pinned">📌 </span>{/if}{noteTitle(n)}</strong>
            <span class="muted">{n.folder || "No folder"} · {new Date(n.updated).toLocaleDateString()}</span>
          </button>
        </li>
      {/each}
    </ul>
    <p class="muted">Notes are private to this device{os.profile ? ` and to the profile ${os.profile.name}` : ""}. They are not sent to your GM.</p>
  {:else}
    <div class="top">
      <button class="chip" data-testid="note-back" onclick={() => (openId = "")}>All notes</button>
      <button class="chip" aria-pressed={open.pinned} data-testid="note-pin" onclick={() => { open.pinned = !open.pinned; touch(); }}>{open.pinned ? "Unpin" : "Pin"}</button>
      <button class="chip" aria-pressed={preview} data-testid="note-preview" onclick={() => (preview = !preview)}>{preview ? "Edit" : "Preview"}</button>
      <button class="chip" data-testid="note-duplicate" onclick={copy}>Duplicate</button>
      <button class="chip" data-testid="note-delete" onclick={() => remove(open.id)}>{confirmDelete === open.id ? "Tap again to delete" : "Delete"}</button>
    </div>
    <label>Title<input data-testid="note-title" bind:value={open.title} oninput={touch} /></label>
    <label>Folder
      <select data-testid="note-folder" bind:value={open.folder} onchange={touch}>
        <option value="">No folder</option>
        {#each nb.folders as f (f)}<option value={f}>{f}</option>{/each}
      </select>
    </label>
    {#if preview}
      <article class="md" data-testid="note-rendered">
        {#each parsed as b, bi (bi)}
          {#if b.kind === "heading"}
            {#if b.level === 1}<h2>{@render rich(b.inline)}</h2>{:else if b.level === 2}<h3>{@render rich(b.inline)}</h3>{:else}<h4>{@render rich(b.inline)}</h4>{/if}
          {:else if b.kind === "para"}<p>{@render rich(b.inline)}</p>
          {:else if b.kind === "list"}
            {#if b.ordered}<ol>{#each b.items as it, ii (ii)}<li>{@render rich(it)}</li>{/each}</ol>{:else}<ul>{#each b.items as it, ii (ii)}<li>{@render rich(it)}</li>{/each}</ul>{/if}
          {:else if b.kind === "check"}
            <ul class="checks">{#each b.items as it (it.line)}<li><label><input type="checkbox" checked={it.done} data-testid="note-check" onchange={() => tick(it.line)} /> <span class:done={it.done}>{@render rich(it.inline)}</span></label></li>{/each}</ul>
          {:else}
            <div class="scroll"><table><thead><tr>{#each b.head as h, hi (hi)}<th>{@render rich(h)}</th>{/each}</tr></thead><tbody>{#each b.rows as r, ri (ri)}<tr>{#each r as c, ci (ci)}<td>{@render rich(c)}</td>{/each}</tr>{/each}</tbody></table></div>
          {/if}
        {/each}
        {#if !parsed.length}<p class="muted">Nothing written yet.</p>{/if}
      </article>
    {:else}
      <label>Note<textarea rows="14" data-testid="note-body" bind:value={open.body} oninput={touch} placeholder="# Heading, - list, - [ ] checklist, | table |"></textarea></label>
    {/if}
    <p class="muted">Saved on this device as you type.</p>
  {/if}
</main>

<style>
  .notes { max-width: 720px; margin: 0 auto; padding: 16px; display: grid; gap: 12px; align-content: start; }
  .top { display: flex; flex-wrap: wrap; gap: 8px; align-items: end; }
  .search { flex: 1 1 160px; }
  label { display: grid; gap: 2px; font-size: var(--text-sm); }
  input, select, textarea { background: var(--color-bg); color: var(--color-text); border: 1px solid var(--color-line); border-radius: 6px; padding: 8px; font: inherit; max-width: 100%; box-sizing: border-box; }
  textarea { resize: vertical; width: 100%; }
  .folders, .folderbar { display: flex; flex-wrap: wrap; gap: 6px; }
  .chip, .primary { border: 1px solid var(--color-line); background: var(--color-panel-raised); color: var(--color-text); border-radius: 6px; padding: 8px 12px; cursor: pointer; font: inherit; }
  .chip[aria-pressed="true"] { background: var(--color-panel); border-color: var(--accent-text); }
  .primary { background: var(--color-panel-raised); border-color: var(--accent-text); }
  .list { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
  .row { width: 100%; text-align: left; display: grid; gap: 2px; background: var(--color-panel); color: var(--color-text); border: 1px solid var(--color-line); border-radius: 6px; padding: 10px 12px; cursor: pointer; font: inherit; }
  .muted { color: var(--color-text-muted); font-size: var(--text-sm); margin: 0; }
  .err { margin: 0; padding: 10px 12px; border: 1px solid var(--color-line); border-left: 4px solid var(--color-danger, #b3433b); border-radius: 8px; background: var(--color-panel); }
  .md { background: var(--color-panel); border: 1px solid var(--color-line); border-radius: 8px; padding: 12px; overflow-wrap: anywhere; }
  .md :is(h2, h3, h4, p, ul, ol) { margin: 0 0 8px; }
  .checks { list-style: none; padding: 0; }
  .done { text-decoration: line-through; color: var(--color-text-muted); }
  .scroll { overflow-x: auto; }
  table { border-collapse: collapse; }
  th, td { border: 1px solid var(--color-line); padding: 4px 8px; text-align: left; }
</style>
