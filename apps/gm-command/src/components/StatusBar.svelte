<script lang="ts">
  /**
   * Status bar (shown outside fullscreen): clock and a session timer that
   * keeps running while you work. The timer survives a restart.
   */
  import { Pause, Play, RotateCcw } from "lucide-svelte";
  import { onMount } from "svelte";
  import { readJson, writeJson } from "../lib/storage";
  import { notes } from "../lib/notes.svelte";

  const KEY = "blackbox-gm-command:session-timer";
  interface Saved {
    elapsed: number;
    startedAt: number | null;
  }
  const saved = readJson<Saved>(KEY);
  let elapsed = $state(saved?.elapsed ?? 0);
  let startedAt = $state<number | null>(saved?.startedAt ?? null);
  let now = $state(Date.now());

  const total = $derived(elapsed + (startedAt ? now - startedAt : 0));
  const running = $derived(startedAt !== null);

  function format(ms: number) {
    const s = Math.floor(ms / 1000);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    return `${h}:${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  }

  function persist() {
    writeJson(KEY, { elapsed, startedAt });
  }

  function toggle() {
    if (startedAt) {
      elapsed += Date.now() - startedAt;
      startedAt = null;
    } else {
      startedAt = Date.now();
    }
    now = Date.now();
    persist();
  }

  function reset() {
    elapsed = 0;
    startedAt = running ? Date.now() : null;
    persist();
  }

  onMount(() => {
    const id = setInterval(() => (now = Date.now()), 1000);
    return () => clearInterval(id);
  });

  const clock = $derived(new Date(now).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }));
</script>

<footer class="status" data-testid="status-bar">
  <span class="status__item" title="Session timer">
    <span class="status__label">Session</span>
    <output data-testid="timer">{format(total)}</output>
    <button type="button" aria-label={running ? "Pause the session timer" : "Start the session timer"} onclick={toggle} data-testid="timer-toggle">
      {#if running}<Pause size={14} aria-hidden="true" />{:else}<Play size={14} aria-hidden="true" />{/if}
    </button>
    <button type="button" aria-label="Reset the session timer" onclick={reset}><RotateCcw size={14} aria-hidden="true" /></button>
  </span>
  <span class="status__item status__grow">
    {#if notes.savedAt}Notes saved to a file at {notes.savedAt.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}{/if}
  </span>
  <span class="status__item" title="Time now"><span class="status__label">Time</span> {clock}</span>
</footer>

<style>
  .status {
    display: flex;
    align-items: center;
    gap: var(--space-4);
    flex: none;
    min-height: 30px;
    padding: 0 var(--space-3);
    border-top: 1px solid var(--color-line);
    background: var(--color-panel);
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }
  .status__item {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .status__grow {
    flex: 1;
  }
  .status__label {
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  output {
    color: var(--color-text);
    font-variant-numeric: tabular-nums;
  }
  button {
    display: grid;
    place-items: center;
    width: 24px;
    height: 24px;
    border: 0;
    border-radius: var(--radius-s);
    background: transparent;
    color: var(--color-text-muted);
    cursor: pointer;
  }
  button:hover {
    background: var(--color-panel-raised);
    color: var(--color-text);
  }
</style>
