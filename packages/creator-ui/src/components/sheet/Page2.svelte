<script lang="ts">
  import { COMPETENCY_BUDGET, ROMAN_LEVELS, competencyBonus, competencyCdr, competencyTotals, CREDIT_MODES, TARGET_HOURS } from "@blackbox/engines";
  import type { Character } from "@blackbox/sheet-ui";
  import SheetPage from "./SheetPage.svelte";
  import SheetPanel from "./SheetPanel.svelte";
  import { compName, sheetModel, signed } from "./model";
  import { competencyById } from "@blackbox/engines";

  let { c }: { c: Character } = $props();
  const m = $derived(sheetModel(c));
  const rows = $derived(Object.entries(m.levels).map(([id, level]) => ({ id, level, comp: competencyById(id) })));
  const spent = $derived(competencyTotals(m.comps).spent);
  const cdr = $derived(rows.reduce((n, r) => n + competencyCdr(r.comp?.complexity ?? 0, r.level), 0));
  const SLOTS = 15;
  const blanks = $derived(Math.max(0, SLOTS - rows.length));
  const hours = $derived(Object.entries(c.ledger.reduce<Record<string, number>>((acc, e) => ({ ...acc, [e.competencyId]: (acc[e.competencyId] ?? 0) + e.actualHours }), {})));
  const trainRows = $derived(Math.max(6, hours.length));
</script>

<SheetPage title="Competencies & Advancement" n={2}>
  <div class="s6">
    <SheetPanel title="Competency overview">
      <div class="f"><b>Total competencies:</b><span data-testid="p2-total">{rows.length}</span></div>
      <div class="f"><b>Competency points (unspent):</b><span data-testid="p2-unspent">{Math.max(0, COMPETENCY_BUDGET[c.setting] - spent)} of {COMPETENCY_BUDGET[c.setting]}</span></div>
      <div class="f"><b>Character CDR:</b><span data-testid="p2-cdr">{cdr}</span></div>
      <div class="f"><b>Training modifier (highest level bonus):</b><span data-testid="p2-modifier">{signed(competencyBonus(m.experience))}</span></div>
    </SheetPanel>
  </div>
  <div class="s6">
    <SheetPanel title="Advancement summary">
      <div class="row"><b>Highest competency level:</b>{#each [1, 2, 3, 4, 5] as l (l)}<span><span class="box" class:on={m.experience === l}></span>{ROMAN_LEVELS[l]}</span>{/each}</div>
      <div class="f"><b>Competencies learned (total):</b><span>{rows.length}</span></div>
      <div class="f"><b>Training in progress:</b><span>{hours.length ? hours.map(([id]) => compName(id)).join(", ") : ""}</span></div>
      <div class="f"><b>Next advancement goal:</b><span></span></div>
    </SheetPanel>
  </div>

  <div class="s12">
    <SheetPanel title="Competencies" note="Primary / active">
      <table data-testid="ps-comps">
        <thead><tr><th class="r">#</th><th>Competency</th><th>Governing skill</th><th class="r">Complexity</th><th>Level</th><th class="r">Bonus</th><th class="r">CDR</th><th>Prerequisites</th><th>Notes</th></tr></thead>
        <tbody>
          {#each rows as r, i (r.id)}
            <tr>
              <td class="r">{String(i + 1).padStart(2, "0")}</td><td>{r.comp?.name ?? r.id}</td><td>{r.comp?.skill}</td><td class="r">{r.comp?.complexity}</td>
              <td>{#each [1, 2, 3, 4, 5] as l (l)}<span class="box" class:on={r.level >= l} title={ROMAN_LEVELS[l]}></span>{/each} {ROMAN_LEVELS[r.level]}</td>
              <td class="r">{signed(competencyBonus(r.level))}</td><td class="r">{competencyCdr(r.comp?.complexity ?? 0, r.level)}</td><td class="pre">{r.comp?.prerequisites && !/^none/i.test(r.comp.prerequisites) ? r.comp.prerequisites : ""}</td><td></td>
            </tr>
          {/each}
          {#each Array.from({ length: blanks }, (_, i) => rows.length + i + 1) as n (n)}
            <tr><td class="r">{String(n).padStart(2, "0")}</td><td></td><td></td><td></td><td>{#each [1, 2, 3, 4, 5] as l (l)}<span class="box"></span>{/each}</td><td></td><td></td><td></td><td></td></tr>
          {/each}
        </tbody>
      </table>
    </SheetPanel>
  </div>

  <div class="s7">
    <SheetPanel title="Training and development">
      <table data-testid="ps-training">
        <thead><tr><th>Competency / course</th><th class="r">Hours logged</th><th>Progress / assessments</th></tr></thead>
        <tbody>
          {#each hours as [id, h] (id)}<tr><td>{compName(id)}</td><td class="r">{h}</td><td>{c.assessments.filter((a) => a.competencyId === id).map((a) => `${ROMAN_LEVELS[a.level]} ${a.result}`).join(", ")}</td></tr>{/each}
          {#each Array.from({ length: Math.max(0, trainRows - hours.length) }) as _, i (i)}<tr><td></td><td></td><td></td></tr>{/each}
        </tbody>
      </table>
    </SheetPanel>
  </div>
  <div class="s5">
    <SheetPanel title="Competency levels" note="Reference">
      <table>
        <thead><tr><th>Level</th><th class="r">Bonus</th></tr></thead>
        <tbody>{#each [1, 2, 3, 4, 5] as l (l)}<tr><td>{ROMAN_LEVELS[l]}</td><td class="r">{signed(competencyBonus(l))}</td></tr>{/each}</tbody>
      </table>
      <p class="muted">CDR of a competency = 100 × complexity × (2<sup>level</sup> − 1).</p>
    </SheetPanel>
  </div>

  <div class="s6">
    <SheetPanel title="Training credit modes" note="Effective hours = actual hours x mode; modes never stack">
      <table data-testid="p2-modes">
        <thead><tr><th>Mode</th><th class="r">Credit</th></tr></thead>
        <tbody>{#each CREDIT_MODES as m (m.id)}<tr><td>{m.label}{m.needsGm ? " (GM approval)" : ""}</td><td class="r">{m.multiplier.toFixed(2)}x</td></tr>{/each}</tbody>
      </table>
    </SheetPanel>
  </div>
  <div class="s6">
    <SheetPanel title="Effective hours to reach each level" note="Hours only allow an assessment attempt">
      <table data-testid="p2-hours">
        <thead><tr><th>Complexity</th>{#each [1, 2, 3, 4, 5] as l (l)}<th class="r">{ROMAN_LEVELS[l]}</th>{/each}</tr></thead>
        <tbody>{#each TARGET_HOURS as hrs, ci (ci)}<tr><td>{ci + 1}</td>{#each hrs as h, i (i)}<td class="r">{h.toLocaleString("en-US")}</td>{/each}</tr>{/each}</tbody>
      </table>
    </SheetPanel>
  </div>

  <div class="s12">
    <SheetPanel title="Qualifications and notes">
      <div class="lines"></div>
    </SheetPanel>
  </div>
</SheetPage>

<style>
  .pre { font-size: 9px; }
  .muted { margin: 4px 0 0; font-size: 10px; }
</style>
