<script lang="ts">
  import CheckCalculator from "./CheckCalculator.svelte";
  import { scrollCue } from "../lib/scrollCue";
</script>

<aside class="side scroll-host" aria-label="Check calculator">
  <header class="side__head">
    <h2><span class="side__mark" aria-hidden="true"></span>Check</h2>
  </header>
  <div class="side__body no-scrollbar" use:scrollCue>
    <CheckCalculator />
  </div>
</aside>

<style>
  .side {
    --scroll-cue-top: 42px;
    display: flex;
    flex-direction: column;
    min-height: 0;
    border: 1px solid var(--color-line);
    border-radius: var(--radius-m);
    background: var(--color-panel);
  }
  .side__head {
    padding: 9px var(--space-3);
    border-bottom: 1px solid var(--color-line);
  }
  h2 {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0;
    font-size: var(--text-base);
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  .side__mark {
    width: 3px;
    height: 14px;
    border-radius: 1px;
    background: var(--color-brand);
  }
  .side__body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: var(--space-3);
  }
</style>
