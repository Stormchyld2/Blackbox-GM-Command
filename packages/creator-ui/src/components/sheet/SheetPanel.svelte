<script lang="ts">
  import type { Snippet } from "svelte";
  let { title, note = "", children }: { title: string; note?: string; children: Snippet } = $props();
</script>

<div class="pn">
  <h3><span>{title}</span>{#if note}<small>{note}</small>{/if}</h3>
  <div class="pn__b">{@render children()}</div>
</div>

<style>
  .pn { border: 1px solid #8a8d91; border-radius: 4px; overflow: hidden; background: #f6f6f4; break-inside: avoid; }
  h3 { margin: 0; background: linear-gradient(90deg, #050505 0%, #14090a 80%, #3a0d10 100%); color: #fff; font-style: italic; font-weight: 800; text-transform: uppercase; letter-spacing: 0.03em; font-size: 12px; padding: 3px 8px; display: flex; gap: 8px; align-items: baseline; border-right: 22px solid #c4161c; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  h3 small { font-weight: 500; font-style: italic; text-transform: none; letter-spacing: 0; opacity: 0.8; font-size: 10px; }
  .pn__b { padding: 5px 7px 6px; }
</style>
