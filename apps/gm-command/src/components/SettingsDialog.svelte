<script lang="ts">
  import { toasts } from "../lib/toasts.svelte";
  /**
   * Settings, in tabs. One component and one stored set of values
   * (settings.svelte.ts), so the same dialog opens from the GM Screen now and
   * from the main program's views when they arrive.
   */
  import { untrack } from "svelte";
  import { ArrowLeft, ArrowRight } from "lucide-svelte";
  import { ACCENTS, Modal } from "@blackbox/shared-ui";
  import { panel, reference } from "@blackbox/rules";
  import { HIGHLIGHT_CHOICES, TIMER_MARK_CHOICES, TOAST_CORNERS, settings, type NotifySettings, type ToastCorner } from "../lib/settings.svelte";
  import { SHORTCUTS, shortcutLabel } from "../lib/shortcuts";
  import { BACKUPS_KEPT, campaign } from "../lib/campaign.svelte";
  import { backupCampaign, fullBackups, replaceCampaignFile, type FullBackup } from "../lib/campaignBackups";

  let { onClose, initialTab = "appearance" }: { onClose: () => void; initialTab?: string } = $props();
  const s = $derived(settings.value);

  const TABS = [
    { id: "appearance", label: "Appearance" },
    { id: "gm-screen", label: "GM Screen" },
    { id: "keyboard", label: "Keyboard" },
    { id: "notifications", label: "Notifications" },
    { id: "backup", label: "Backup" },
    { id: "about", label: "About" },
  ] as const;
  const setNotify = (patch: Partial<NotifySettings>) => settings.update({ notify: { ...settings.value.notify, ...patch } });
  let backups = $state<FullBackup[]>([]);
  let backupNote = $state("");
  let backupBusy = $state(false);
  async function refreshBackups() {
    try { backups = await fullBackups(); }
    catch { backupNote = "Full backup storage is unavailable. Export your campaign instead."; toasts.error("Backups unavailable", backupNote); }
  }
  $effect(() => { void refreshBackups(); });
  async function backUpNow() {
    if (backupBusy) return;
    backupBusy = true;
    try { await backupCampaign(); await refreshBackups(); backupNote = ""; toasts.success("Backup complete", "Complete campaign backed up."); }
    catch (e) { backupNote = e instanceof Error ? e.message : "Backup failed."; toasts.error("Backup failed", backupNote); }
    finally { backupBusy = false; }
  }
  async function restoreBackup(at: number, name: string) {
    if (backupBusy || !confirm(`Restore "${name}"? Your current campaign is backed up first.`)) return;
    const found = backups.find(b => b.at === at);
    if (!found) return;
    backupBusy = true;
    try { await replaceCampaignFile(found.text); await refreshBackups(); backupNote = ""; toasts.success("Restore complete", "Complete campaign restored."); }
    catch (e) { backupNote = e instanceof Error ? e.message : "Restore failed."; toasts.error("Restore failed", backupNote); }
    finally { backupBusy = false; }
  }
  function exportLegacy(at: number) {
    const old = campaign.backups().find(b => b.at === at);
    if (!old) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify({app:"blackbox-gm-command",version:2,campaign:old.campaign})], {type:"application/json"}));
    const a = document.createElement("a"); a.href=url; a.download="legacy-campaign.json"; a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  let tab = $state<string>(untrack(() => (TABS.some((t) => t.id === initialTab) ? initialTab : "appearance")));

  function onTabKeydown(event: KeyboardEvent) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    const i = TABS.findIndex((t) => t.id === tab);
    const next = TABS[(i + (event.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length];
    tab = next.id;
    document.getElementById(`settings-tab-${next.id}`)?.focus();
  }
</script>

<Modal title="Settings" {onClose} width="600px">
  <div class="settings" data-testid="settings-dialog">
    <div class="tabs" role="tablist" aria-label="Settings sections" tabindex="-1" onkeydown={onTabKeydown}>
      {#each TABS as t (t.id)}
        <button
          type="button"
          role="tab"
          id="settings-tab-{t.id}"
          aria-selected={tab === t.id}
          aria-controls="settings-panel-{t.id}"
          tabindex={tab === t.id ? 0 : -1}
          data-testid="settings-tab-{t.id}"
          onclick={() => (tab = t.id)}>{t.label}</button
        >
      {/each}
    </div>

    <div class="pane no-scrollbar" role="tabpanel" id="settings-panel-{tab}" aria-labelledby="settings-tab-{tab}">
      {#if tab === "appearance"}
        <fieldset>
          <legend>Interface accent</legend>
          <p class="help">Colours selected tabs and active controls. The Blackbox logo stays red.</p>
          <div class="swatches">
            {#each ACCENTS as accent (accent.id)}
              <label class="swatch" class:selected={s.accent === accent.id}>
                <input
                  type="radio"
                  name="accent"
                  value={accent.id}
                  checked={s.accent === accent.id}
                  onchange={() => settings.update({ accent: accent.id })}
                  data-testid="accent-{accent.id}"
                />
                <span class="swatch__chip" style:background={accent.swatch}></span>
                <span>{accent.label}</span>
              </label>
            {/each}
          </div>
        </fieldset>

        <fieldset>
          <legend>Reference text</legend>
          <div class="segmented">
            {#each [["normal", "Normal"], ["large", "Large"]] as [value, label] (value)}
              <label class:selected={s.textSize === value}>
                <input
                  type="radio"
                  name="text-size"
                  {value}
                  checked={s.textSize === value}
                  onchange={() => settings.update({ textSize: value as "normal" | "large" })}
                />
                {label}
              </label>
            {/each}
          </div>
        </fieldset>
      {:else if tab === "gm-screen"}
        <fieldset>
          <legend>Jump highlight</legend>
          <p class="help">How long the highlight stays on a section after you jump to it from the Reference index or search, before it fades out.</p>
          <div class="segmented">
            {#each HIGHLIGHT_CHOICES as seconds (seconds)}
              <label class:selected={s.highlightSeconds === seconds}>
                <input
                  type="radio"
                  name="highlight-seconds"
                  value={seconds}
                  checked={s.highlightSeconds === seconds}
                  onchange={() => settings.update({ highlightSeconds: seconds })}
                  data-testid="highlight-{seconds}"
                />
                {seconds} seconds
              </label>
            {/each}
          </div>
        </fieldset>

        <fieldset>
          <legend>Columns</legend>
          <p class="help">Show, hide and reorder the reference columns. Saved on this device.</p>
          <ol class="layout">
            {#each s.panels as slot, i (slot.id)}
              <li>
                <label class="check">
                  <input
                    type="checkbox"
                    checked={slot.visible}
                    onchange={(e) => settings.setPanelVisible(slot.id, e.currentTarget.checked)}
                    data-testid="panel-visible-{slot.id}"
                  />
                  {panel(slot.id)?.title ?? slot.id}
                </label>
                <span class="layout__move">
                  <button
                    type="button"
                    aria-label="Move {panel(slot.id)?.title} left"
                    disabled={i === 0}
                    onclick={() => settings.movePanel(slot.id, -1)}
                    data-testid="panel-left-{slot.id}"><ArrowLeft size={16} aria-hidden="true" /></button
                  >
                  <button
                    type="button"
                    aria-label="Move {panel(slot.id)?.title} right"
                    disabled={i === s.panels.length - 1}
                    onclick={() => settings.movePanel(slot.id, 1)}
                    data-testid="panel-right-{slot.id}"><ArrowRight size={16} aria-hidden="true" /></button
                  >
                </span>
              </li>
            {/each}
          </ol>
          <label class="check">
            <input type="checkbox" checked={s.showIndex} onchange={(e) => settings.update({ showIndex: e.currentTarget.checked })} />
            Show the Reference index
          </label>
          <label class="check">
            <input type="checkbox" checked={s.showSide} onchange={(e) => settings.update({ showSide: e.currentTarget.checked })} />
            Show the Check panel
          </label>
          <div><button type="button" class="link" onclick={() => settings.resetLayout()}>Reset columns to the default order</button></div>
        </fieldset>
      {:else if tab === "keyboard"}
        <fieldset>
          <legend>Keyboard</legend>
          <label class="check">
            <input
              type="checkbox"
              checked={s.shortcuts}
              onchange={(e) => settings.update({ shortcuts: e.currentTarget.checked })}
              data-testid="shortcuts-toggle"
            />
            Keyboard shortcuts
          </label>
          <table class="keys" data-testid="shortcut-list">
            <tbody>
              {#each SHORTCUTS as shortcut (shortcut.action)}
                <tr><th scope="row">{shortcut.label}</th><td><kbd>{shortcutLabel(shortcut.keys)}</kbd></td></tr>
              {/each}
              <tr><th scope="row">Close a window, or leave fullscreen</th><td><kbd>Esc</kbd></td></tr>
            </tbody>
          </table>
          <p class="help">Every shortcut needs Ctrl first, so typing in your notes never triggers one.</p>
        </fieldset>
      {:else if tab === "notifications"}
        <fieldset>
          <legend>Notifications</legend>
          <p class="help">Toasts are the small pop-ups that report what happened. Errors always show.</p>
          <label class="check"><input type="checkbox" checked={s.notify.enabled} onchange={(e) => setNotify({ enabled: e.currentTarget.checked })} data-testid="notify-enabled" /> Show notifications</label>
          <label class="check"><input type="checkbox" checked={s.notify.muteInCombat} onchange={(e) => setNotify({ muteInCombat: e.currentTarget.checked })} data-testid="notify-mute" /> Mute routine notifications during combat while an encounter is active, until you press End combat (combat notices, errors and Undo still show)</label>
          <label class="check"><input type="checkbox" checked={s.notify.autosave} onchange={(e) => setNotify({ autosave: e.currentTarget.checked })} data-testid="notify-autosave" /> Quiet “Saved” notice (at most every 5 minutes)</label>
          <label>Position
            <select value={s.notify.corner} onchange={(e) => setNotify({ corner: e.currentTarget.value as ToastCorner })} data-testid="notify-corner">
              {#each TOAST_CORNERS as c (c)}<option value={c}>{c.replace("-", " ")}</option>{/each}
            </select>
          </label>
          <label>Remind me to back up after
            <select value={s.notify.backupDays} onchange={(e) => setNotify({ backupDays: Number(e.currentTarget.value) })} data-testid="notify-backup-days">
              {#each [0, 3, 7, 14, 30] as d (d)}<option value={d}>{d === 0 ? "never" : `${d} days`}</option>{/each}
            </select>
          </label>
        </fieldset>
        <fieldset>
          <legend>Session timer alerts</legend>
          <p class="help">Raise a notification when the session timer reaches these marks.</p>
          <div class="segmented">
            {#each TIMER_MARK_CHOICES as m (m)}
              <label class:selected={s.notify.timerMarks.includes(m)}>
                <input type="checkbox" checked={s.notify.timerMarks.includes(m)} onchange={(e) => setNotify({ timerMarks: e.currentTarget.checked ? [...s.notify.timerMarks, m].sort((a, b) => a - b) : s.notify.timerMarks.filter((x) => x !== m) })} data-testid="notify-mark-{m}" />
                {m % 60 ? `${m} min` : `${m / 60} h`}
              </label>
            {/each}
          </div>
          <div><button type="button" class="link" onclick={() => toasts.info("Notifications look like this", "Position and timing follow your settings.", { onClick: () => {} })}>Show a test notification</button></div>
        </fieldset>
      {:else if tab === "backup"}
        <fieldset>
          <legend>Campaign backups</legend>
          {#each campaign.backups() as old (old.at)}<button type="button" onclick={() => exportLegacy(old.at)}>Export legacy record-only backup: {old.name}</button>{/each}
          <p class="help">
            Complete backups include maps and images (up to {BACKUPS_KEPT}, subject to size). Older record-only backups remain available as legacy exports.
            They hold the campaign record only; handout and map images stay on this device and are not duplicated. For a copy
            you can keep elsewhere, use Export in the Campaign tab.
          </p>
          <button type="button" data-testid="backup-now" disabled={backupBusy} onclick={backUpNow}>Back up now</button>
          {#if backupNote}<p class="help" role="status" data-testid="backup-note">{backupNote}</p>{/if}
          {#if backups.length === 0}
            <p class="help" data-testid="backup-empty">No backups yet.</p>
          {:else}
            <ul class="backups" data-testid="backup-list">
              {#each backups as b (b.at)}
                <li>
                  <span>{b.name}, {new Date(b.at).toLocaleString()}</span>
                  <button type="button" data-testid="backup-restore" disabled={backupBusy} onclick={() => restoreBackup(b.at, b.name)}>Restore</button>
                </li>
              {/each}
            </ul>
          {/if}
        </fieldset>
      {:else}
        <fieldset>
          <legend>Rules data</legend>
          <p class="help">
            GM Screen tables come from {reference.source.repo} at revision {reference.source.commit.slice(0, 7)}. Each column
            links to its source document. Numbers the rules mark provisional stay provisional until playtested.
          </p>
        </fieldset>
      {/if}
    </div>
  </div>
</Modal>

<style>
  .backups {
    list-style: none;
    padding: 0;
    display: grid;
    gap: var(--space-2);
  }
  .backups li {
    display: flex;
    justify-content: space-between;
    gap: var(--space-3);
    align-items: center;
  }
  .settings {
    display: grid;
    gap: var(--space-3);
  }
  .tabs {
    display: flex;
    border-bottom: 1px solid var(--color-line);
  }
  .tabs:focus {
    outline: none;
  }
  [role="tab"] {
    padding: 8px var(--space-4) 7px;
    border: 0;
    border-bottom: 2px solid transparent;
    background: transparent;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
    font-weight: 600;
    cursor: pointer;
  }
  [role="tab"]:hover {
    color: var(--color-text);
  }
  [role="tab"][aria-selected="true"] {
    border-bottom-color: var(--accent);
    color: var(--color-text);
  }
  .pane {
    display: grid;
    align-content: start;
    gap: var(--space-5);
    min-height: 340px;
    max-height: min(60vh, 520px);
    overflow-y: auto;
  }
  fieldset {
    display: grid;
    gap: var(--space-2);
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }
  legend {
    margin-bottom: var(--space-1);
    padding: 0 0 4px;
    width: 100%;
    border-bottom: 1px solid var(--color-line);
    font-weight: 700;
  }
  .help {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
  .swatches {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: var(--space-2);
  }
  .swatch,
  .segmented label {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 10px;
    border: 1px solid var(--color-line);
    border-radius: var(--radius-s);
    font-size: var(--text-sm);
    cursor: pointer;
  }
  .swatch.selected,
  .segmented label.selected {
    border-color: var(--accent);
    background: var(--accent-soft);
  }
  .swatch input,
  .segmented input {
    position: absolute;
    opacity: 0;
    width: 1px;
    height: 1px;
  }
  .swatch:has(input:focus-visible),
  .segmented label:has(input:focus-visible) {
    outline: 2px solid var(--color-focus);
    outline-offset: 2px;
  }
  .swatch__chip {
    width: 16px;
    height: 16px;
    border-radius: 50%;
  }
  .segmented {
    display: flex;
    gap: var(--space-2);
  }
  .layout {
    display: grid;
    gap: 2px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .layout li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 4px 4px 4px 8px;
    border-bottom: 1px solid var(--color-line-soft);
  }
  .layout__move {
    display: flex;
    gap: 4px;
  }
  .layout__move button {
    display: grid;
    place-items: center;
    width: 30px;
    height: 30px;
    border: 1px solid var(--color-line);
    border-radius: var(--radius-s);
    background: transparent;
    color: var(--color-text);
    cursor: pointer;
  }
  .layout__move button:disabled {
    color: var(--color-line);
    cursor: default;
  }
  .check {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: var(--text-sm);
  }
  .check input {
    width: 16px;
    height: 16px;
    accent-color: var(--accent);
  }
  .keys {
    border-collapse: collapse;
    font-size: var(--text-sm);
  }
  .keys th,
  .keys td {
    padding: 4px 8px;
    border-bottom: 1px solid var(--color-line-soft);
    text-align: left;
  }
  .keys th {
    font-weight: 500;
  }
  .keys td {
    text-align: right;
    white-space: nowrap;
  }
  .link {
    padding: 0;
    border: 0;
    background: none;
    color: var(--accent-text);
    font-size: var(--text-sm);
    text-decoration: underline;
    cursor: pointer;
  }
</style>
