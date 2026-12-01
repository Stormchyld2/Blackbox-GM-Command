<script lang="ts">
  import { COMPETENCIES, COMPETENCY_BUDGET, ROMAN_LEVELS, capacityFor, competencyById, competencyLines, competencyTotals, occupationById, prerequisitesOf } from "@blackbox/engines";
  import { characters } from "../lib/creator.svelte";
  import { competencyFindings } from "../lib/wizard";
  import { cardLabels } from "../lib/cards";
  import { affordableLevel } from "../lib/limits";
  import { pickIndex, rollContext, type RollFill } from "../lib/rollContext.svelte";

  const c = $derived(characters.selected);
  const grants = $derived(occupationById(c?.occupationId ?? "")?.grants ?? []);
  const lines = $derived(c ? competencyLines({ grants, excluded: c.excluded, personal: c.competencies }) : []);
  const totals = $derived(competencyTotals(lines));
  const slots = $derived(c ? capacityFor(totals.cdr, c.setting) : null);
  const budget = $derived(c ? COMPETENCY_BUDGET[c.setting] : 0);
  const prereqNotes = $derived(c ? competencyFindings(c).filter((f) => / needs /.test(f.message)) : []);
  /** Prerequisites a level I pick still lacks (names), from the competencies held now. */
  const missing = (id: string) => prerequisitesOf(id).filter((p) => !lines.some((l) => l.id === p.id && l.level >= 1));

  let tier = $state<"" | "general" | "occupational">("");
  let text = $state("");
  const matches = $derived(
    COMPETENCIES.filter((x) => (!tier || x.tier === tier) && (!text || `${x.name} ${x.id} ${x.skill}`.toLowerCase().includes(text.toLowerCase())) && !(c && (c.competencies[x.id] || lines.some((l) => l.id === x.id)))),
  );
  const shown = $derived(matches);

  // A D100 may pick one competency the character can afford at level I from the current list: a convenience, not a rule.
  $effect(() => {
    const fill: RollFill = {
      label: "random competency",
      apply(total) {
        const ch = characters.selected;
        const pool = matches.filter((x) => totals.spent + x.complexity <= budget && missing(x.id).length === 0);
        if (!ch || !pool.length) return () => {};
        const pick = pool[pickIndex(total, pool.length)];
        characters.setCompetency(ch.id, pick.id, 1);
        return () => characters.setCompetency(ch.id, pick.id, 0);
      },
    };
    rollContext.set(fill);
    return () => rollContext.clear(fill);
  });
</script>

{#if c}
  <p class="budget" data-testid="comp-budget"><strong class:bad={totals.spent > budget}>{totals.spent}/{budget}</strong> points · CDR {totals.cdr}</p>
  {#if slots}
    <p class="note" data-testid="comp-slots">Slots: {slots.capacity}. {#if slots.next !== null}Next slot at CDR {slots.next}, {slots.remaining} to go.{:else}Maximum slots reached.{/if}</p>
  {/if}

  {#if prereqNotes.length}
    <ul class="prereq" data-testid="comp-prereqs">
      {#each prereqNotes as f (f.message)}<li class:bad={f.severity === "error"}>{f.message}</li>{/each}
    </ul>
  {/if}

  <h3>Your competencies</h3>
  {#if lines.length || c.excluded.length}
    <div class="scroll">
      <table class="comps cards" data-testid="comp-table" use:cardLabels>
        <thead><tr><th>Competency</th><th>Skill</th><th class="r">c</th><th class="r">Level</th><th class="r">Bonus</th><th class="r">Cost</th><th class="r">CDR</th><th></th></tr></thead>
        <tbody>
          {#each c.excluded as id (id)}
            <tr class="muted"><td colspan="7">{competencyById(id)?.name} <small>({id}, omitted: no documented history)</small></td>
              <td><button type="button" class="plain" data-testid="grant-include-{id}" onclick={() => characters.toggleGrant(c.id, id)}>Restore</button></td></tr>
          {/each}
          {#each lines as l (l.id)}
            <tr data-testid="comp-{l.id}">
              <td>{l.competency?.name ?? l.id} <small>({l.id})</small>{#if l.occupational}<small> · occupation grant {ROMAN_LEVELS[l.occupational]}</small>{/if}</td>
              <td>{l.competency?.skill}</td>
              <td class="r">{l.competency?.complexity}</td>
              <td class="r">
                <select aria-label="{l.competency?.name ?? l.id} level" value={l.level} onchange={(e) => { const v = Math.max(affordableLevel(c, l.id, Number(e.currentTarget.value)), l.occupational); characters.setCompetency(c.id, l.id, v); e.currentTarget.value = String(v); }}>
                  {#each [1, 2, 3, 4, 5].filter((x) => x >= l.occupational) as x (x)}<option value={x} disabled={x > l.level && affordableLevel(c, l.id, x) < x}>{ROMAN_LEVELS[x]}</option>{/each}
                </select>
              </td>
              <td class="r">+{l.bonus}</td><td class="r" data-testid="cost-{l.id}">{l.cost}</td><td class="r">{l.cdr}</td>
              <td>
                {#if l.occupational}<button type="button" class="plain" data-testid="grant-omit-{l.id}" onclick={() => characters.toggleGrant(c.id, l.id)}>Omit grant</button>
                {:else}<button type="button" class="plain" data-testid="remove-{l.id}" aria-label="Remove {l.competency?.name ?? l.id}" onclick={() => characters.setCompetency(c.id, l.id, 0)}>Remove</button>{/if}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {:else}
    <p class="hint">None yet.</p>
  {/if}
  <p class="hint">Occupation grants are a proposed baseline: each needs documented history, so omit any you cannot justify (CDR recalculates). Level I gives no bonus; II to V give +5 to +20, highest only.</p>

  <h3>Add a competency</h3>
  <div class="filters">
    <input aria-label="Find competency" placeholder="Find by name, ID or skill…" data-testid="comp-find" bind:value={text} />
    <select aria-label="Competency tier" bind:value={tier}>
      <option value="">General and occupational</option><option value="general">General</option><option value="occupational">Occupational</option>
    </select>
  </div>
  <p class="hint" data-testid="comp-count">{matches.length} match{matches.length === 1 ? "" : "es"}{matches.length > shown.length ? `, showing the first ${shown.length}; type to narrow` : ""}.</p>
  <ul class="list">
    {#each shown as x (x.id)}
      <li><button type="button" data-testid="add-{x.id}" disabled={affordableLevel(c, x.id, 1) < 1} title={affordableLevel(c, x.id, 1) < 1 ? "Not enough competency points left" : ""} onclick={() => characters.setCompetency(c.id, x.id, 1)}><strong>{x.name}</strong><small>{x.id} · c{x.complexity} · {x.skill}</small>{#if missing(x.id).length}<small class="need" data-testid="need-{x.id}">Needs {missing(x.id).map((p) => p.name).join(", ")} first</small>{/if}</button></li>
    {/each}
  </ul>
{/if}

<style>
  .budget { margin: 0; }
  .bad { color: var(--accent-text); }
  .note { margin: 0; padding: 8px 10px; border-left: 4px solid var(--accent); background: var(--paper); font-size: var(--text-sm); }
  h3 { margin: var(--space-2) 0 0; font-size: var(--text-sm); text-transform: uppercase; letter-spacing: 0.12em; border-bottom: 2px solid var(--ink); }
  .prereq { margin: 0; padding: 8px 10px 8px 24px; border-left: 4px solid var(--accent); background: var(--paper); font-size: var(--text-sm); }
  .need { color: var(--accent-text); }
  .hint { margin: 0; color: var(--ink-muted); font-size: var(--text-sm); }
  .scroll { overflow-x: auto; }
  .comps { width: 100%; border-collapse: collapse; font-size: var(--text-sm); }
  .comps th, .comps td { padding: 4px 6px; border-bottom: 1px solid var(--rule-soft); text-align: left; }
  .comps .r { text-align: right; }
  .muted { color: var(--ink-muted); }
  .filters { display: flex; gap: var(--space-2); flex-wrap: wrap; }
  .filters input { flex: 1; min-width: 180px; }
  input, select { padding: 6px; font: inherit; border: 1px solid var(--rule); background: var(--paper); color: var(--ink); }
  .list { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 6px; max-height: 300px; overflow: auto; }
  .list button { width: 100%; display: grid; text-align: left; padding: 8px; border: 1px solid var(--rule); background: var(--paper); color: var(--ink); font: inherit; }
  .list small { color: var(--ink-muted); }
</style>
