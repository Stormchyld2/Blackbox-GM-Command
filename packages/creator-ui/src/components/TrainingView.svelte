<script lang="ts">
  import { COMPETENCIES, CREDIT_MODES, ROMAN_LEVELS, advanceIssues, competencyById, creditMode, effectiveHours, prerequisitesOf, progressFor, validateEntry, type CreditModeId } from "@blackbox/engines";
  import { levelsOf, type Character } from "@blackbox/sheet-ui";
  import { characters, session } from "../lib/creator.svelte";
  import { cardLabels } from "../lib/cards";

  let { c }: { c: Character } = $props();
  const levels = $derived(levelsOf(c));
  const today = new Date().toISOString().slice(0, 10);

  // New ledger entry.
  let find = $state("");
  let form = $state({ competencyId: "", date: today, source: "", actualHours: 1, mode: "study" as CreditModeId, evidence: "", approver: "", gmApproved: false });
  let problems = $state<string[]>([]);
  const choices = $derived(
    COMPETENCIES.filter((x) => (find ? `${x.name} ${x.id}`.toLowerCase().includes(find.toLowerCase()) : (levels[x.id] ?? 0) > 0)).slice(0, 40),
  );
  const nextLevel = $derived(form.competencyId ? (levels[form.competencyId] ?? 0) + 1 : 0);
  const draft = $derived({ ...form, level: nextLevel });
  const draftIssues = $derived(form.competencyId ? validateEntry({ id: "draft", ...draft }, c.ledger) : []);

  function add() {
    const issues = characters.logTraining(c.id, { ...draft });
    problems = issues.filter((i) => i.severity === "error").map((i) => i.message);
    if (!problems.length) form = { ...form, evidence: "", actualHours: 1 };
  }

  // Projects in progress: competencies with logged hours toward a level not yet earned.
  const projects = $derived(
    [...new Set(c.ledger.map((e) => e.competencyId))].map((id) => {
      const current = levels[id] ?? 0;
      const target = current + 1;
      const progress = progressFor(c.ledger, id, target);
      const blockers = advanceIssues({ competencyId: id, currentLevel: current, targetLevel: target, entries: c.ledger, levelOf: (x) => levels[x] ?? 0 });
      return { id, competency: competencyById(id), current, target, progress, blockers };
    }).filter((p) => p.target <= 5),
  );

  let notes = $state<Record<string, string>>({});
  let overrides = $state<Record<string, boolean>>({});
  let assessErrors = $state<Record<string, string[]>>({});
  function assess(id: string, level: number, result: "pass" | "fail") {
    assessErrors[id] = characters.assess(c.id, { competencyId: id, level, result, note: notes[id] ?? "", override: !!overrides[id] });
    if (!assessErrors[id].length) { notes[id] = ""; overrides[id] = false; }
  }
  const pct = (e: number, t: number) => Math.min(100, t ? (e / t) * 100 : 0);
  const fmt = (n: number) => String(Math.round(n * 100) / 100);
</script>

<div class="train" data-testid="training-view">
  <h2>Training ledger</h2>
  <p class="hint">Hours are credited in effective hours (actual hours × the credit mode, no stacking). They make you eligible to attempt an assessment; they never raise a level on their own. Failed assessments keep every hour.</p>

  <fieldset class="entry" data-testid="ledger-form">
    <legend>Log training time</legend>
    <div class="row">
      <label>Find competency<input data-testid="train-find" placeholder="Name or ID (blank: yours)" bind:value={find} /></label>
      <label>Competency
        <select data-testid="train-competency" bind:value={form.competencyId}>
          <option value="">Choose…</option>
          {#each choices as x (x.id)}<option value={x.id}>{x.name} ({x.id}, now {ROMAN_LEVELS[levels[x.id] ?? 0]})</option>{/each}
        </select>
      </label>
      <label>Date<input type="date" data-testid="train-date" bind:value={form.date} /></label>
      <label>Actual hours<input type="number" min="0" step="0.25" data-testid="train-hours" bind:value={form.actualHours} /></label>
    </div>
    <div class="row">
      <label>Credit mode
        <select data-testid="train-mode" bind:value={form.mode}>
          {#each CREDIT_MODES as m (m.id)}<option value={m.id}>{m.multiplier.toFixed(2)}× {m.label}</option>{/each}
        </select>
      </label>
      <label>Source<input data-testid="train-source" placeholder="downtime, travel, fieldwork…" bind:value={form.source} /></label>
      <label>Evidence<input data-testid="train-evidence" placeholder="what was practised" bind:value={form.evidence} /></label>
      <label>Approver<input data-testid="train-approver" bind:value={form.approver} /></label>
    </div>
    {#if creditMode(form.mode)?.needsGm}
      <label class="check"><input type="checkbox" data-testid="train-gm" disabled={!session.gm} bind:checked={form.gmApproved} /> Advance GM approval given{session.gm ? "" : " (turn on GM mode)"}</label>
    {/if}
    <div class="row">
      <button type="button" class="primary" data-testid="train-add" disabled={!form.competencyId} onclick={add}>Add to ledger</button>
      {#if form.competencyId}<span class="hint">Working toward level {ROMAN_LEVELS[nextLevel]} · {fmt(effectiveHours({ actualHours: form.actualHours || 0, mode: form.mode }))} effective hours.</span>{/if}
    </div>
    {#if problems.length || draftIssues.length}
      <ul class="issues" data-testid="train-issues">{#each (problems.length ? problems : draftIssues.map((i) => i.message)) as m (m)}<li>{m}</li>{/each}</ul>
    {/if}
  </fieldset>

  <h3>Projects</h3>
  {#if !projects.length}<p class="hint">No hours logged yet.</p>{/if}
  {#each projects as p (p.id)}
    <section class="project" data-testid="project-{p.id}">
      <header>
        <strong>{p.competency?.name ?? p.id}</strong> <small>({p.id}, complexity {p.competency?.complexity})</small>
        <span>level {ROMAN_LEVELS[p.current]} → {ROMAN_LEVELS[p.target]}</span>
      </header>
      <div class="bar" role="progressbar" aria-valuenow={Math.round(pct(p.progress.effective, p.progress.target))} aria-valuemin="0" aria-valuemax="100"><span style="width: {pct(p.progress.effective, p.progress.target)}%"></span></div>
      <p data-testid="progress-{p.id}">{fmt(p.progress.effective)} of {p.progress.target} effective hours.
        {#if p.progress.eligible}<strong data-testid="eligible-{p.id}">Eligible to attempt assessment.</strong>{:else}{fmt(p.progress.remaining)} to go.{/if}</p>
      {#if prerequisitesOf(p.id).length}
        <p class="hint">Prerequisites at this target: {prerequisitesOf(p.id).map((q) => `${q.id} ${q.name}`).join("; ")}.</p>
      {/if}
      {#if p.blockers.length}
        <ul class="issues" data-testid="blockers-{p.id}">{#each p.blockers as m (m)}<li>{m}</li>{/each}</ul>
      {/if}
      {#if session.gm}
        <div class="row assess">
          <label>Assessment note<input data-testid="assess-note-{p.id}" bind:value={notes[p.id]} /></label>
          {#if p.blockers.length}<label class="check"><input type="checkbox" data-testid="assess-override-{p.id}" bind:checked={overrides[p.id]} /> GM override</label>{/if}
          <button type="button" class="primary" data-testid="assess-pass-{p.id}" onclick={() => assess(p.id, p.target, "pass")}>Passed</button>
          <button type="button" class="plain" data-testid="assess-fail-{p.id}" onclick={() => assess(p.id, p.target, "fail")}>Failed</button>
        </div>
        {#if assessErrors[p.id]?.length}<ul class="issues" data-testid="assess-errors-{p.id}">{#each assessErrors[p.id] as m (m)}<li>{m}</li>{/each}</ul>{/if}
      {:else if p.progress.eligible}
        <p class="hint">Ask the GM to run the assessment (GM mode).</p>
      {/if}
    </section>
  {/each}

  <h3>Ledger</h3>
  {#if c.ledger.length}
    <div class="scroll">
      <table class="cards" data-testid="ledger-table" use:cardLabels>
        <thead><tr><th>Date</th><th>Competency</th><th>To</th><th class="r">Actual</th><th>Mode</th><th class="r">Effective</th><th>Source</th><th>Evidence</th><th></th></tr></thead>
        <tbody>
          {#each c.ledger as e (e.id)}
            <tr>
              <td>{e.date}</td><td>{competencyById(e.competencyId)?.name}</td><td>{ROMAN_LEVELS[e.level]}</td><td class="r">{e.actualHours}</td>
              <td>{creditMode(e.mode)?.multiplier.toFixed(2)}×</td><td class="r">{fmt(effectiveHours(e))}</td><td>{e.source}</td><td>{e.evidence}</td>
              <td>{#if (c.advanced[e.competencyId] ?? 0) < e.level}<button type="button" class="plain" aria-label="Remove entry" onclick={() => characters.removeTraining(c.id, e.id)}>Remove</button>{/if}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {:else}<p class="hint">Empty.</p>{/if}

  <h3>History</h3>
  {#if c.history.length}
    <ul class="history" data-testid="history">
      {#each [...c.history].reverse() as h (h.id)}
        <li><b>{h.date}</b> · {h.kind === "gm-fix" ? "GM fix" : h.kind === "assessment" ? "Assessment" : h.kind === "aging-review" ? "Aging review" : h.kind === "skill-check" ? "Skill check" : h.kind === "attribute-check" ? "Attribute check" : "Play started"} (version {h.version}){#if h.changes.length}: {h.changes.join("; ")}{/if}{#if h.note}. Note: {h.note}{/if}</li>
      {/each}
    </ul>
  {:else}<p class="hint">Nothing yet.</p>{/if}
</div>

<style>
  .train { display: grid; gap: var(--space-3); }
  h2 { margin: 0; font-size: 1.1rem; text-transform: uppercase; letter-spacing: 0.1em; }
  h3 { margin: var(--space-2) 0 0; font-size: var(--text-sm); text-transform: uppercase; letter-spacing: 0.12em; border-bottom: 2px solid var(--ink); }
  .hint { margin: 0; color: var(--ink-muted); font-size: var(--text-sm); }
  fieldset { border: 1px solid var(--rule); padding: var(--space-3); display: grid; gap: var(--space-2); }
  .row { display: flex; gap: var(--space-2); flex-wrap: wrap; align-items: end; }
  label { display: grid; gap: 2px; font-size: var(--text-sm); color: var(--ink-muted); }
  label.check { display: flex; gap: 6px; align-items: center; color: var(--ink); }
  input, select { padding: 6px; font: inherit; border: 1px solid var(--rule); background: var(--paper); color: var(--ink); }
  .issues { margin: 0; padding-left: 18px; color: var(--accent-text); font-size: var(--text-sm); }
  .project { border: 1px solid var(--rule); padding: var(--space-3); background: var(--paper); display: grid; gap: 6px; }
  .project header { display: flex; gap: var(--space-2); justify-content: space-between; flex-wrap: wrap; }
  .project p { margin: 0; font-size: var(--text-sm); }
  .bar { height: 8px; background: var(--rule-soft); }
  .bar span { display: block; height: 100%; background: var(--accent); }
  .scroll { overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; font-size: var(--text-sm); }
  th, td { padding: 3px 6px; border-bottom: 1px solid var(--rule-soft); text-align: left; }
  .r { text-align: right; }
  .history { margin: 0; padding-left: 18px; font-size: var(--text-sm); display: grid; gap: 4px; }
</style>
