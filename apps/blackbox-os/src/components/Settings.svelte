<script lang="ts">
  /** One Settings page (docs/BLACKBOX-OS-SETTINGS.md): status on top, then five groups that open their own panels. */
  import { ChevronRight } from "lucide-svelte";
  import { ERA_LABEL } from "@blackbox/sheet-ui";
  import { useOs } from "../lib/context";
  import { nav } from "../lib/nav.svelte";
  import { addFilesToBackup, clearCache, makeBackup, parseBackup, restoreBackup, restoreFiles, type KeyedStore } from "../lib/backup";

  const os = useOs();
  const PANELS = [
    { id: "profiles", title: "Character profiles", hint: "Add, switch or remove" },
    { id: "connection", title: "Connection and sync", hint: "GM Command link, last sync, waiting requests" },
    { id: "preferences", title: "Application preferences", hint: "Theme, text size, motion" },
    { id: "storage", title: "Storage and data", hint: "Backup, restore, clear cache" },
    { id: "information", title: "Information", hint: "Version, guide, credits, licences" },
  ];
  const panel = $derived(nav.panel === "add-profile" ? "profiles" : nav.panel);
  const title = $derived(PANELS.find((p) => p.id === panel)?.title ?? "Settings");
  const stamp = (iso: string) => (iso ? iso.slice(0, 19).replace("T", " ") + " UTC" : "never");
  const connection = $derived(os.link === "connected" ? "Connected to GM Command" : os.link === "offline" ? "Offline: showing what GM Command last confirmed" : "Not connected");

  let link = $state(""), address = $state(""), addError = $state("");
  function add() {
    addError = os.add(link, address);
    if (!addError) { link = ""; address = ""; nav.open("settings", "profiles"); }
  }
  let confirmRemove = $state("");
  let attachError = $state("");
  let note = $state("");
  let usage = $state("");
  $effect(() => {
    if (panel !== "storage" || typeof navigator === "undefined" || !navigator.storage?.estimate) return;
    navigator.storage.estimate().then((e) => { if (e.usage != null) usage = `${(e.usage / 1024 / 1024).toFixed(1)} MB used on this device`; }).catch(() => {});
  });

  async function backup() {
    const b = makeBackup(os.store as KeyedStore);
    const f = await addFilesToBackup(b, os.store as KeyedStore, os.blobs);
    const url = URL.createObjectURL(new Blob([JSON.stringify(b)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url; a.download = `blackbox-os-backup-${b.savedAt.slice(0, 10)}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    note = `Backup saved. It holds your profiles, waiting requests, preferences, characters, notes, contacts, evidence records and ${f.included} photo${f.included === 1 ? "" : "s"} or file${f.included === 1 ? "" : "s"}.${f.missing ? ` ${f.missing} file${f.missing === 1 ? " was" : "s were"} missing from this phone and could not be included.` : ""}`;
  }
  let pendingRestore = $state<ReturnType<typeof parseBackup> | null>(null);
  async function pick(e: Event) {
    const f = (e.currentTarget as HTMLInputElement).files?.[0];
    if (!f) return;
    pendingRestore = parseBackup(await f.text());
    if (typeof pendingRestore === "string") note = pendingRestore;
  }
  async function restore() {
    if (!pendingRestore || typeof pendingRestore === "string") return;
    const err = restoreBackup(os.store, pendingRestore) || (await restoreFiles(os.blobs, pendingRestore));
    note = err || "Restored. Waiting requests carry their own ids, so GM Command never applies one twice.";
    pendingRestore = null;
    os.refresh();
  }
  function clear() {
    const n = clearCache(os.store as KeyedStore);
    note = `Cleared ${n} cached item${n === 1 ? "" : "s"}. Your profiles, waiting requests and characters were kept. GM Command sends the data again on the next sync.`;
    os.refresh();
  }
</script>

<main class="settings" data-testid="settings">
  {#if !panel}
    <section class="status" aria-label="Status">
      <strong data-testid="settings-profile">{os.view?.name || (os.profile ? "Linked character" : "No profile yet")}</strong>
      <span class="muted" data-testid="settings-connection">{connection}</span>
    </section>
    <ul class="rows">
      {#each PANELS as p (p.id)}
        <li><button class="row" data-testid={`row-${p.id}`} onclick={() => nav.open("settings", p.id)}>
          <span><strong>{p.title}</strong><span class="muted">{p.hint}</span></span><ChevronRight size={18} aria-hidden="true" />
        </button></li>
      {/each}
    </ul>
  {:else}
    <button class="back" data-testid="settings-back" onclick={() => nav.open("settings")}>‹ Settings</button>
    <h2>{title}</h2>

    {#if panel === "profiles"}
      <p class="muted">Each character on this phone is a profile. Linking to GM Command attaches the link to that character, and its notes, contacts and waiting requests stay with it.</p>
      <ul class="plain">
        {#each os.roster as r (r.id)}
          {@const lp = os.linkOf(r.id)}
          <li class="profile" data-testid="character-row">
            <span><strong>{r.name || "Unnamed character"}</strong><span class="muted">{r.occupation || "No occupation yet"} · {lp ? `Linked to ${lp.base || "GM Command"}` : "Not linked to GM Command"}{os.characterId === r.id ? " · active" : ""}</span></span>
            <span class="acts">
              {#if os.characterId !== r.id}<button data-testid="character-switch-row" onclick={() => os.selectCharacter(r.id)}>Switch</button>{/if}
              {#if !lp}<button data-testid="character-link" onclick={() => { os.selectCharacter(r.id); nav.open("settings", "add-profile"); }}>Link to GM</button>
              {:else}<button data-testid="character-disconnect" onclick={() => (confirmRemove = "char:" + r.id)}>Disconnect</button>{/if}
            </span>
          </li>
          {#if confirmRemove === "char:" + r.id}
            <li class="confirm" aria-label="Disconnect from GM Command">
              <p>Disconnect {r.name || "this character"} from GM Command? Its waiting requests and saved view on this device are deleted. The character, its notes and its contacts are kept.</p>
              <span class="acts"><button data-testid="remove-cancel" onclick={() => (confirmRemove = "")}>Keep it</button><button class="primary" data-testid="disconnect-confirm" onclick={() => { os.disconnect(r.id); confirmRemove = ""; }}>Disconnect</button></span>
            </li>
          {/if}
        {/each}
        {#each os.looseProfiles as p (p.token)}
          <li class="profile" data-testid="profile-row">
            <span><strong>{os.active === p.token && os.view?.name ? os.view.name : p.name || "Linked character"}</strong><span class="muted">{p.base || "no address"} · not attached to a character{os.active === p.token ? " · active" : ""}</span></span>
            <span class="acts">
              {#if os.character && !os.linkOf(os.character.id)}<button data-testid="attach-link" onclick={() => { attachError = os.attach(os.character!.id, p.token); }}>Use for {os.character.name || "this character"}</button>{/if}
              {#if !os.roster.length && os.active !== p.token}<button onclick={() => os.switchTo(p.token)}>Switch</button>{/if}
              <button onclick={() => (confirmRemove = p.token)}>Remove</button>
            </span>
          </li>
          {#if confirmRemove === p.token}
            <li class="confirm" aria-label="Remove profile">
              <p>Remove this link? Its waiting requests and saved view on this device are deleted. Your characters made here are kept.</p>
              <span class="acts"><button data-testid="remove-cancel" onclick={() => (confirmRemove = "")}>Keep it</button><button class="primary" data-testid="remove-confirm" onclick={() => { os.remove(p.token); confirmRemove = ""; }}>Remove</button></span>
            </li>
          {/if}
        {/each}
      </ul>
      {#if attachError}<p class="error" role="alert" data-testid="attach-error">{attachError}</p>{/if}
      <section class="card" aria-label="Add profile" data-testid="add-profile-panel">
        <h3>{os.character ? `Link ${os.character.name || "this character"} to GM Command` : "Add a GM link"}</h3>
        {#if !os.character}<p class="muted">Make or import your character first and the link will belong to it. You can also add the link now and attach it to a character later.</p>{/if}
        {#if os.character && os.linkOf(os.character.id)}<p class="muted">This character already has a link. Adding another replaces it; the old link stays in the list above until you remove it.</p>{/if}
        <ol class="steps">
          <li>On the computer, open GM Command and turn on sharing.</li>
          <li>Find your character's link and paste it below. If you only have the key, type the key and the address shown next to it.</li>
          <li>Keep this device on the same Wi-Fi as the computer. After that you can use the app offline; it syncs when you reconnect.</li>
        </ol>
        <label>Link or access key from your GM<input data-testid="profile-link" bind:value={link} autocomplete="off" /></label>
        <label>GM Command address (only if you typed a key)<input data-testid="profile-address" bind:value={address} placeholder="http://192.168.1.5:8788" autocomplete="off" /></label>
        {#if addError}<p class="error" role="alert" data-testid="add-error">{addError}</p>{/if}
        <button class="primary" data-testid="profile-add" onclick={add}>{os.character ? "Link character" : "Add link"}</button>
      </section>
    {:else if panel === "connection"}
      <dl class="facts">
        <div><dt>Status</dt><dd data-testid="conn-status">{connection}</dd></div>
        <div><dt>Last sync</dt><dd data-testid="conn-last">{stamp(os.lastSync)}</dd></div>
        <div><dt>Requests waiting</dt><dd data-testid="conn-pending">{os.pending}</dd></div>
        <div><dt>Era</dt><dd data-testid="conn-era">{ERA_LABEL[os.era.era]} ({os.era.source === "gm" ? "from GM Command" : os.era.source === "last-confirmed" ? "last confirmed by GM Command" : "from your character sheet"}){os.era.mismatch ? " · differs from your character sheet's era; the sheet is not changed" : ""}</dd></div>
      </dl>
      {#if !os.profile}<p>You are not linked to a GM Command yet. Add a profile to connect.</p>{/if}
      {#if os.link === "offline"}<p class="muted">GM Command could not be reached. Check that it is running with sharing on and that you are on the same Wi-Fi. Waiting requests are kept and sent when it is reachable.</p>{/if}
      <button data-testid="reconnect" disabled={!os.profile} onclick={() => os.poll()}>Reconnect now</button>
    {:else if panel === "preferences"}
      <label>Theme<select data-testid="pref-theme" value={os.prefs.theme} onchange={(e) => os.setPrefs({ theme: e.currentTarget.value as "dark" | "light" })}><option value="dark">Dark</option><option value="light">Light</option></select></label>
      <label>Text size<select data-testid="pref-text" value={os.prefs.textSize} onchange={(e) => os.setPrefs({ textSize: e.currentTarget.value as "small" | "medium" | "large" })}><option value="small">Small</option><option value="medium">Medium</option><option value="large">Large</option></select></label>
      <label class="chk"><input type="checkbox" data-testid="pref-motion" checked={os.prefs.reducedMotion} onchange={(e) => os.setPrefs({ reducedMotion: e.currentTarget.checked })} />Reduce motion</label>
      <p class="muted">Notifications and dice sound settings arrive with the features they control.</p>
      {#if os.saveError}<p class="error" role="alert">{os.saveError}</p>{/if}
    {:else if panel === "storage"}
      <p class="muted" data-testid="storage-usage">{usage || "Everything is stored on this device. Nothing is sent to the internet."}</p>
      <div class="acts"><button data-testid="backup" onclick={backup}>Save a backup</button>
        <label class="file">Restore from a backup<input data-testid="restore-file" type="file" accept="application/json,.json" onchange={pick} /></label>
        <button data-testid="clear-cache" onclick={clear}>Clear cached data</button></div>
      {#if pendingRestore && typeof pendingRestore !== "string"}
        <div class="confirm" role="alertdialog" aria-label="Restore backup" data-testid="restore-confirm">
          <p>Restore the backup from {pendingRestore.savedAt.slice(0, 10) || "an unknown date"}? It replaces the profiles, characters and waiting requests it contains.</p>
          <span class="acts"><button onclick={() => (pendingRestore = null)}>Cancel</button><button class="primary" data-testid="restore-go" onclick={restore}>Restore</button></span>
        </div>
      {/if}
      {#if note}<p role="status" data-testid="storage-note">{note}</p>{/if}
    {:else if panel === "information"}
      <dl class="facts">
        <div><dt>Blackbox OS</dt><dd data-testid="info-version">Version 0.1.0 (first player build)</dd></div>
      </dl>
      <h3>Guide</h3>
      <p>Blackbox OS is your companion for Blackbox Protocol. You can make characters and use the dice tray with no connection. Add a profile with the link your GM shows to see your money, shop and the rest of what your GM shares.</p>
      <h3>Credits and licences</h3>
      <ul class="plain muted">
        <li>Blackbox Protocol rules and setting: Jason.</li>
        <li>Dice Box 1.1.4 (MIT) with its bundled assets (MIT, Apache-2.0, zlib).</li>
        <li>lucide icons (ISC). Inter typeface (SIL Open Font License).</li>
      </ul>
    {/if}
  {/if}
</main>

<style>
  .settings { max-width: 640px; margin: 0 auto; padding: 16px; display: grid; gap: 12px; align-content: start; }
  h2 { margin: 0; font-size: var(--text-lg); } h3 { margin: 4px 0 0; font-size: var(--text-base); }
  p { margin: 0; }
  .muted { color: var(--color-text-muted); font-size: var(--text-sm); display: block; }
  .status, .card, .confirm, .profile { background: var(--color-panel); border: 1px solid var(--color-line); border-radius: 8px; padding: 12px; display: grid; gap: 6px; }
  .rows, .plain { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
  .row { all: unset; box-sizing: border-box; width: 100%; display: flex; justify-content: space-between; align-items: center; gap: 8px; background: var(--color-panel); border: 1px solid var(--color-line); border-radius: 8px; padding: 12px; cursor: pointer; }
  .row:focus-visible { outline: 2px solid var(--color-focus); outline-offset: 2px; }
  .row span { display: grid; gap: 2px; }
  .profile { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
  .profile > span:first-child { display: grid; gap: 2px; }
  .acts { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
  .back { justify-self: start; background: none; border: 0; color: var(--accent-text); cursor: pointer; padding: 4px 0; }
  button, .file { border: 1px solid var(--color-line); background: var(--color-panel-raised); border-radius: 6px; padding: 8px 12px; cursor: pointer; }
  button:disabled { opacity: 0.5; cursor: default; }
  .primary { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
  .file input { display: none; }
  label { display: grid; gap: 4px; font-size: var(--text-sm); }
  label.chk { display: flex; gap: 8px; align-items: center; }
  input, select { background: var(--color-bg); color: var(--color-text); border: 1px solid var(--color-line); border-radius: 6px; padding: 8px; font: inherit; max-width: 100%; }
  .steps { margin: 0; padding-left: 20px; display: grid; gap: 4px; font-size: var(--text-sm); }
  .error { color: var(--color-critical); }
  .facts { margin: 0; display: grid; gap: 8px; } .facts div { background: var(--color-panel); border: 1px solid var(--color-line); border-radius: 8px; padding: 8px 12px; }
  dt { font-size: var(--text-xs); color: var(--color-text-muted); } dd { margin: 0; font-weight: 600; }
</style>
