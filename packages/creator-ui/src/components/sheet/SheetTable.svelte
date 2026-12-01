<script lang="ts">
  /** A sheet table from the character's data, padded with blank rows so it can also be filled in by hand. */
  import { SHEET_TABLES, type Character } from "@blackbox/sheet-ui";
  let { c, name }: { c: Character; name: string } = $props();
  const spec = $derived(SHEET_TABLES[name]);
  const rows = $derived.by(() => {
    const own = c.sheetTables[name] ?? [];
    const blanks = Math.max(0, spec.rows - own.length);
    return [...own, ...Array.from({ length: blanks }, () => spec.columns.map(() => ""))];
  });
</script>

<table data-testid={`st-${name}`}>
  <thead><tr>{#each spec.columns as col (col)}<th>{col}</th>{/each}</tr></thead>
  <tbody>{#each rows as r, i (i)}<tr>{#each r as cell, j (j)}<td>{cell}</td>{/each}</tr>{/each}</tbody>
</table>
