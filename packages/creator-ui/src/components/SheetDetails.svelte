<script lang="ts">
  /**
   * The free-text sheet data (dossier fields and tables) for pages 3 to 5. None of it has a mechanical
   * effect; it only fills the printed sheet. Each group is collapsed until opened.
   */
  import { DOSSIER_FIELDS, SHEET_TABLES } from "@blackbox/sheet-ui";
  import { characters } from "../lib/creator.svelte";

  const c = $derived(characters.selected);
  const groups = [...new Set(DOSSIER_FIELDS.map((f) => f.group))];
  const tableGroups = ["Dossier", "Equipment", "Finances"] as const;
  const keysFor = (g: string) => Object.entries(SHEET_TABLES).filter(([, s]) => s.group === g).map(([k]) => k);

  /** Rows as stored plus one empty row to type into. */
  const rowsOf = (key: string) => [...(c?.sheetTables[key] ?? []), SHEET_TABLES[key].columns.map(() => "")];
  function setCell(key: string, row: number, col: number, value: string) {
    if (!c) return;
    const rows = rowsOf(key).map((r) => [...r]);
    rows[row][col] = value;
    characters.setSheetTable(c.id, key, rows);
  }
</script>

{#if c}
  <section class="details" data-testid="sheet-details">
    <h3>Sheet details <small>optional, printed on pages 3 to 5</small></h3>

    {#each groups as g (g)}
      <details>
        <summary>{g}</summary>
        <div class="grid">
          {#each DOSSIER_FIELDS.filter((f) => f.group === g) as f (f.key)}
            <label class:wide={f.long}>{f.label}
              {#if f.long}<textarea rows="3" data-testid={`dossier-${f.key}`} value={c.dossier[f.key] ?? ""} oninput={(e) => characters.setDossier(c.id, f.key, e.currentTarget.value)}></textarea>
              {:else}<input data-testid={`dossier-${f.key}`} value={c.dossier[f.key] ?? ""} oninput={(e) => characters.setDossier(c.id, f.key, e.currentTarget.value)} />{/if}
            </label>
          {/each}
        </div>
      </details>
    {/each}

    {#each tableGroups as g (g)}
      <details>
        <summary>{g === "Dossier" ? "Languages, relationships, contacts, goals" : g === "Equipment" ? "Ammunition, mission gear, vehicles" : "Finances: income, expenses, debts, property, resources"}</summary>
        {#each keysFor(g) as key (key)}
          {@const spec = SHEET_TABLES[key]}
          <h4>{spec.title}</h4>
          <div class="scroll">
            <table data-testid={`edit-${key}`}>
              <thead><tr>{#each spec.columns as col (col)}<th>{col}</th>{/each}</tr></thead>
              <tbody>
                {#each rowsOf(key) as r, ri (ri)}
                  <tr>
                    {#each r as cell, ci (ci)}
                      <td>
                        {#if spec.options?.[ci]}
                          <select aria-label={spec.columns[ci]} value={cell} onchange={(e) => setCell(key, ri, ci, e.currentTarget.value)}>
                            <option value="">-</option>
                            {#each spec.options[ci] as o (o)}<option value={o}>{o}</option>{/each}
                          </select>
                        {:else}
                          <input aria-label={spec.columns[ci]} data-testid={`edit-${key}-${ri}-${ci}`} value={cell} onchange={(e) => setCell(key, ri, ci, e.currentTarget.value)} />
                        {/if}
                      </td>
                    {/each}
                  </tr>
                {/each}
              </tbody>
            </table>
          </div>
        {/each}
      </details>
    {/each}
  </section>
{/if}

<style>
  .details { display: grid; gap: var(--space-2); }
  h3 { margin: var(--space-2) 0 0; }
  h3 small { font-weight: 400; color: var(--ink-muted); font-size: var(--text-sm); }
  h4 { margin: var(--space-2) 0 2px; font-size: var(--text-sm); }
  details { border: 1px solid var(--rule); padding: 6px 8px; }
  summary { cursor: pointer; font-weight: 600; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: var(--space-2); margin-top: var(--space-2); }
  label { display: grid; gap: 2px; font-size: var(--text-sm); color: var(--ink-muted); }
  label.wide { grid-column: 1 / -1; }
  input, textarea, select { padding: 5px; font: inherit; border: 1px solid var(--rule); background: var(--paper); color: var(--ink); width: 100%; box-sizing: border-box; }
  .scroll { overflow-x: auto; }
  table { border-collapse: collapse; width: 100%; font-size: var(--text-sm); }
  th { text-align: left; padding: 2px 4px; font-size: 11px; }
  td { padding: 1px; }
</style>
