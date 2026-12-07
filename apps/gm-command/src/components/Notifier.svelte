<script lang="ts">
  /**
   * Watches the app and raises toasts: session timer marks, faction clock
   * thresholds, player-facing reveals, incoming player mail, a quiet autosave
   * notice, the backup reminder and Undo for removals. Everything is local
   * and offline; each rule respects the Notifications settings.
   */
  import { onMount, untrack } from "svelte";
  import { campaign } from "../lib/campaign.svelte";
  import { fullBackups } from "../lib/campaignBackups";
  import { COLLECTION_BY_KEY } from "../lib/collections";
  import { inbox } from "../lib/mail.svelte";
  import { maps } from "../lib/maps.svelte";
  import { goMaps, goSection, goSettings } from "../lib/notifyJump";
  import { settings } from "../lib/settings.svelte";
  import { readJson } from "../lib/storage";
  import { toasts } from "../lib/toasts.svelte";

  const n = $derived(settings.value.notify);

  // ---- session timer marks (reads the StatusBar timer from storage so it also works on the GM Screen) ----
  const TIMER_KEY = "blackbox-gm-command:session-timer";
  const hoursText = (min: number) => (min % 60 === 0 ? `${min / 60} hour${min === 60 ? "" : "s"}` : `${Math.floor(min / 60)}h ${min % 60}m`);
  function timerMinutes(): number {
    const t = readJson<{ elapsed: number; startedAt: number | null }>(TIMER_KEY);
    return t ? (t.elapsed + (t.startedAt ? Date.now() - t.startedAt : 0)) / 60000 : 0;
  }
  const fired = new Set<number>();
  function checkTimer() {
    const m = timerMinutes();
    for (const mark of [...fired]) if (mark > m) fired.delete(mark); // timer was reset
    for (const mark of n.timerMarks) {
      if (m >= mark && !fired.has(mark)) {
        fired.add(mark);
        toasts.info(`Session is at ${hoursText(mark)}`, "Good moment for a break or a backup.", { key: "timer" });
      }
    }
  }

  // ---- backup reminder ----
  async function checkBackup() {
    if (!n.backupDays) return;
    const c = campaign.value;
    const hasContent = c.name || c.pcs.length || c.npcs.length || c.sessions.length;
    if (!hasContent) return;
    try {
      const latest = (await fullBackups())[0]?.at;
      const days = latest ? Math.floor((Date.now() - latest) / 86400000) : null;
      if (days === null || days >= n.backupDays) {
        toasts.info(days === null ? "No backup yet" : `Last backup was ${days} day${days === 1 ? "" : "s"} ago`, "Open Settings to back up the whole campaign.", { key: "backup", timeout: 9000, onClick: () => goSettings("backup") });
      }
    } catch { /* backup storage unavailable: Settings reports that when opened */ }
  }

  // ---- autosave (quiet, at most every 5 minutes) ----
  let lastSaveToast = 0;
  let seenSave = untrack(() => campaign.savedAt);
  $effect(() => {
    const at = campaign.savedAt;
    if (at === seenSave) return;
    seenSave = at;
    if (!untrack(() => n.autosave) || !at || Date.now() - lastSaveToast < 300000) return;
    lastSaveToast = Date.now();
    toasts.success("Saved", "", { timeout: 1800, key: "autosave" });
  });

  // ---- faction clocks ----
  let clocks = new Map(untrack(() => campaign.value.factions.map((f) => [f.id, f.clockSteps] as const)));
  $effect(() => {
    const next = new Map<string, number>();
    for (const f of campaign.value.factions) {
      next.set(f.id, f.clockSteps);
      const before = clocks.get(f.id);
      if (before === undefined || f.clockTarget <= 0 || f.clockSteps <= before) continue;
      const label = `${f.name || "Faction"}: ${f.clock || "clock"}`;
      if (f.clockSteps >= f.clockTarget) toasts.info("Clock complete", `${label} (${f.clockSteps}/${f.clockTarget})`, { onClick: () => goSection("factions") });
      else if (f.clockTarget - f.clockSteps === 1) toasts.info("Clock is one step from done", `${label} (${f.clockSteps}/${f.clockTarget})`, { onClick: () => goSection("factions") });
    }
    clocks = next;
  });

  // ---- combat state drives the mute ----
  $effect(() => { toasts.combatActive = campaign.value.encounters.some((e) => e.status === "active"); });

  // ---- faction standing changes ----
  let standings = new Map(untrack(() => campaign.value.factions.flatMap((f) => f.standings.map((s) => [s.id, s.events.length] as const))));
  $effect(() => {
    const next = new Map<string, number>();
    for (const f of campaign.value.factions) {
      for (const s of f.standings) {
        next.set(s.id, s.events.length);
        const before = standings.get(s.id);
        const last = s.events[s.events.length - 1];
        if (before === undefined || s.events.length <= before || !last) continue;
        const sign = (v: number) => (v > 0 ? `+${v}` : String(v));
        toasts.info("Standing changed", `${f.name || "Faction"} toward ${s.audience || "an audience"}: ${sign(last.from)} to ${sign(last.to)}`, { onClick: () => goSection("factions") });
      }
    }
    standings = next;
  });

  // ---- player-facing reveals ----
  let mapsShown = new Set(untrack(() => maps.list.filter((m) => m.revealed).map((m) => m.id)));
  $effect(() => {
    const now = new Set(maps.list.filter((m) => m.revealed).map((m) => m.id));
    for (const m of maps.list) if (now.has(m.id) && !mapsShown.has(m.id)) toasts.success("Map revealed", `${m.name || "A map"} is now visible to players.`, { onClick: goMaps });
    mapsShown = now;
  });
  let handoutsShown = new Set(untrack(() => campaign.value.handouts.filter((h) => h.revealed === true).map((h) => h.id)));
  $effect(() => {
    const now = new Set(campaign.value.handouts.filter((h) => h.revealed === true).map((h) => h.id));
    for (const h of campaign.value.handouts) if (now.has(h.id) && !handoutsShown.has(h.id)) toasts.success("Handout shared", COLLECTION_BY_KEY.handouts.summary(h), { onClick: () => goSection("handouts") });
    handoutsShown = now;
  });
  let cluesFound = new Set(untrack(() => campaign.value.clues.filter((c) => c.found === true).map((c) => c.id)));
  $effect(() => {
    const now = new Set(campaign.value.clues.filter((c) => c.found === true).map((c) => c.id));
    for (const c of campaign.value.clues) if (now.has(c.id) && !cluesFound.has(c.id)) toasts.success("New clue shared", COLLECTION_BY_KEY.clues.summary(c), { onClick: () => goSection("clues") });
    cluesFound = now;
  });

  // ---- incoming player mail ----
  let mailSeen = new Set(untrack(() => inbox().map((m) => m.id)));
  $effect(() => {
    const list = inbox();
    for (const m of list) if (!mailSeen.has(m.id)) toasts.info("New message", `${m.fromName || "A player"}${m.subject ? `: ${m.subject}` : ""}`, { onClick: () => goSection("mailbox") });
    mailSeen = new Set(list.map((m) => m.id));
  });

  // ---- undo for removals (the campaign keeps the undo for 30 seconds) ----
  $effect(() => {
    if (campaign.undoAvailable) {
      toasts.info("Removed", "You can bring it back.", { key: "undo", essential: true, timeout: 12000, action: { label: "Undo", run: () => campaign.undoRemoval() } });
    } else toasts.dismissKey("undo");
  });

  onMount(() => {
    for (const mark of settings.value.notify.timerMarks) if (timerMinutes() >= mark) fired.add(mark);
    const tick = setInterval(checkTimer, 5000);
    const later = setTimeout(checkBackup, 4000);
    const hourly = setInterval(checkBackup, 3600000);
    return () => { clearInterval(tick); clearTimeout(later); clearInterval(hourly); };
  });
</script>
