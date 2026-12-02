<script lang="ts">
  /** Settings: each one changes something real and is kept on this device. */
  import { Download, Trash2, Upload, X } from "lucide-svelte";
  import { SETTING_NAMES } from "@blackbox/engines";
  import { compareCopies, normalizeCharacter } from "@blackbox/sheet-ui";
  import { campaignContext, characters, session } from "../lib/creator.svelte";
  import { saveWithPicker } from "../lib/files";
  import { settings, type SettingsValues } from "../lib/settings.svelte";

  const BACKUP_FORMAT = "blackbox-character-backup";
  let message = $state("");
  let confirmDelete = $state(false);

  const choose = <K extends keyof SettingsValues>(key: K) => (e: Event) => settings.set(key, (e.currentTarget as HTMLSelectElement).value as SettingsValues[K]);

  async function backup() {
    const stamp = new Date().toISOString().slice(0, 10);
    const text = JSON.stringify({ format: BACKUP_FORMAT, fileVersion: 1, exportedAt: new Date().toISOString(), characters: characters.list }, null, 2);
    const r = await saveWithPicker(`Blackbox characters backup ${stamp}.json`, text);
    message = r === "cancelled" ? "Backup cancelled." : `Backed up ${characters.list.length} character${characters.list.length === 1 ? "" : "s"}.`;
  }

  /** Restore a backup: characters not here are added, a newer copy replaces an older one, and an older copy is skipped. */
  export function restoreText(text: string) {
    let raw: unknown;
    try { raw = JSON.parse(text); } catch { message = "That file is not a Blackbox backup."; return; }
    const list = (raw as { format?: string; characters?: unknown[] } | null);
    if (!list || list.format !== BACKUP_FORMAT || !Array.isArray(list.characters)) { message = "That file is not a Blackbox backup."; return; }
    let added = 0, updated = 0, skipped = 0;
    for (const item of list.characters) {
      const incoming = normalizeCharacter(item);
      const kind = compareCopies(characters.list.find((c) => c.id === incoming.id), incoming);
      if (kind === "new") { characters.importCharacter(incoming, "copy"); added++; }
      else if (kind === "incoming-newer") { characters.importCharacter(incoming, "replace"); updated++; }
      else skipped++;
    }
    message = `Restored: ${added} added, ${updated} updated, ${skipped} already here or newer here.`;
  }
  async function onRestore(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (file) restoreText(await file.text());
  }
  function deleteAll() {
    for (const c of [...characters.list]) characters.remove(c.id);
    confirmDelete = false;
    message = "All characters deleted from this device.";
  }
</script>

<main class="settings" data-testid="settings-screen">
  <h2>Settings</h2>
  <p class="hint">Saved on this device. Changes apply straight away.</p>

  <section data-testid="settings-general">
    <h3>General</h3>
    <label class="row">
      <span><strong>Starting era for new characters</strong><small>A campaign file, when one is loaded, still decides this for its characters.</small></span>
      <select data-testid="settings-era" value={settings.defaultSetting} onchange={choose("defaultSetting")}>
        <option value="">Blackbox Protocol (standard)</option>
        {#each Object.entries(SETTING_NAMES) as [id, name] (id)}<option value={id}>{name}</option>{/each}
      </select>
    </label>
    <label class="row">
      <span><strong>Weights</strong><small>Shown on the equipment step and the sheets. The rules stay in pounds and ounces.</small></span>
      <select data-testid="settings-units" value={settings.units} onchange={choose("units")}>
        <option value="us">Pounds and ounces</option>
        <option value="metric">Kilograms and grams</option>
      </select>
    </label>
    <label class="row check">
      <input type="checkbox" data-testid="settings-gm" checked={session.gm} onchange={(e) => session.setGm(e.currentTarget.checked)} />
      <span><strong>GM mode</strong><small>Lets the GM override funds, approve gear and fix creation choices after play starts.</small></span>
    </label>
  </section>

  <section data-testid="settings-views">
    <h3>Views</h3>
    <label class="row">
      <span><strong>Dashboard layout</strong><small>How your characters are listed when you open the dashboard.</small></span>
      <select data-testid="settings-dash" value={settings.dashboardView} onchange={choose("dashboardView")}>
        <option value="grid">Cards</option>
        <option value="list">List</option>
      </select>
    </label>
    <label class="row">
      <span><strong>Sheet viewer zoom</strong><small>How the sheets open: sized to the window, or at full size.</small></span>
      <select data-testid="settings-zoom" value={settings.sheetZoom} onchange={choose("sheetZoom")}>
        <option value="fit">Fit to width</option>
        <option value="100">100%</option>
      </select>
    </label>
  </section>

  <section data-testid="settings-files">
    <h3>Files and data</h3>
    <label class="row">
      <span><strong>Saved file names</strong><small>What the Save step and the dashboard call a character's file.</small></span>
      <select data-testid="settings-filenames" value={settings.fileNames} onchange={choose("fileNames")}>
        <option value="name">Name</option>
        <option value="name-occupation">Name - Occupation</option>
        <option value="name-date">Name (date)</option>
      </select>
    </label>
    <div class="row">
      <span><strong>Back up all characters</strong><small>One file with every character on this device ({characters.list.length} now).</small></span>
      <button type="button" class="plain" data-testid="settings-backup" disabled={!characters.list.length} onclick={backup}><Download size={16} aria-hidden="true" /> Back up</button>
    </div>
    <div class="row">
      <span><strong>Restore from a backup</strong><small>Adds missing characters and takes newer copies; nothing newer here is overwritten.</small></span>
      <label class="plain filebtn"><Upload size={16} aria-hidden="true" /> Restore
        <input type="file" accept=".json,application/json" hidden data-testid="settings-restore" onchange={onRestore} />
      </label>
    </div>
    <div class="row">
      <span><strong>Delete all characters</strong><small>Removes every character from this device. Back up first.</small></span>
      {#if confirmDelete}
        <span class="confirm"><button type="button" class="danger" data-testid="settings-delete-confirm" onclick={deleteAll}>Yes, delete all</button><button type="button" class="plain" onclick={() => (confirmDelete = false)}>Cancel</button></span>
      {:else}
        <button type="button" class="plain" data-testid="settings-delete" disabled={!characters.list.length} onclick={() => (confirmDelete = true)}><Trash2 size={16} aria-hidden="true" /> Delete all</button>
      {/if}
    </div>
    {#if message}<p class="msg" role="status" data-testid="settings-message">{message}</p>{/if}
  </section>

  <section data-testid="settings-printing">
    <h3>Printing</h3>
    <label class="row">
      <span><strong>Paper size</strong><small>Each sheet page is fitted to this paper when you print or save as PDF.</small></span>
      <select data-testid="settings-paper" value={settings.paper} onchange={choose("paper")}>
        <option value="letter">Letter (8.5 x 11 in)</option>
        <option value="a4">A4 (210 x 297 mm)</option>
      </select>
    </label>
  </section>

  <section data-testid="settings-campaign">
    <h3>Campaign</h3>
    {#if campaignContext.file}
      <div class="row">
        <span><strong>{campaignContext.file.name || "Unnamed campaign"}</strong><small>This campaign file sets the era and resources for new characters.</small></span>
        {#if !campaignContext.managed}<button type="button" class="plain" data-testid="settings-campaign-clear" onclick={() => campaignContext.clear()}><X size={16} aria-hidden="true" /> Remove</button>{/if}
      </div>
    {:else}
      <p class="hint">No campaign file loaded. Use "Campaign file" in the top bar to load one from your GM.</p>
    {/if}
  </section>

  <section data-testid="settings-about">
    <h3>About</h3>
    <p>Blackbox Character Creator builds characters for Blackbox Protocol, Signal Lost and Dead Zone. Everything stays on this device; nothing is sent anywhere. Saved character files can be given to your GM.</p>
    <div class="row"><span><strong>Reset settings</strong><small>Puts every setting on this page back to its default.</small></span><button type="button" class="plain" data-testid="settings-reset" onclick={() => settings.reset()}>Reset</button></div>
  </section>
</main>

<style>
  .settings { display: grid; gap: var(--space-3); padding: var(--space-4); max-width: 780px; align-content: start; }
  h2, h3 { margin: 0; }
  h3 { font-size: 1.05rem; }
  .hint, small { color: var(--ink-muted); }
  section { display: grid; gap: var(--space-3); padding: var(--space-4); border: 1px solid var(--rule); border-radius: var(--radius-l, 12px); background: var(--paper-raised); box-shadow: var(--shadow-card, none); }
  section p { margin: 0; }
  .row { display: flex; gap: var(--space-3); align-items: center; justify-content: space-between; flex-wrap: wrap; }
  .row > span:first-child { display: grid; gap: 2px; flex: 1 1 260px; }
  .row.check { justify-content: flex-start; align-items: flex-start; }
  .row.check input { margin-top: 4px; }
  select { min-width: 220px; padding: 6px 8px; font: inherit; color: var(--ink); background: var(--paper); border: 1px solid var(--rule); border-radius: var(--radius-m, 8px); }
  .filebtn { display: inline-flex; align-items: center; gap: 6px; cursor: pointer; }
  .confirm { display: inline-flex; gap: 8px; }
  .danger { padding: 6px 12px; font: inherit; color: #fff; background: var(--accent); border: 1px solid var(--accent); border-radius: var(--radius-m, 8px); cursor: pointer; }
  .msg { color: var(--ok, inherit); }
</style>
