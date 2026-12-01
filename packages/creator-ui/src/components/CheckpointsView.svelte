<script lang="ts">
  /**
   * Advancement checkpoints (F10B, Proposed): skill marks and their rolls, downtime practice
   * hours, and the monthly attribute checkpoint. The app computes every result from the rolls
   * (typed from physical dice or rolled here) and never invents one; a missing die leaves it pending.
   */
  import {
    ATTRIBUTES, ATTRIBUTE_MIN_DAYS, ATTRIBUTE_MIN_HOURS, HOURS_PER_MARK, SKILLS, SKILL_CAP, attributeChance, attributeCheckIssues, marksFromHours, resolveAttributeCheck, resolveSkillCheck,
  } from "@blackbox/engines";
  import { currentSkillLines, effectiveAttributesOf, openMarks, type Character } from "@blackbox/sheet-ui";
  import { characters, session } from "../lib/creator.svelte";
  import { rng } from "../lib/dice";
  import { cardLabels } from "../lib/cards";

  let { c }: { c: Character } = $props();
  const today = new Date().toISOString().slice(0, 10);
  const lines = $derived(currentSkillLines(c));
  const valueOf = (skill: string) => lines.find((l) => l.skill.name === skill)?.total ?? 0;
  const attrs = $derived(effectiveAttributesOf(c));

  // ---- marks ----
  let mark = $state({ skill: SKILLS[0].name, evidence: "", date: today });
  let markErrors = $state<string[]>([]);
  function addMark() {
    markErrors = characters.addMark(c.id, mark);
    if (!markErrors.length) mark = { ...mark, evidence: "" };
  }
  let practice = $state({ skill: SKILLS[0].name, hours: 0, evidence: "", date: today });
  let practiceErrors = $state<string[]>([]);
  let practiceNote = $state("");
  function addPractice() {
    const r = characters.addPractice(c.id, practice);
    practiceErrors = r.errors;
    practiceNote = r.errors.length ? "" : `${r.marks} mark${r.marks === 1 ? "" : "s"} earned; ${r.carry} of ${HOURS_PER_MARK} hours carried toward the next.`;
    if (!r.errors.length) practice = { ...practice, hours: 0, evidence: "" };
  }

  // ---- resolving the next mark ----
  const open = $derived(openMarks(c));
  const next = $derived(open[0]);
  let d100 = $state<number | null>(null);
  let d20 = $state<number | null>(null);
  let resolveErrors = $state<string[]>([]);
  let resolved = $state("");
  const nextBefore = $derived(next ? valueOf(next.skill) : 0);
  const preview = $derived(next ? resolveSkillCheck({ before: nextBefore, d100, d20: d100 !== null && d100 > nextBefore ? d20 : d20 !== null ? d20 : null }) : null);
  const needsD20 = $derived(next !== undefined && d100 !== null && d100 > nextBefore && nextBefore < SKILL_CAP);
  function rollForMe() {
    d100 = rng.roll(100);
    d20 = d100 > nextBefore && nextBefore < SKILL_CAP ? rng.roll(20) : null;
  }
  function record() {
    if (!next) return;
    const r = characters.resolveMark(c.id, next.id, d100, needsD20 ? d20 : null);
    resolveErrors = r.errors;
    resolved = r.summary ?? "";
    if (!r.errors.length) { d100 = null; d20 = null; }
  }
  const previewText = $derived.by(() => {
    const p = preview;
    if (!p) return "";
    if (p.status === "no-roll") return `${next?.skill} is at ${p.before}: no roll needed.`;
    if (p.status === "pending") return p.need === "d100" ? "Enter or roll the D100." : `D100 beat ${p.before}: now the D20 for the increase.`;
    if (p.status === "invalid") return p.error;
    if (p.status === "failed") return `D100 ${p.d100} does not beat ${p.before}: the mark is spent, no change.`;
    return `D100 ${p.d100} beats ${p.before}; D20 ${p.d20} gives +${p.increase}: ${p.before} to ${p.after}.`;
  });
  const canRecord = $derived(!!preview && (preview.status === "no-roll" || preview.status === "failed" || preview.status === "advanced"));

  // ---- attribute checkpoint ----
  let attr = $state({ attribute: "STR" as string, month: today.slice(0, 7), date: today, hours: 0, evidence: "", approval: "", d100: null as number | null });
  let attrErrors = $state<string[]>([]);
  let attrResult = $state("");
  const attrBefore = $derived(attrs[attr.attribute as keyof typeof attrs] ?? 0);
  const attrIssues = $derived(attributeCheckIssues({ ...attr }, c.attributeChecks));
  const attrPreview = $derived(resolveAttributeCheck(attrBefore, attr.d100));
  const attrPreviewText = $derived(
    attrPreview.status === "pending" ? `Chance to rise: ${attributeChance(attrBefore)} in 100. Enter or roll the D100.`
    : attrPreview.status === "invalid" ? attrPreview.error
    : attrPreview.status === "advanced" ? `D100 ${attrPreview.d100} beats ${attrPreview.before}: ${attr.attribute} ${attrPreview.before} to ${attrPreview.after}.`
    : `D100 ${attrPreview.d100} does not beat ${attrPreview.before}: no change, and the month is used.`,
  );
  function recordAttribute() {
    const r = characters.checkAttribute(c.id, { ...attr });
    attrErrors = r.errors;
    attrResult = r.summary ?? "";
    if (!r.errors.length) attr = { ...attr, evidence: "", hours: 0, d100: null };
  }
  const fmtCheck = (k: { before: number; after: number }) => (k.after > k.before ? `${k.before} to ${k.after}` : `stays ${k.before}`);
</script>

<div class="cp" data-testid="checkpoints-view">
  <h2>Advancement checkpoints</h2>
  <p class="hint">Rules: F10B (Proposed; playtest required). Marks come from a meaningful scenario (one per skill used with stakes or feedback) or from each completed {HOURS_PER_MARK} active hours of nonroutine practice. Each mark gets one D100 against the skill's current value: strictly above succeeds, then a D20 gives +1 to +4, never past {SKILL_CAP}. No modifiers. Marks resolve oldest first. The app computes the result from the dice and never invents a roll.</p>

  <fieldset class="box" data-testid="mark-form">
    <legend>Add a scenario mark</legend>
    <div class="row">
      <label>Skill<select data-testid="mark-skill" bind:value={mark.skill}>{#each SKILLS as s (s.name)}<option>{s.name}</option>{/each}</select></label>
      <label>Date<input data-testid="mark-date" bind:value={mark.date} /></label>
      <label class="wide">What happened (stakes or feedback)<input data-testid="mark-evidence" bind:value={mark.evidence} /></label>
      <button type="button" class="plain" data-testid="mark-add" onclick={addMark}>Add mark</button>
    </div>
    {#if markErrors.length}<ul class="issues" data-testid="mark-errors">{#each markErrors as m (m)}<li>{m}</li>{/each}</ul>{/if}
  </fieldset>

  <fieldset class="box" data-testid="practice-form">
    <legend>Log downtime practice</legend>
    <div class="row">
      <label>Skill<select data-testid="practice-skill" bind:value={practice.skill}>{#each SKILLS as s (s.name)}<option>{s.name}</option>{/each}</select></label>
      <label>Active hours<input type="number" min="1" data-testid="practice-hours" value={practice.hours} oninput={(e) => (practice.hours = e.currentTarget.valueAsNumber || 0)} /></label>
      <label>Date<input data-testid="practice-date" bind:value={practice.date} /></label>
      <label class="wide">What was practiced (nonroutine)<input data-testid="practice-evidence" bind:value={practice.evidence} /></label>
      <button type="button" class="plain" data-testid="practice-add" onclick={addPractice}>Log hours</button>
    </div>
    {#if practiceErrors.length}<ul class="issues" data-testid="practice-errors">{#each practiceErrors as m (m)}<li>{m}</li>{/each}</ul>{/if}
    {#if practiceNote}<p class="hint" data-testid="practice-note">{practiceNote}</p>{/if}
    {#if Object.keys(c.practice).length}
      <p class="hint" data-testid="practice-carry">Practice so far: {Object.entries(c.practice).map(([s, h]) => `${s} ${h} h (${marksFromHours(h).carry} carried)`).join("; ")}.</p>
    {/if}
  </fieldset>

  <fieldset class="box" data-testid="resolve-box">
    <legend>Open marks ({open.length})</legend>
    {#if !next}
      <p class="hint" data-testid="no-marks">No open marks.</p>
    {:else}
      <ol class="marks" data-testid="mark-list">
        {#each open as m, i (m.id)}
          <li class:first={i === 0} data-testid="open-mark"><strong>{m.skill}</strong> {valueOf(m.skill)} <span class="hint">{m.source}, {m.date}: {m.evidence}</span>{#if i > 0} <em class="hint">waits its turn</em>{/if}</li>
        {/each}
      </ol>
      <div class="row" data-testid="resolve-form">
        <strong>Next: {next.skill} at {nextBefore}</strong>
        {#if nextBefore < SKILL_CAP}
          <label>D100<input type="number" min="1" max="100" data-testid="roll-d100" value={d100 ?? ""} oninput={(e) => { d100 = Number.isNaN(e.currentTarget.valueAsNumber) ? null : e.currentTarget.valueAsNumber; }} /></label>
          {#if needsD20}<label>D20<input type="number" min="1" max="20" data-testid="roll-d20" value={d20 ?? ""} oninput={(e) => { d20 = Number.isNaN(e.currentTarget.valueAsNumber) ? null : e.currentTarget.valueAsNumber; }} /></label>{/if}
          <button type="button" class="plain" data-testid="roll-for-me" onclick={rollForMe}>Roll for me</button>
        {/if}
        <button type="button" class="primary" data-testid="record-mark" disabled={!canRecord} onclick={record}>Record result</button>
      </div>
      <p class="hint" data-testid="roll-preview">{previewText}</p>
    {/if}
    {#if resolveErrors.length}<ul class="issues" data-testid="resolve-errors">{#each resolveErrors as m (m)}<li>{m}</li>{/each}</ul>{/if}
    {#if resolved}<p class="ok" data-testid="resolve-result">{resolved}</p>{/if}
  </fieldset>

  {#if c.skillChecks.length}
    <table class="t cards" data-testid="skill-check-log" use:cardLabels>
      <thead><tr><th>Date</th><th>Skill</th><th class="r">D100</th><th class="r">D20</th><th class="r">Result</th></tr></thead>
      <tbody>{#each [...c.skillChecks].reverse() as k (k.id)}<tr><td>{k.date}</td><td>{k.skill}</td><td class="r">{k.d100 ?? "none"}</td><td class="r">{k.d20 ?? ""}</td><td class="r">{k.increase > 0 ? `${k.before} to ${k.after}` : `stays ${k.before}`}</td></tr>{/each}</tbody>
    </table>
  {/if}

  <fieldset class="box" data-testid="attribute-form">
    <legend>Attribute checkpoint (once a month, GM approves)</legend>
    <p class="hint">Needs documented work with one attribute for at least {ATTRIBUTE_MIN_DAYS} in-world days, at least {ATTRIBUTE_MIN_HOURS} active hours, GM approval, and no other attribute checkpoint in the month. A D100 strictly above the attribute gives +1 (ceiling 100). A failure uses up the month and its evidence.</p>
    <div class="row">
      <label>Attribute<select data-testid="attr-pick" bind:value={attr.attribute}>{#each ATTRIBUTES as a (a)}<option value={a}>{a} ({attrs[a]})</option>{/each}</select></label>
      <label>Month<input data-testid="attr-month" bind:value={attr.month} /></label>
      <label>Date<input data-testid="attr-date" bind:value={attr.date} /></label>
      <label>Active hours<input type="number" min="0" data-testid="attr-hours" value={attr.hours} oninput={(e) => (attr.hours = e.currentTarget.valueAsNumber || 0)} /></label>
      <label class="wide">Evidence of the work<input data-testid="attr-evidence" bind:value={attr.evidence} /></label>
      <label>GM approval (who)<input data-testid="attr-approval" disabled={!session.gm} placeholder={session.gm ? "" : "GM mode needed"} bind:value={attr.approval} /></label>
      <label>D100<input type="number" min="1" max="100" data-testid="attr-d100" value={attr.d100 ?? ""} oninput={(e) => { attr.d100 = Number.isNaN(e.currentTarget.valueAsNumber) ? null : e.currentTarget.valueAsNumber; }} /></label>
      <button type="button" class="plain" data-testid="attr-roll" onclick={() => (attr.d100 = rng.roll(100))}>Roll for me</button>
      <button type="button" class="primary" data-testid="attr-record" disabled={attrIssues.length > 0 || attrPreview.status === "pending" || attrPreview.status === "invalid"} onclick={recordAttribute}>Record checkpoint</button>
    </div>
    {#if attrIssues.length}<ul class="issues" data-testid="attr-issues">{#each attrIssues as m (m)}<li>{m}</li>{/each}</ul>{/if}
    <p class="hint" data-testid="attr-preview">{attrPreviewText}</p>
    {#if attrErrors.length}<ul class="issues" data-testid="attr-errors">{#each attrErrors as m (m)}<li>{m}</li>{/each}</ul>{/if}
    {#if attrResult}<p class="ok" data-testid="attr-result">{attrResult}</p>{/if}
  </fieldset>

  {#if c.attributeChecks.length}
    <table class="t cards" data-testid="attr-check-log" use:cardLabels>
      <thead><tr><th>Month</th><th>Attribute</th><th class="r">D100</th><th class="r">Result</th><th>Approved by</th></tr></thead>
      <tbody>{#each [...c.attributeChecks].reverse() as k (k.id)}<tr><td>{k.month}</td><td>{k.attribute}</td><td class="r">{k.d100}</td><td class="r">{fmtCheck(k)}</td><td>{k.approval}</td></tr>{/each}</tbody>
    </table>
  {/if}
</div>

<style>
  .cp { display: grid; gap: var(--space-3); margin-top: var(--space-4); }
  .cp h2 { margin: 0; font-size: 1.1rem; text-transform: uppercase; letter-spacing: 0.1em; }
  .hint { margin: 0; color: var(--ink-muted); font-size: var(--text-sm); }
  .ok { margin: 0; color: var(--ok); font-weight: 600; }
  .box { border: 1px solid var(--rule); padding: var(--space-3); display: grid; gap: var(--space-2); }
  .row { display: flex; gap: var(--space-2); align-items: end; flex-wrap: wrap; }
  .row label { display: grid; gap: 2px; font-size: var(--text-xs); color: var(--ink-muted); font-weight: 600; }
  .row label.wide { flex: 1; min-width: 200px; }
  .row input, .row select { padding: 6px; font: inherit; border: 1px solid var(--rule); background: var(--paper-raised); color: var(--ink); min-width: 0; }
  .issues { margin: 0; padding-left: 18px; color: var(--accent-text); font-size: var(--text-sm); }
  .marks { margin: 0; padding-left: 20px; font-size: var(--text-sm); }
  .marks .first { font-weight: 700; }
  table { border-collapse: collapse; font-size: var(--text-sm); width: 100%; }
  th, td { padding: 3px 6px; border-bottom: 1px solid var(--rule-soft); text-align: left; }
  .r { text-align: right; }
</style>
