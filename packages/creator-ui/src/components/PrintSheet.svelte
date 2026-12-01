<script lang="ts">
  /**
   * The finished sheet, as Jason's five pages: 1 Character Sheet, 2 Competencies & Advancement,
   * 3 Equipment & Combat, 4 Finances & Resources, 5 Character Dossier. Print renders this directly.
   * `pages` picks which pages show (and print); pregens and Quick NPCs default to page 1.
   */
  import type { Character } from "@blackbox/sheet-ui";
  import Page1 from "./sheet/Page1.svelte";
  import Page2 from "./sheet/Page2.svelte";
  import Page3 from "./sheet/Page3.svelte";
  import Page4 from "./sheet/Page4.svelte";
  import Page5 from "./sheet/Page5.svelte";

  let { c, pages = [1, 2, 3, 4, 5] }: { c: Character; pages?: number[] } = $props();
</script>

<article class="paper" data-testid="print-sheet">
  {#if pages.includes(1)}<Page1 {c} />{/if}
  {#if pages.includes(2)}<Page2 {c} />{/if}
  {#if pages.includes(3)}<Page3 {c} />{/if}
  {#if pages.includes(4)}<Page4 {c} />{/if}
  {#if pages.includes(5)}<Page5 {c} />{/if}
</article>

<style>
  .paper { display: grid; gap: var(--space-4); }
  @media print { .paper { gap: 0; } }
</style>
