<script lang="ts">
  /**
   * Missions & Jobs. Only the GM creates jobs; this board shows what GM Command shares with this character, works offline from
   * the last confirmed copy, and queues applications with stable ids. Rewards are whatever the GM wrote, never calculated here.
   */
  import { useOs } from "../lib/context";
  import { nav } from "../lib/nav.svelte";
  import type { PlayerMission } from "@blackbox/engines";

  const os = useOs();
  let tab = $state<"board" | "mine" | "past">("board");
  let openId = $state("");
  let note = $state("");
  let error = $state("");

  const jobs = $derived(os.view?.missions);
  const board = $derived((jobs ?? []).filter((m) => m.status === "open" && m.mine !== "assigned"));
  const mine = $derived((jobs ?? []).filter((m) => m.status === "open" && m.mine === "assigned"));
  const past = $derived((jobs ?? []).filter((m) => m.status !== "open" && m.mine !== "none"));
  const list = $derived(tab === "board" ? board : tab === "mine" ? mine : past);
  const open = $derived((jobs ?? []).find((m) => m.id === openId));
  const waiting = (m: PlayerMission) => os.submissions.find((s) => s.kind === "mission-apply" && s.env.payload.missionId === m.id && s.status !== "rejected");
  const statusOf = (m: PlayerMission) => {
    const w = waiting(m);
    if (m.mine === "assigned") return "You are on this job";
    if (m.mine === "declined") return "The GM did not take you on";
    if (m.mine === "applied" || w) return w?.status === "queued" ? "Application waiting to reach GM Command" : "Applied: waiting for the GM";
    return "";
  };
  function apply(m: PlayerMission) {
    error = os.apply({ id: m.id, title: m.title }, note);
    if (!error) note = "";
  }
  const day = $derived(os.view?.sync?.day);
</script>

<main class="missions" data-testid="missions-section">
  {#if !os.profile}
    <section class="card" data-testid="missions-unlinked">
      <h2>Missions & Jobs</h2>
      <p>Jobs come from your GM. Link this character to GM Command to see the board and apply.</p>
      <button class="primary" data-testid="missions-link" onclick={() => nav.open("settings", "add-profile")}>Link to GM Command</button>
    </section>
  {:else if jobs === undefined}
    <section class="card" data-testid="missions-old">
      <h2>Missions & Jobs</h2>
      <p>The GM Command you are linked to does not share jobs yet. Update GM Command to see the board.</p>
    </section>
  {:else if open}
    <button class="chip" data-testid="mission-back" onclick={() => { openId = ""; error = ""; }}>Back to the board</button>
    <article class="card" data-testid="mission-detail">
      <h2>{open.title}</h2>
      <p class="muted">{[open.where, open.client].filter(Boolean).join(" · ")}</p>
      {#if open.summary}<p>{open.summary}</p>{/if}
      {#if open.stakes}<p><strong>Stakes and deadline:</strong> {open.stakes}</p>{/if}
      {#if open.deadlineDay}<p><strong>Deadline:</strong> day {open.deadlineDay}{day !== undefined ? ` (today is day ${day})` : ""}</p>{/if}
      {#if open.approaches.length}<p><strong>Ways to go about it:</strong> {open.approaches.join(", ")}. Any approach is open to you.</p>{/if}
      {#if open.pay}<p><strong>Offered:</strong> {open.pay}</p>{/if}
      {#if open.outcome}<p><strong>Outcome:</strong> {open.outcome}</p>{/if}
      {#if open.status !== "open"}<p class="muted" data-testid="mission-closed">{open.status === "withdrawn" ? "The GM withdrew this job." : "This job is closed."}{open.paid ? " You were paid." : ""}</p>{/if}
      {#if statusOf(open)}<p class="status" data-testid="mission-status">{statusOf(open)}</p>{/if}
      {#if open.status === "open" && open.mine === "none" && !waiting(open)}
        <label>A note for the GM (optional)<textarea rows="3" data-testid="mission-note" bind:value={note}></textarea></label>
        <button class="primary" data-testid="mission-apply" onclick={() => apply(open)}>Apply</button>
        <p class="muted">You can also decline, negotiate or do something else: the board offers choices, not orders. Your GM decides who takes the job.</p>
      {/if}
      {#if error}<p class="error" role="alert" data-testid="mission-error">{error}</p>{/if}
    </article>
  {:else}
    <nav class="tabs" aria-label="Jobs">
      <button class="chip" aria-pressed={tab === "board"} data-testid="tab-board" onclick={() => (tab = "board")}>Board ({board.length})</button>
      <button class="chip" aria-pressed={tab === "mine"} data-testid="tab-mine" onclick={() => (tab = "mine")}>My jobs ({mine.length})</button>
      <button class="chip" aria-pressed={tab === "past"} data-testid="tab-past" onclick={() => (tab = "past")}>Past ({past.length})</button>
    </nav>
    {#if os.link !== "connected"}<p class="muted">Showing what GM Command last confirmed. Applications are sent when it is reachable.</p>{/if}
    {#if !list.length}<p class="muted" data-testid="missions-empty">{tab === "board" ? "No jobs on the board right now." : tab === "mine" ? "You are not on any job." : "Nothing here yet."}</p>{/if}
    <ul class="list">
      {#each list as m (m.id)}
        <li data-testid="mission-item"><button class="row" onclick={() => (openId = m.id)}>
          <strong>{m.title}</strong>
          <span class="muted">{[m.where, m.client].filter(Boolean).join(" · ")}</span>
          {#if statusOf(m)}<span class="status">{statusOf(m)}</span>{/if}
        </button></li>
      {/each}
    </ul>
  {/if}
</main>

<style>
  .missions { max-width: 720px; margin: 0 auto; padding: 16px; display: grid; gap: 12px; align-content: start; }
  h2 { margin: 0; font-size: var(--text-lg); }
  p { margin: 0; }
  .card { background: var(--color-panel); border: 1px solid var(--color-line); border-radius: 8px; padding: 12px; display: grid; gap: 8px; }
  .muted { color: var(--color-text-muted); font-size: var(--text-sm); }
  .status { font-size: var(--text-sm); border-left: 3px solid var(--accent-text); padding-left: 8px; }
  .error { color: var(--color-critical); }
  .tabs { display: flex; gap: 6px; flex-wrap: wrap; }
  .chip, .primary { border: 1px solid var(--color-line); background: var(--color-panel-raised); color: var(--color-text); border-radius: 6px; padding: 8px 12px; cursor: pointer; font: inherit; }
  .chip[aria-pressed="true"], .primary { border-color: var(--accent-text); }
  .list { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
  .row { width: 100%; text-align: left; display: grid; gap: 2px; background: var(--color-panel); color: var(--color-text); border: 1px solid var(--color-line); border-radius: 6px; padding: 10px 12px; cursor: pointer; font: inherit; }
  label { display: grid; gap: 2px; font-size: var(--text-sm); }
  textarea { background: var(--color-bg); color: var(--color-text); border: 1px solid var(--color-line); border-radius: 6px; padding: 8px; font: inherit; width: 100%; box-sizing: border-box; resize: vertical; }
</style>
