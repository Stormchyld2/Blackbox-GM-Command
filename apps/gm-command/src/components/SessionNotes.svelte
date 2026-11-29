<script lang="ts">
  /** Scratch notes for the session, saved on this device as you type. */
  import { readJson, writeJson } from "../lib/storage";

  const KEY = "blackbox-gm-command:session-notes";
  let text = $state(readJson<string>(KEY) ?? "");
  let timer: ReturnType<typeof setTimeout> | undefined;

  function onInput() {
    clearTimeout(timer);
    timer = setTimeout(() => writeJson(KEY, text), 300);
  }
</script>

<div class="notes">
  <label for="session-notes" class="sr-only">Session notes</label>
  <textarea
    id="session-notes"
    bind:value={text}
    oninput={onInput}
    onblur={() => writeJson(KEY, text)}
    placeholder="Notes for this session…"
    spellcheck="true"
    data-testid="session-notes"
  ></textarea>
  <p>Saved on this device only. Campaign notes and sharing come in a later block.</p>
</div>

<style>
  .notes {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    height: 100%;
  }
  textarea {
    flex: 1;
    min-height: 240px;
    padding: var(--space-2) var(--space-3);
    border: 1px solid var(--color-line);
    border-radius: var(--radius-s);
    background: var(--color-bg);
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-sm);
    line-height: 1.6;
    resize: none;
  }
  p {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }
</style>
