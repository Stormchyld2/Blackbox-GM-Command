<script lang="ts">
  import type { ReferenceTable } from "@blackbox/rules";
  let { table, caption }: { table: ReferenceTable; caption?: string } = $props();
</script>

<div class="ref-table-wrap">
<table class="ref-table">
  {#if caption}<caption class="sr-only">{caption}</caption>{/if}
  <thead>
    <tr>
      {#each table.columns as column, i (i)}
        <th scope="col" class:num={table.align[i] === "right"}>{column}</th>
      {/each}
    </tr>
  </thead>
  <tbody>
    {#each table.rows as row, r (r)}
      <tr>
        {#each row as cell, i (i)}
          {#if i === 0}
            <th scope="row" class:num={table.align[i] === "right"}>{cell}</th>
          {:else}
            <td class:num={table.align[i] === "right"}>{cell}</td>
          {/if}
        {/each}
      </tr>
    {/each}
  </tbody>
</table>
</div>

<style>
  .ref-table-wrap {
    overflow-x: auto;
  }
  .ref-table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--text-sm);
    line-height: 1.4;
  }
  thead th {
    padding: 4px 8px 5px;
    border-bottom: 1px solid var(--color-line);
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 600;
    text-align: left;
    vertical-align: bottom;
  }
  tbody th,
  td {
    padding: 5px 8px;
    border-bottom: 1px solid var(--color-line-soft);
    text-align: left;
    vertical-align: top;
  }
  tbody th {
    font-weight: 600;
    color: var(--color-text);
  }
  td {
    color: var(--color-text);
  }
  tbody tr:last-child > * {
    border-bottom: 0;
  }
  .num {
    text-align: right;
    white-space: nowrap;
  }
</style>
