<script lang="ts">
  /** A sheet table from the character's data, padded with blank rows so it can also be filled in by hand. */
  import { occupationById } from "@blackbox/engines";
  import { SHEET_TABLES, type Character } from "@blackbox/sheet-ui";
  import { defaultIncomeRow } from "../../lib/income";
  let { c, name }: { c: Character; name: string } = $props();
  const spec = $derived(SHEET_TABLES[name]);
  const rows = $derived.by(() => {
    let own = c.sheetTables[name] ?? [];
    // Income starts from the occupation's usual pay band; anything the player entered replaces it.
    if (name === "income" && !own.length) {
      const o = occupationById(c.occupationId);
      const row = o ? defaultIncomeRow(o.name, o.family, c.setting) : null;
      if (row) own = [row];
    }
    const blanks = Math.max(0, spec.rows - own.length);
    return [...own, ...Array.from({ length: blanks }, () => spec.columns.map(() => ""))];
  });
</script>

<table data-testid={`st-${name}`}>
  <thead><tr>{#each spec.columns as col (col)}<th>{col}</th>{/each}</tr></thead>
  <tbody>{#each rows as r, i (i)}<tr>{#each r as cell, j (j)}<td>{cell}</td>{/each}</tr>{/each}</tbody>
</table>
