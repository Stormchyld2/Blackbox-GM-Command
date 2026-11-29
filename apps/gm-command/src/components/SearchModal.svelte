<script lang="ts">
  /** Global search: type, arrow keys, Enter jumps to the section. */
  import { Search } from "lucide-svelte";
  import { Modal } from "@blackbox/shared-ui";
  import { search } from "../lib/search";

  let { onClose, onPick }: { onClose: () => void; onPick: (panelId: string, sectionId: string) => void } = $props();

  let query = $state("");
  let active = $state(0);
  const results = $derived(search(query).slice(0, 30));
  $effect(() => {
    void query;
    active = 0;
  });

  function onKeydown(event: KeyboardEvent) {
    if (event.key === "ArrowDown" && results.length) {
      event.preventDefault();
      active = (active + 1) % results.length;
    } else if (event.key === "ArrowUp" && results.length) {
      event.preventDefault();
      active = (active + results.length - 1) % results.length;
    } else if (event.key === "Enter" && results[active]) {
      event.preventDefault();
      pick(active);
    }
  }

  function pick(i: number) {
    const r = results[i];
    onClose();
    onPick(r.panelId, r.sectionId);
  }

  $effect(() => {
    document.getElementById(`search-result-${active}`)?.scrollIntoView?.({ block: "nearest" });
  });
</script>

<Modal title="Search the rules" {onClose} width="640px">
  <div class="search" data-testid="search-modal">
    <label class="search__box">
      <Search size={18} aria-hidden="true" />
      <input
        type="search"
        bind:value={query}
        placeholder="Search tables, procedures and notes (try “cover”, “stress”, “armor”)"
        aria-label="Search the rules"
        data-autofocus
        data-testid="search-input"
        onkeydown={onKeydown}
      />
    </label>
    <ul class="search__results no-scrollbar" role="listbox" aria-label="Results">
      {#each results as r, i (r.panelId + r.sectionId)}
        <li role="option" aria-selected={i === active} id="search-result-{i}">
          <button type="button" class:active={i === active} onclick={() => pick(i)} data-testid="search-result">
            <span class="search__where">{r.panelTitle} › {r.sectionTitle}<span class="search__rule">{r.rule}</span></span>
            <span class="search__snippet">{r.snippet}</span>
          </button>
        </li>
      {/each}
    </ul>
    {#if query.trim() && !results.length}
      <p class="search__empty" data-testid="search-empty">Nothing in the GM reference matches “{query}”.</p>
    {:else if !query.trim()}
      <p class="search__help"><kbd>↑</kbd> <kbd>↓</kbd> choose · <kbd>Enter</kbd> go to it · <kbd>Esc</kbd> close</p>
    {/if}
  </div>
</Modal>

<style>
  .search {
    display: grid;
    gap: var(--space-3);
  }
  .search__box {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 10px;
    border: 1px solid var(--color-line);
    border-radius: var(--radius-s);
    background: var(--color-bg);
    color: var(--color-text-muted);
  }
  input {
    flex: 1;
    min-height: 40px;
    border: 0;
    background: transparent;
    color: var(--color-text);
    font: inherit;
  }
  input:focus {
    outline: none;
  }
  .search__box:focus-within {
    border-color: var(--accent);
  }
  .search__results {
    max-height: min(52vh, 420px);
    margin: 0;
    padding: 0;
    list-style: none;
    overflow-y: auto;
  }
  button {
    display: grid;
    gap: 2px;
    width: 100%;
    padding: 8px 10px;
    border: 0;
    border-bottom: 1px solid var(--color-line-soft);
    background: transparent;
    text-align: left;
    cursor: pointer;
  }
  button:hover,
  button.active {
    background: var(--accent-soft);
  }
  .search__where {
    display: flex;
    justify-content: space-between;
    gap: var(--space-2);
    font-size: var(--text-sm);
    font-weight: 600;
  }
  .search__rule {
    color: var(--color-text-muted);
    font-weight: 500;
  }
  .search__snippet {
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }
  .search__help,
  .search__empty {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
</style>
