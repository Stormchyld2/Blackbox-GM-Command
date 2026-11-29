<script lang="ts">
  /**
   * Session notes in a modal: a small rich text editor (bold, italic,
   * underline, strikethrough, heading, lists, clear formatting), a font size
   * control, wrapped text, and a Save notes button that writes a file.
   */
  import { Bold, Italic, List, ListOrdered, Eraser, Strikethrough, Underline, Heading2, Download } from "lucide-svelte";
  import { Modal } from "@blackbox/shared-ui";
  import { onMount } from "svelte";
  import { FONT_SIZES, notes } from "../lib/notes.svelte";

  let { onClose }: { onClose: () => void } = $props();
  let editor: HTMLDivElement;
  let savedName = $state("");

  // Put the saved notes in once. The editor owns its text while it is open;
  // rewriting it on every keystroke would send the cursor back to the start.
  onMount(() => {
    editor.innerHTML = notes.html;
  });

  function run(command: string, value?: string) {
    editor.focus();
    document.execCommand(command, false, value);
    sync();
  }

  function sync() {
    notes.set(editor.innerHTML);
  }

  function save() {
    sync();
    savedName = notes.saveToFile();
  }

  function onKeydown(event: KeyboardEvent) {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      save();
    }
  }

  /** Paste as plain text so notes keep the app's font and no stray styles. */
  function onPaste(event: ClipboardEvent) {
    event.preventDefault();
    const text = event.clipboardData?.getData("text/plain") ?? "";
    document.execCommand("insertText", false, text);
  }

  const tools = [
    { label: "Bold", hint: "Ctrl+B", icon: Bold, command: "bold" },
    { label: "Italic", hint: "Ctrl+I", icon: Italic, command: "italic" },
    { label: "Underline", hint: "Ctrl+U", icon: Underline, command: "underline" },
    { label: "Strikethrough", hint: "", icon: Strikethrough, command: "strikeThrough" },
  ];
</script>

<Modal title="Session notes" {onClose} width="760px">
  <div class="notes" data-testid="notes-modal" onkeydown={onKeydown} role="presentation">
    <div class="notes__bar" role="toolbar" aria-label="Text formatting">
      {#each tools as tool (tool.command)}
        <button type="button" title={tool.hint ? `${tool.label} (${tool.hint})` : tool.label} aria-label={tool.label} onmousedown={(e) => e.preventDefault()} onclick={() => run(tool.command)} data-testid="fmt-{tool.command}">
          <tool.icon size={16} aria-hidden="true" />
        </button>
      {/each}
      <span class="notes__sep" aria-hidden="true"></span>
      <button type="button" title="Heading" aria-label="Heading" onmousedown={(e) => e.preventDefault()} onclick={() => run("formatBlock", "h3")} data-testid="fmt-heading"><Heading2 size={16} aria-hidden="true" /></button>
      <button type="button" title="Bulleted list" aria-label="Bulleted list" onmousedown={(e) => e.preventDefault()} onclick={() => run("insertUnorderedList")} data-testid="fmt-ul"><List size={16} aria-hidden="true" /></button>
      <button type="button" title="Numbered list" aria-label="Numbered list" onmousedown={(e) => e.preventDefault()} onclick={() => run("insertOrderedList")} data-testid="fmt-ol"><ListOrdered size={16} aria-hidden="true" /></button>
      <button type="button" title="Clear formatting" aria-label="Clear formatting" onmousedown={(e) => e.preventDefault()} onclick={() => { run("removeFormat"); run("formatBlock", "p"); }}><Eraser size={16} aria-hidden="true" /></button>
      <span class="notes__sep" aria-hidden="true"></span>
      <label class="notes__size">
        <span>Text size</span>
        <select value={notes.fontSize} onchange={(e) => notes.setFontSize(Number(e.currentTarget.value))} data-testid="notes-size">
          {#each FONT_SIZES as size (size)}<option value={size}>{size}</option>{/each}
        </select>
      </label>
    </div>

    <div
      bind:this={editor}
      class="notes__editor"
      contenteditable="true"
      role="textbox"
      aria-multiline="true"
      aria-label="Session notes"
      tabindex="0"
      spellcheck="true"
      style:font-size="{notes.fontSize}px"
      oninput={sync}
      onblur={sync}
      onpaste={onPaste}
      data-autofocus
      data-testid="notes-editor"
    ></div>

    <div class="notes__foot">
      <p aria-live="polite" data-testid="notes-status">
        {#if savedName}Saved to your downloads as {savedName}.{:else}Notes are kept on this computer as you type.{/if}
      </p>
      <button type="button" class="notes__save" onclick={save} data-testid="notes-save">
        <Download size={16} aria-hidden="true" /> Save notes
      </button>
    </div>
  </div>
</Modal>

<style>
  .notes {
    display: grid;
    gap: var(--space-2);
  }
  .notes__bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px;
  }
  .notes__bar button {
    display: grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border: 1px solid var(--color-line);
    border-radius: var(--radius-s);
    background: transparent;
    color: var(--color-text);
    cursor: pointer;
  }
  .notes__bar button:hover {
    background: var(--color-panel-raised);
  }
  .notes__sep {
    width: 1px;
    height: 20px;
    margin: 0 4px;
    background: var(--color-line);
  }
  .notes__size {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
  .notes__size select {
    min-height: 32px;
    padding: 0 6px;
    border: 1px solid var(--color-line);
    border-radius: var(--radius-s);
    background: var(--color-bg);
    color: var(--color-text);
    font: inherit;
  }
  .notes__editor {
    min-height: 320px;
    max-height: min(56vh, 520px);
    padding: var(--space-3);
    overflow-y: auto;
    scrollbar-width: none;
    border: 1px solid var(--color-line);
    border-radius: var(--radius-s);
    background: var(--color-bg);
    color: var(--color-text);
    line-height: 1.55;
    white-space: normal;
    overflow-wrap: anywhere;
    word-break: break-word;
  }
  .notes__editor::-webkit-scrollbar {
    display: none;
  }
  .notes__editor:focus {
    outline: 2px solid var(--color-focus);
    outline-offset: 1px;
  }
  .notes__editor :global(h3) {
    margin: 0.6em 0 0.2em;
    font-size: 1.15em;
  }
  .notes__editor :global(ul),
  .notes__editor :global(ol) {
    margin: 0.3em 0;
    padding-left: 1.4em;
  }
  .notes__foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
  }
  .notes__foot p {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-sm);
  }
  .notes__save {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 34px;
    padding: 0 14px;
    border: 1px solid var(--accent);
    border-radius: var(--radius-s);
    background: var(--accent);
    color: var(--on-accent);
    font-weight: 600;
    cursor: pointer;
  }
  .notes__save:hover {
    background: var(--accent-hover);
  }
</style>
