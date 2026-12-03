<script lang="ts">
  /** Contacts: the player's own address book, per profile, saved on every change, fully offline. See lib/contacts.ts. */
  import { useOs } from "../lib/context";
  import {
    KINDS, addContact, bookTitle, contactName, deleteContact, loadContacts, relationshipLabels, saveContacts, visibleContacts,
    type ContactBook, type ContactKind,
  } from "../lib/contacts";

  const os = useOs();
  const scope = $derived(os.profile?.token ?? "device");
  let book = $state<ContactBook>({ version: 1, contacts: [] });
  let loadedScope = "";
  $effect(() => {
    if (scope !== loadedScope) { book = loadContacts(os.store, scope); loadedScope = scope; openId = ""; }
  });

  let query = $state("");
  let relationship = $state("");
  let favoritesOnly = $state(false);
  let openId = $state("");
  let error = $state("");
  let confirmDelete = $state("");

  const list = $derived(visibleContacts(book, { query, relationship, favoritesOnly }));
  const labels = $derived(relationshipLabels(book));
  const open = $derived(book.contacts.find((c) => c.id === openId));

  function persist() {
    error = saveContacts(os.store, scope, $state.snapshot(book) as ContactBook) ? "" : "This device could not save your contacts. Free some space; your last change is not stored yet.";
  }
  function touch() { if (open) open.updated = Date.now(); persist(); }
  function create(kind: ContactKind) { openId = addContact(book, kind).id; persist(); }
  function remove(id: string) {
    if (confirmDelete !== id) { confirmDelete = id; return; }
    deleteContact(book, id); confirmDelete = ""; openId = ""; persist();
  }
</script>

<main class="contacts" data-testid="contacts-section">
  {#if error}<p class="err" role="alert" data-testid="contacts-error">{error}</p>{/if}
  {#if !open}
    <h2>{bookTitle(os.era.era)}</h2>
    <div class="top">
      <button class="chip" data-testid="contact-new-person" onclick={() => create("person")}>New person</button>
      <button class="chip" data-testid="contact-new-org" onclick={() => create("organization")}>New organization</button>
    </div>
    <div class="filters">
      <label>Search<input type="search" data-testid="contact-search" bind:value={query} autocomplete="off" /></label>
      <label>Relationship
        <select data-testid="contact-filter" bind:value={relationship}><option value="">All</option>{#each labels as l (l)}<option value={l}>{l}</option>{/each}</select>
      </label>
      <label class="check"><input type="checkbox" data-testid="contact-favs" bind:checked={favoritesOnly} /> Favorites only</label>
    </div>
    {#if !list.length}<p class="muted" data-testid="contacts-empty">{book.contacts.length ? "No contacts match." : "No contacts yet. Add the people and groups your character knows."}</p>{/if}
    <ul class="list">
      {#each list as c (c.id)}
        <li data-testid="contact-item">
          <button class="row" onclick={() => (openId = c.id)}>
            <strong>{#if c.favorite}<span aria-label="Favorite">★ </span>{/if}{contactName(c)}</strong>
            <span class="muted">{[c.kind === "organization" ? "Organization" : c.occupation, c.affiliation, c.relationship].filter(Boolean).join(" · ")}</span>
          </button>
        </li>
      {/each}
    </ul>
    <p class="muted">These are your own notes about people. Labels such as "Ally" only help you organize and have no effect on the rules. They stay on this device{os.profile ? ` for the profile ${os.profile.name}` : ""}.</p>
  {:else}
    <div class="top">
      <button class="chip" data-testid="contact-back" onclick={() => (openId = "")}>All contacts</button>
      <button class="chip" aria-pressed={open.favorite} data-testid="contact-fav" onclick={() => { open.favorite = !open.favorite; touch(); }}>{open.favorite ? "Unfavorite" : "Favorite"}</button>
      <button class="chip" data-testid="contact-delete" onclick={() => remove(open.id)}>{confirmDelete === open.id ? "Tap again to delete" : "Delete"}</button>
    </div>
    <label>Name<input data-testid="contact-name" bind:value={open.name} oninput={touch} /></label>
    <label>Type<select data-testid="contact-kind" bind:value={open.kind} onchange={touch}>{#each KINDS as k (k.id)}<option value={k.id}>{k.label}</option>{/each}</select></label>
    {#if open.kind === "person"}<label>Occupation (as far as you know)<input data-testid="contact-occupation" bind:value={open.occupation} oninput={touch} /></label>{/if}
    <label>Affiliation (as far as you know)<input data-testid="contact-affiliation" bind:value={open.affiliation} oninput={touch} /></label>
    <label>How to reach them<input data-testid="contact-reach" bind:value={open.reach} oninput={touch} /></label>
    <label>Relationship (your own label)<input list="rel-labels" data-testid="contact-relationship" bind:value={open.relationship} oninput={touch} /></label>
    <datalist id="rel-labels">{#each labels as l (l)}<option value={l}></option>{/each}</datalist>
    <label>Last known location<input data-testid="contact-location" bind:value={open.location} oninput={touch} /></label>
    <label>Your notes<textarea rows="6" data-testid="contact-notes" bind:value={open.notes} oninput={touch}></textarea></label>
    <p class="muted">Saved on this device as you type. This record is yours; it is not sent to your GM.</p>
  {/if}
</main>

<style>
  .contacts { max-width: 720px; margin: 0 auto; padding: 16px; display: grid; gap: 12px; align-content: start; }
  h2 { margin: 0; font-size: var(--text-lg); }
  .top, .filters { display: flex; flex-wrap: wrap; gap: 8px; align-items: end; }
  .filters label { flex: 1 1 140px; }
  label { display: grid; gap: 2px; font-size: var(--text-sm); }
  label.check { display: flex; align-items: center; gap: 6px; flex: 0 0 auto; }
  input, select, textarea { background: var(--color-bg); color: var(--color-text); border: 1px solid var(--color-line); border-radius: 6px; padding: 8px; font: inherit; max-width: 100%; box-sizing: border-box; }
  input[type="checkbox"] { padding: 0; }
  textarea { resize: vertical; width: 100%; }
  .chip { border: 1px solid var(--color-line); background: var(--color-panel-raised); color: var(--color-text); border-radius: 6px; padding: 8px 12px; cursor: pointer; font: inherit; }
  .chip[aria-pressed="true"] { border-color: var(--accent-text); }
  .list { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
  .row { width: 100%; text-align: left; display: grid; gap: 2px; background: var(--color-panel); color: var(--color-text); border: 1px solid var(--color-line); border-radius: 6px; padding: 10px 12px; cursor: pointer; font: inherit; }
  .muted { color: var(--color-text-muted); font-size: var(--text-sm); margin: 0; }
  .err { margin: 0; padding: 10px 12px; border: 1px solid var(--color-line); border-left: 4px solid var(--color-danger, #b3433b); border-radius: 8px; background: var(--color-panel); }
</style>
