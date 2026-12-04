<script lang="ts">
  /**
   * Evidence: the player's own records, from a photo taken now or a file already on the phone. Private, offline, per
   * character. A capture is the player's own record and never counts as found or verified by the GM.
   */
  import { onDestroy } from "svelte";
  import { assetKey } from "../lib/assets";
  import { useOs } from "../lib/context";
  import {
    addEvidenceFolder, addRecord, checkFile, deleteEvidenceFolder, deleteRecord, evidenceTitle, isImage, loadEvidence,
    newEvidenceId, saveEvidence, visibleEvidence, type EvidenceBook, type EvidenceRecord,
  } from "../lib/evidence";

  const os = useOs();
  const scope = $derived(os.scope);
  let book = $state<EvidenceBook>({ version: 1, folders: [], records: [] });
  let loadedScope = "";
  $effect(() => {
    if (scope !== loadedScope) { book = loadEvidence(os.store, scope); loadedScope = scope; openId = ""; draft = null; folder = null; }
  });

  let folder = $state<string | null>(null);
  let query = $state("");
  let openId = $state("");
  let error = $state("");
  let newFolder = $state("");
  let confirmDelete = $state("");
  let noteText = $state("");
  /** A picked file waiting for a title and a folder: preview, then save or retake. */
  let draft = $state<{ file: File; source: "capture" | "import"; url: string; title: string; description: string; folder: string } | null>(null);
  let previews = $state<Record<string, string>>({});

  const shared = $derived(os.view?.evidence ?? []);
  let sharedUrls = $state<Record<string, string>>({});
  // Look for shared files now and again after each sync, since a file may have just arrived.
  $effect(() => { void os.filesTick; for (const e of shared) for (const a of e.assets) if (!sharedUrls[a.id]) void os.blobs.get(assetKey(a.id)).then((b) => { if (b) sharedUrls[a.id] = makeUrl(b); }).catch(() => {}); });
  const list = $derived(visibleEvidence(book, folder, query));
  const open = $derived(book.records.find((r) => r.id === openId));

  const urls = new Set<string>();
  function makeUrl(b: Blob) { const u = URL.createObjectURL(b); urls.add(u); return u; }
  onDestroy(() => { for (const u of urls) URL.revokeObjectURL(u); });

  function persist(): boolean {
    const ok = saveEvidence(os.store, scope, $state.snapshot(book) as EvidenceBook);
    if (!ok) error = "This device could not save your evidence list. Free some space; your last change is not stored yet.";
    return ok;
  }

  function pick(e: Event, source: "capture" | "import") {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    const bad = checkFile(file);
    if (bad) { error = bad; return; }
    error = "";
    if (draft) URL.revokeObjectURL(draft.url);
    draft = { file, source, url: makeUrl(file), title: "", description: "", folder: folder ?? "" };
  }
  function retake() { if (draft) URL.revokeObjectURL(draft.url); draft = null; }
  async function save() {
    if (!draft) return;
    const d = draft;
    const id = newEvidenceId();
    try { await os.blobs.put(id, d.file); } catch { error = "This device could not store the file. Free some space and try again."; return; }
    addRecord(book, { id, folder: d.folder, title: d.title, description: d.description, source: d.source, name: d.file.name, mime: d.file.type, size: d.file.size });
    if (!persist()) { try { await os.blobs.delete(id); } catch { /* nothing more to do */ } book.records = book.records.filter((r) => r.id !== id); return; }
    error = "";
    draft = null;
    openId = id;
    void show(id, d.file);
  }
  async function show(id: string, known?: Blob) {
    const rec = book.records.find((r) => r.id === id);
    if (!rec || previews[id]) return;
    try {
      const blob = known ?? (await os.blobs.get(id));
      if (blob) previews[id] = makeUrl(blob);
    } catch { /* the record still opens without a preview */ }
  }
  $effect(() => { if (open && isImage(open)) void show(open.id); });
  async function missing(r: EvidenceRecord) { try { return !(await os.blobs.get(r.id)); } catch { return true; } }
  let lost = $state(false);
  $effect(() => { const r = open; lost = false; if (r) void missing(r).then((m) => { if (r.id === openId) lost = m; }); });

  function touch() { persist(); }
  async function remove(id: string) {
    if (confirmDelete !== id) { confirmDelete = id; return; }
    try { await os.blobs.delete(id); } catch { /* the record goes either way */ }
    deleteRecord(book, id); confirmDelete = ""; openId = ""; persist();
  }
  function addNote() {
    if (!open || !noteText.trim()) return;
    open.notes.push(noteText.trim()); noteText = ""; touch();
  }
  function makeFolder() {
    error = addEvidenceFolder(book, newFolder);
    if (!error) { folder = newFolder.trim(); newFolder = ""; persist(); }
  }
  function dropFolder() { if (folder !== null) { deleteEvidenceFolder(book, folder); folder = null; persist(); } }
</script>

<main class="evidence" data-testid="evidence-section">
  {#if error}<p class="err" role="alert" data-testid="evidence-error">{error}</p>{/if}
  {#if draft}
    <section class="card" data-testid="evidence-draft">
      <h2>New evidence</h2>
      {#if draft.file.type.startsWith("image/")}<img class="preview" src={draft.url} alt="Preview of the picked file" />{:else}<p class="muted">{draft.file.name} ({Math.round(draft.file.size / 1024)} KB)</p>{/if}
      <label>Title (optional)<input data-testid="draft-title" bind:value={draft.title} /></label>
      <label>Description (optional)<textarea rows="3" data-testid="draft-description" bind:value={draft.description}></textarea></label>
      <label>Case
        <select data-testid="draft-folder" bind:value={draft.folder}><option value="">Unfiled</option>{#each book.folders as f (f)}<option value={f}>{f}</option>{/each}</select>
      </label>
      <div class="top">
        <button class="chip" data-testid="draft-retake" onclick={retake}>Retake or cancel</button>
        <button class="chip primary" data-testid="draft-save" onclick={save}>Save on this phone</button>
      </div>
    </section>
  {:else if !open}
    {#if os.profile}
      <section class="card" aria-label="From your GM" data-testid="gm-evidence">
        <h2>From your GM</h2>
        {#if os.view?.evidence === undefined}<p class="muted">The GM Command you are linked to does not share evidence yet.</p>
        {:else if !shared.length}<p class="muted" data-testid="gm-evidence-empty">Nothing shared with you yet.</p>{/if}
        {#each shared as e (e.id)}
          <article class="gm" data-testid="gm-evidence-item">
            <strong>{e.title || "Untitled"}</strong>
            {#if e.body}<p>{e.body}</p>{/if}
            {#each e.assets as a (a.id)}
              {#if sharedUrls[a.id]}
                {#if a.mime === "application/pdf"}<a href={sharedUrls[a.id]} target="_blank" rel="noopener">Open the PDF</a>{:else}<img class="preview" src={sharedUrls[a.id]} alt={e.title} data-testid="gm-evidence-image" />{/if}
              {:else}<p class="muted" data-testid="gm-evidence-pending">A file is waiting to download. It needs GM Command to be reachable.</p>{/if}
            {/each}
          </article>
        {/each}
        {#if (os.view?.clues ?? []).length}
          <h3>Clues</h3>
          {#each os.view?.clues ?? [] as c (c.id)}
            <article class="gm" data-testid="gm-clue">
              <strong>{c.title || "Clue"}</strong>
              {#if c.text}<p>{c.text}</p>{/if}
              {#if c.where}<p class="muted">Found: {c.where}</p>{/if}
            </article>
          {/each}
        {/if}
        <p class="muted">These are what your GM has shown your character. Your own records are below.</p>
      </section>
    {/if}
    <div class="top">
      <label class="chip primary pickbtn">Take a photo<input type="file" accept="image/*" capture="environment" data-testid="evidence-camera" onchange={(e) => pick(e, "capture")} /></label>
      <label class="chip pickbtn">Import a file<input type="file" data-testid="evidence-import" onchange={(e) => pick(e, "import")} /></label>
    </div>
    <p class="muted">If "Take a photo" opens your phone's file picker instead of the camera, choose the camera there, or take the photo first and use "Import a file".</p>
    <label>Search<input type="search" data-testid="evidence-search" bind:value={query} autocomplete="off" /></label>
    <nav class="folders" aria-label="Cases">
      <button class="chip" aria-pressed={folder === null} data-testid="evidence-all" onclick={() => (folder = null)}>All</button>
      <button class="chip" aria-pressed={folder === ""} onclick={() => (folder = "")}>Unfiled</button>
      {#each book.folders as f (f)}<button class="chip" aria-pressed={folder === f} data-testid="evidence-case" onclick={() => (folder = f)}>{f}</button>{/each}
    </nav>
    <div class="top">
      <input aria-label="New case name" placeholder="New case" data-testid="evidence-case-name" bind:value={newFolder} onkeydown={(e) => e.key === "Enter" && makeFolder()} />
      <button class="chip" data-testid="evidence-case-add" onclick={makeFolder}>Add case</button>
      {#if folder}<button class="chip" data-testid="evidence-case-delete" onclick={dropFolder}>Delete case (keeps records)</button>{/if}
    </div>
    {#if !list.length}<p class="muted" data-testid="evidence-empty">{book.records.length ? "Nothing matches." : "No evidence yet. Take a photo of a handout or note, or import a file."}</p>{/if}
    <ul class="list">
      {#each list as r (r.id)}
        <li data-testid="evidence-item"><button class="row" onclick={() => (openId = r.id)}><strong>{evidenceTitle(r)}</strong><span class="muted">{r.folder || "Unfiled"} · {r.source === "capture" ? "photo" : "file"} · {new Date(r.created).toLocaleDateString()}</span></button></li>
      {/each}
    </ul>
    <p class="muted">These are your own records, kept on this phone for this character. They are not sent to your GM, and a photo you take does not count as found or verified.</p>
  {:else}
    <div class="top">
      <button class="chip" data-testid="evidence-back" onclick={() => (openId = "")}>All evidence</button>
      <button class="chip" data-testid="evidence-delete" onclick={() => remove(open.id)}>{confirmDelete === open.id ? "Tap again to delete" : "Delete"}</button>
    </div>
    {#if lost}<p class="err" data-testid="evidence-lost">The file for this record is not on this phone any more. The notes are kept.</p>
    {:else if isImage(open) && previews[open.id]}<img class="preview" src={previews[open.id]} alt={evidenceTitle(open)} data-testid="evidence-image" />
    {:else if !isImage(open)}<p class="muted">{open.name} ({Math.round(open.size / 1024)} KB)</p>{/if}
    <label>Title<input data-testid="evidence-title" bind:value={open.title} oninput={touch} /></label>
    <label>Description<textarea rows="3" data-testid="evidence-description" bind:value={open.description} oninput={touch}></textarea></label>
    <label>Case
      <select data-testid="evidence-folder" bind:value={open.folder} onchange={touch}><option value="">Unfiled</option>{#each book.folders as f (f)}<option value={f}>{f}</option>{/each}</select>
    </label>
    <section aria-label="Annotations">
      <h3>Your annotations</h3>
      <ul class="plain">{#each open.notes as n, i (i)}<li data-testid="evidence-note">{n}</li>{/each}</ul>
      <div class="top"><input aria-label="New annotation" data-testid="evidence-note-text" bind:value={noteText} onkeydown={(e) => e.key === "Enter" && addNote()} /><button class="chip" data-testid="evidence-note-add" onclick={addNote}>Add</button></div>
    </section>
    <p class="muted">Saved on this phone as you type. This record is private to this character.</p>
  {/if}
</main>

<style>
  .evidence { max-width: 720px; margin: 0 auto; padding: 16px; display: grid; gap: 12px; align-content: start; }
  h2, h3 { margin: 0; font-size: var(--text-base); }
  .top, .folders { display: flex; flex-wrap: wrap; gap: 8px; align-items: end; }
  label { display: grid; gap: 2px; font-size: var(--text-sm); }
  input, select, textarea { background: var(--color-bg); color: var(--color-text); border: 1px solid var(--color-line); border-radius: 6px; padding: 8px; font: inherit; max-width: 100%; box-sizing: border-box; }
  textarea { resize: vertical; width: 100%; }
  .chip { border: 1px solid var(--color-line); background: var(--color-panel-raised); color: var(--color-text); border-radius: 6px; padding: 8px 12px; cursor: pointer; font: inherit; }
  .chip[aria-pressed="true"], .primary { border-color: var(--accent-text); }
  .pickbtn { display: inline-block; position: relative; overflow: hidden; }
  .pickbtn input { position: absolute; inset: 0; opacity: 0; cursor: pointer; width: 100%; }
  .card { background: var(--color-panel); border: 1px solid var(--color-line); border-radius: 8px; padding: 12px; display: grid; gap: 8px; }
  .gm { display: grid; gap: 6px; padding-top: 8px; border-top: 1px solid var(--color-line); }
  .gm p { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
  .preview { max-width: 100%; max-height: 50dvh; object-fit: contain; border-radius: 6px; background: var(--color-bg); }
  .list, .plain { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
  .row { width: 100%; text-align: left; display: grid; gap: 2px; background: var(--color-panel); color: var(--color-text); border: 1px solid var(--color-line); border-radius: 6px; padding: 10px 12px; cursor: pointer; font: inherit; }
  .muted { color: var(--color-text-muted); font-size: var(--text-sm); margin: 0; }
  .err { margin: 0; padding: 10px 12px; border: 1px solid var(--color-line); border-left: 4px solid var(--color-danger, #b3433b); border-radius: 8px; background: var(--color-panel); }
</style>
