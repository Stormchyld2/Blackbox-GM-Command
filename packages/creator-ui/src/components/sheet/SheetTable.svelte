<script lang="ts">
  /** A sheet table from the character's data, padded with blank rows so it can also be filled in by hand. */
  import { occupationById } from "@blackbox/engines";
  import { SHEET_TABLES, type Character } from "@blackbox/sheet-ui";
  import { getContext } from "svelte";
  import { defaultIncomeRow } from "../../lib/income";
  import { characters } from "../../lib/creator.svelte";
  import { SHEET_EDIT, type SheetEdit } from "../../lib/sheetEdit";
  let { c, name }: { c: Character; name: string } = $props();
  const spec = $derived(SHEET_TABLES[name]);
  const edit = getContext<SheetEdit | undefined>(SHEET_EDIT);
  const rows = $derived.by(() => {
    let own = c.sheetTables[name] ?? [];
    // Income starts from the occupation's usual pay band; anything the player entered replaces it.
    if (name === "income" && !own.length) {
      const o = occupationById(c.occupationId);
      const row = o ? defaultIncomeRow(o.name, o.family, c.setting) : null;
      if (row) own = [row];
    }
    // In edit mode there is always at least one empty row to type into.
    const blanks = Math.max(edit?.on ? 1 : 0, spec.rows - own.length);
    return [...own, ...Array.from({ length: blanks }, () => spec.columns.map(() => ""))];
  });
  function setCell(row: number, col: number, value: string) {
    const all = rows.map((r) => [...r]);
    all[row][col] = value;
    characters.setSheetTable(c.id, name, all);
  }
</script>

<table data-testid={`st-${name}`}>
  <thead><tr>{#each spec.columns as col (col)}<th>{col}</th>{/each}</tr></thead>
  <tbody>{#each rows as r, i (i)}<tr>{#each r as cell, j (j)}<td>{#if edit?.on}<input class="cell-in" aria-label="{spec.columns[j]}, row {i + 1}" value={cell} oninput={(e) => setCell(i, j, e.currentTarget.value)} />{:else}{cell}{/if}</td>{/each}</tr>{/each}</tbody>
</table>

<style>
  .cell-in { width: 100%; box-sizing: border-box; font: inherit; color: inherit; background: #fff8d6; border: 1px dashed #b58900; border-radius: 3px; padding: 1px 3px; margin: 0; min-width: 3em; }
</style>
