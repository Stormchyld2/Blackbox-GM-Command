<script lang="ts">
  /**
   * Mailbox: Inbox, Sent, Outbox, Drafts and Archive for this character. Messages are GM Command's record and are read
   * offline from the last confirmed copy. Writing works offline too: a message waits in the Outbox with a stable id and
   * goes out when GM Command is reachable. Attachments, and any era-specific delivery limits, are not part of this block.
   */
  import { onDestroy } from "svelte";
  import { assetKey } from "../lib/assets";
  import { MAX_ATTACHMENTS, prepareAttachments, type OutgoingPicture } from "../lib/attachments";
  import { useOs } from "../lib/context";
  import { addMapFromBlob } from "../lib/maps";
  import { nav } from "../lib/nav.svelte";
  import {
    FOLDERS, archive, deleteDraft, folderRows, forwardDraft, loadMailState, markRead, newDraft, outbox, removeFromView, replyDraft, rows, saveDraft, saveMailState,
    unreadCount, type Draft, type Folder, type MailState, type Row,
  } from "../lib/mailbox";

  const os = useOs();
  const scope = $derived(os.scope);
  let st = $state<MailState>({ version: 1, read: [], archived: [], removed: [], drafts: [] });
  let loadedScope = "";
  $effect(() => { if (scope !== loadedScope) { st = loadMailState(os.store, scope); loadedScope = scope; openId = ""; draft = null; } });

  let folder = $state<Folder>("inbox");
  let query = $state("");
  let openId = $state("");
  let draft = $state<Draft | null>(null);
  let error = $state("");
  let confirmRemove = $state("");
  let pictures = $state<OutgoingPicture[]>([]);
  let attachError = $state("");
  let urls = $state<Record<string, string>>({});
  const made = new Set<string>();
  onDestroy(() => { for (const u of made) URL.revokeObjectURL(u); });
  // Attachments the GM host granted arrive after a sync; look for each file again whenever a download finishes.
  $effect(() => {
    void os.filesTick;
    for (const a of open?.attachments ?? []) if (open?.requestId === "" && !urls[a.id]) void os.blobs.get(assetKey(a.id)).then((b) => { if (b) { const u = URL.createObjectURL(b); made.add(u); urls[a.id] = u; } }).catch(() => {});
  });
  async function pickPictures(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const files = [...(input.files ?? [])];
    input.value = "";
    if (!files.length) return;
    attachError = "";
    if (pictures.length + files.length > MAX_ATTACHMENTS) { attachError = `A message carries at most ${MAX_ATTACHMENTS} pictures.`; return; }
    const r = await prepareAttachments([...pictures.map((p) => new File([Uint8Array.from(atob(p.data), (c) => c.charCodeAt(0))], p.name, { type: p.mime })), ...files]);
    if ("error" in r) { attachError = r.error; return; }
    pictures = r.items;
  }
  let mapNote = $state("");
  async function addToMaps(a: { id: string }, name: string) {
    mapNote = "";
    const blob = await os.blobs.get(assetKey(a.id)).catch(() => undefined);
    if (!blob) { mapNote = "The picture is still downloading."; return; }
    const r = await addMapFromBlob(os.store, scope, os.blobs, blob, name.replace(/^Map:\s*/i, ""));
    mapNote = "error" in r ? r.error : "Added to your maps.";
  }
  function save(a: { id: string; name: string }) {
    const u = urls[a.id];
    if (!u) return;
    const link = document.createElement("a");
    link.href = u; link.download = a.name || "picture"; link.click();
  }

  const recipients = $derived([{ id: "gm", name: "GM" }, { id: "party", name: "The whole party" }, ...(os.view?.mailTo ?? [])]);
  const names = $derived(Object.fromEntries(recipients.map((r) => [r.id, r.name])));
  const all = $derived(rows(os.view?.mail ?? [], st));
  const out = $derived(outbox(os.submissions, os.view?.mail ?? [], names, os.character?.name ?? ""));
  const list = $derived(folder === "drafts" ? [] : folderRows(all, out, st, folder, query));
  const drafts = $derived(st.drafts.filter((d) => !query.trim() || [d.subject, d.body].some((t) => t.toLowerCase().includes(query.trim().toLowerCase()))));
  const open = $derived([...all, ...out].find((r) => r.id === openId));
  const unread = $derived(unreadCount(all, st));
  const count = (f: Folder) => (f === "inbox" ? unread : f === "outbox" ? out.filter((r) => r.state !== "rejected").length : f === "drafts" ? st.drafts.length : 0);

  function persist(next: MailState) {
    st = next;
    error = saveMailState(os.store, scope, $state.snapshot(next) as MailState) ? "" : "This device could not save your mailbox changes. Free some space.";
  }
  function show(r: Row) { openId = r.id; error = ""; mapNote = ""; if (r.unread) persist(markRead(st, r.id)); }
  function compose(init: Partial<Draft> = {}) { pictures = []; attachError = ""; draft = newDraft(init); openId = ""; error = ""; }
  function edit(d: Draft) { pictures = []; attachError = ""; draft = { ...d }; openId = ""; error = ""; }
  const body = (r: Row) => r.body;
  function keepDraft() { if (!draft) return; if (draft.subject.trim() || draft.body.trim()) persist(saveDraft(st, { ...draft, updated: Date.now() })); draft = null; folder = "drafts"; }
  function send() {
    if (!draft) return;
    error = os.sendMail({ to: draft.to, subject: draft.subject, body: draft.body, replyTo: draft.replyTo, attachments: pictures });
    if (error) return;
    persist(deleteDraft(st, draft.id));
    draft = null; pictures = []; folder = "outbox";
  }
  function remove(id: string) {
    if (confirmRemove !== id) { confirmRemove = id; return; }
    confirmRemove = ""; persist(removeFromView(st, id)); if (openId === id) openId = "";
  }
  function backToDrafts(r: Row) {
    os.dropRequest(r.requestId);
    persist(saveDraft(st, newDraft({ to: r.toId, subject: r.subject, body: r.body, replyTo: r.replyTo })));
    openId = ""; folder = "drafts";
  }
  const stateText = (r: Row) => r.state === "queued" ? "Waiting to reach GM Command" : r.state === "sent" ? "Sent: waiting for GM Command to confirm" : r.state === "held" ? "Waiting for your GM to release it" : r.state === "rejected" ? r.note : "";
</script>

<main class="mail" data-testid="mailbox-section">
  {#if !os.profile}
    <section class="card" data-testid="mail-unlinked">
      <h2>Mailbox</h2>
      <p>Messages go through your GM. Link this character to GM Command to send and receive.</p>
      <button class="primary" data-testid="mail-link" onclick={() => nav.open("settings", "add-profile")}>Link to GM Command</button>
    </section>
  {:else if os.view && os.view.mail === undefined}
    <section class="card" data-testid="mail-old">
      <h2>Mailbox</h2>
      <p>The GM Command you are linked to does not carry messages yet. Update GM Command to use the Mailbox.</p>
    </section>
  {:else}
    {#if error}<p class="error" role="alert" data-testid="mail-error">{error}</p>{/if}
    {#if draft}
      <article class="card" data-testid="mail-composer">
        <h2>{draft.replyTo ? "Reply" : "New message"}</h2>
        <label>To
          <select data-testid="mail-to" bind:value={draft.to}>
            <option value="">Choose…</option>
            {#each recipients as r (r.id)}<option value={r.id}>{r.name}</option>{/each}
          </select>
        </label>
        <label>Subject<input data-testid="mail-subject" bind:value={draft.subject} maxlength="120" /></label>
        <label>Message<textarea rows="8" data-testid="mail-body" bind:value={draft.body} maxlength="4000"></textarea></label>
        <label>Pictures (up to {MAX_ATTACHMENTS}; shrunk to fit)<input type="file" accept="image/*" multiple data-testid="mail-pictures" onchange={pickPictures} /></label>
        {#if attachError}<p class="error" role="alert" data-testid="mail-attach-error">{attachError}</p>{/if}
        {#each pictures as p, i (i)}
          <p class="muted" data-testid="mail-picture">{p.name} · {Math.round(p.size / 1024)} KB <button class="chip" data-testid="mail-picture-remove" onclick={() => (pictures = pictures.filter((_, j) => j !== i))}>Remove</button></p>
        {/each}
        {#if pictures.length}<p class="muted">Pictures are not kept in drafts.</p>{/if}
        <div class="tabs">
          <button class="primary" data-testid="mail-send" onclick={send}>Send</button>
          <button class="chip" data-testid="mail-save-draft" onclick={keepDraft}>Save as draft</button>
          <button class="chip" data-testid="mail-discard" onclick={() => { if (draft) persist(deleteDraft(st, draft.id)); draft = null; }}>Discard</button>
        </div>
        {#if os.link !== "connected"}<p class="muted">You are offline. Sending keeps it in your Outbox until GM Command is reachable.</p>{/if}
      </article>
    {:else if open}
      <button class="chip" data-testid="mail-back" onclick={() => { openId = ""; confirmRemove = ""; }}>Back</button>
      <article class="card" data-testid="mail-detail">
        <h2>{open.subject || "(no subject)"}</h2>
        <p class="muted">{open.direction === "in" ? `From ${open.from}` : `To ${open.to}`}{open.day ? ` · day ${open.day}` : ""}</p>
        {#if stateText(open)}<p class="status" data-testid="mail-state">{stateText(open)}</p>{/if}
        <p class="text" data-testid="mail-text">{body(open)}</p>
        {#if mapNote}<p class="muted" role="status" data-testid="mail-map-note">{mapNote}</p>{/if}
        {#each open.attachments as a (a.id)}
          <figure data-testid="mail-attachment">
            {#if open.requestId !== ""}
              <figcaption>{a.name} ({Math.round(a.size / 1024)} KB)</figcaption>
            {:else if urls[a.id]}
              <img src={urls[a.id]} alt={a.name} />
              <figcaption>{a.name} <button class="chip" data-testid="mail-attachment-save" onclick={() => save(a)}>Save to phone</button> <button class="chip" data-testid="mail-attachment-map" onclick={() => addToMaps(a, open.subject)}>Add to my maps</button></figcaption>
            {:else}
              <figcaption data-testid="mail-attachment-pending">{a.name}: still downloading. Connect to GM Command to finish.</figcaption>
            {/if}
          </figure>
        {/each}
        <div class="tabs">
          {#if open.state === "rejected"}
            <button class="primary" data-testid="mail-edit-rejected" onclick={() => backToDrafts(open)}>Edit and try again</button>
          {:else if open.requestId === ""}
            {#if open.direction === "in" && open.kind !== "system"}<button class="primary" data-testid="mail-reply" onclick={() => compose(replyDraft(open))}>Reply</button>{/if}
            <button class="chip" data-testid="mail-forward" onclick={() => compose(forwardDraft(open))}>Forward</button>
            <button class="chip" data-testid="mail-archive" onclick={() => { persist(archive(st, open.id, !st.archived.includes(open.id))); openId = ""; }}>{st.archived.includes(open.id) ? "Move to Inbox" : "Archive"}</button>
          {/if}
          <button class="chip" data-testid="mail-remove" onclick={() => remove(open.id)}>{confirmRemove === open.id ? "Tap again to remove from this phone" : "Remove"}</button>
        </div>
        {#if open.requestId === ""}<p class="muted">Removing hides it on this phone. It does not recall a message you already sent.</p>{/if}
      </article>
    {:else}
      <div class="top">
        <button class="primary" data-testid="mail-new" onclick={() => compose()}>New message</button>
        <label class="search">Search<input type="search" data-testid="mail-search" bind:value={query} autocomplete="off" /></label>
      </div>
      <nav class="tabs" aria-label="Folders">
        {#each FOLDERS as f (f.id)}
          <button class="chip" aria-pressed={folder === f.id} data-testid={`mail-folder-${f.id}`} onclick={() => (folder = f.id)}>{f.label}{count(f.id) ? ` (${count(f.id)})` : ""}</button>
        {/each}
      </nav>
      {#if folder === "drafts"}
        {#if !drafts.length}<p class="muted" data-testid="mail-empty">No drafts.</p>{/if}
        <ul class="list">
          {#each drafts as d (d.id)}
            <li><button class="row" data-testid="mail-draft-item" onclick={() => edit(d)}><strong>{d.subject || "(no subject)"}</strong><span class="muted">To {names[d.to] || "nobody yet"}</span></button></li>
          {/each}
        </ul>
      {:else}
        {#if !list.length}<p class="muted" data-testid="mail-empty">{query ? "Nothing matches." : folder === "inbox" ? "Your inbox is empty." : "Nothing here."}</p>{/if}
        <ul class="list">
          {#each list as r (r.id)}
            <li>
              <button class="row" data-testid="mail-item" onclick={() => show(r)}>
                <strong>{#if r.unread}<span data-testid="mail-unread" aria-label="Unread">● </span>{/if}{r.subject || "(no subject)"}</strong>
                <span class="muted">{r.direction === "in" ? `From ${r.from}` : `To ${r.to}`}{r.day ? ` · day ${r.day}` : ""}{r.attachments.length ? ` · ${r.attachments.length} picture${r.attachments.length === 1 ? "" : "s"}` : ""}{stateText(r) ? ` · ${stateText(r)}` : ""}</span>
              </button>
            </li>
          {/each}
        </ul>
      {/if}
    {/if}
  {/if}
</main>

<style>
  .mail { max-width: 720px; margin: 0 auto; padding: 16px; display: grid; gap: 12px; align-content: start; }
  h2 { margin: 0; font-size: var(--text-lg); }
  p { margin: 0; }
  .text { white-space: pre-wrap; }
  .card { background: var(--color-panel); border: 1px solid var(--color-line); border-radius: 8px; padding: 12px; display: grid; gap: 8px; }
  .muted { color: var(--color-text-muted); font-size: var(--text-sm); }
  .status { font-size: var(--text-sm); border-left: 3px solid var(--accent-text); padding-left: 8px; }
  .error { color: var(--color-critical); }
  .top { display: flex; gap: 8px; align-items: end; flex-wrap: wrap; }
  .search { flex: 1 1 160px; }
  .tabs { display: flex; gap: 6px; flex-wrap: wrap; }
  .chip, .primary { border: 1px solid var(--color-line); background: var(--color-panel-raised); color: var(--color-text); border-radius: 6px; padding: 8px 12px; cursor: pointer; font: inherit; }
  .chip[aria-pressed="true"], .primary { border-color: var(--accent-text); }
  .list { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
  .row { width: 100%; text-align: left; display: grid; gap: 2px; background: var(--color-panel); color: var(--color-text); border: 1px solid var(--color-line); border-radius: 6px; padding: 10px 12px; cursor: pointer; font: inherit; }
  label { display: grid; gap: 2px; font-size: var(--text-sm); }
  input, select, textarea { background: var(--color-bg); color: var(--color-text); border: 1px solid var(--color-line); border-radius: 6px; padding: 8px; font: inherit; width: 100%; box-sizing: border-box; }
  textarea { resize: vertical; }
  figure { margin: 0; display: grid; gap: 4px; } figure img { max-width: 100%; border-radius: 6px; }
  figcaption { font-size: var(--text-sm); color: var(--color-text-muted); }
</style>
