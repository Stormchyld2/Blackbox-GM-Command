<script lang="ts">
  import CheckCalculator from "./CheckCalculator.svelte";
  import SessionNotes from "./SessionNotes.svelte";
  import { scrollCue } from "../lib/scrollCue";

  const TABS = [
    { id: "check", label: "Check" },
    { id: "notes", label: "Notes" },
  ] as const;
  let tab = $state<(typeof TABS)[number]["id"]>("check");

  function onKeydown(event: KeyboardEvent) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    const i = TABS.findIndex((t) => t.id === tab);
    const next = TABS[(i + (event.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length];
    tab = next.id;
    document.getElementById(`side-tab-${next.id}`)?.focus();
  }
</script>

<aside class="side scroll-host" aria-label="GM tools">
  <div class="side__tabs" role="tablist" aria-label="GM tools" tabindex="-1" onkeydown={onKeydown}>
    {#each TABS as t (t.id)}
      <button
        type="button"
        role="tab"
        id="side-tab-{t.id}"
        aria-selected={tab === t.id}
        aria-controls="side-panel-{t.id}"
        tabindex={tab === t.id ? 0 : -1}
        onclick={() => (tab = t.id)}>{t.label}</button
      >
    {/each}
  </div>
  <div class="side__body no-scrollbar" use:scrollCue role="tabpanel" id="side-panel-{tab}" aria-labelledby="side-tab-{tab}">
    {#if tab === "check"}
      <CheckCalculator />
    {:else}
      <SessionNotes />
    {/if}
  </div>
</aside>

<style>
  .side {
    --scroll-cue-top: 42px;
    display: flex;
    flex-direction: column;
    min-height: 0;
    border: 1px solid var(--color-line);
    border-radius: var(--radius-m);
    background: var(--color-panel);
  }
  .side__tabs {
    display: flex;
    border-bottom: 1px solid var(--color-line);
  }
  .side__tabs:focus {
    outline: none;
  }
  [role="tab"] {
    flex: 1;
    padding: 10px var(--space-3) 8px;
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
  .side__body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: var(--space-3);
  }
</style>
