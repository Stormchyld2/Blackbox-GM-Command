<script lang="ts">
  /** Import a character file. When the character is already here, the person chooses which copy to keep: nothing is replaced silently. */
  import { Upload } from "lucide-svelte";
  import type { Character, CharacterStore } from "./characters.svelte";
  import { compareCopies, parseCharacterFile, type Comparison } from "./characterFile";

  let { store, big = false }: { store: CharacterStore; big?: boolean } = $props();
  let pasting = $state(false);
  let pasted = $state("");
  let error = $state("");
  let pending = $state.raw<{ incoming: Character; local: Character | undefined; kind: Comparison } | null>(null);
  let message = $state("");

  async function onPick(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    error = "";
    message = "";
    const parsed = parseCharacterFile(await file.text());
    if (!parsed.ok) { error = parsed.error; return; }
    decide(parsed.character);
  }
  /** Also used by tests and other callers that already have the file text. */
  export function importText(text: string) {
    error = "";
    message = "";
    const parsed = parseCharacterFile(text);
    if (!parsed.ok) { error = parsed.error; return; }
    decide(parsed.character);
  }
  function decide(incoming: Character) {
    const local = store.list.find((c) => c.id === incoming.id);
    const kind = compareCopies(local, incoming);
    if (kind === "new") { store.importCharacter(incoming, "copy"); message = `Imported ${incoming.name || "the character"}.`; return; }
    if (kind === "identical") { message = "That exact copy is already here."; return; }
    pending = { incoming, local, kind };
  }
  function choose(mode: "keep" | "replace" | "copy") {
    if (!pending) return;
    if (mode === "replace") store.importCharacter(pending.incoming, "replace");
    else if (mode === "copy") store.importCharacter(pending.incoming, "copy");
    message = mode === "keep" ? "Kept this device's copy." : mode === "replace" ? "Replaced with the imported copy." : "Imported as a separate copy.";
    pending = null;
  }
  const describe = (c: Character) => `version ${c.version}, saved ${c.updatedAt.slice(0, 16).replace("T", " ")}`;
</script>

<span class="import no-print" class:big>
  <label class="plain filebtn"><Upload size={16} aria-hidden="true" /> Import
    <!-- No type filter: Android's picker greys out a file whose type it does not recognise as JSON. A wrong file gets a clear error below. -->
    <input type="file" data-testid="import-file" onchange={onPick} />
  </label>
  {#if big}
    <button type="button" class="plain" data-testid="import-paste-toggle" onclick={() => (pasting = !pasting)}>Paste file text instead</button>
    {#if pasting}
      <span class="paste">
        <textarea data-testid="import-paste" rows="4" placeholder="Paste the contents of the character file here" bind:value={pasted}></textarea>
        <button type="button" class="plain" data-testid="import-paste-go" onclick={() => { importText(pasted); if (!error) { pasted = ""; pasting = false; } }}>Import pasted text</button>
      </span>
    {/if}
  {/if}
  {#if message}<span class="msg" data-testid="import-message" role="status">{message}</span>{/if}
  {#if error}<span class="err" data-testid="import-error" role="alert">{error}</span>{/if}
</span>

{#if pending}
  <div class="compare no-print" data-testid="import-compare" role="alertdialog" aria-label="Which copy to keep">
    <p><strong>{pending.incoming.name || "This character"}</strong> is already on this device.</p>
    <p data-testid="import-kind">{pending.kind === "incoming-newer" ? "The imported copy is newer." : pending.kind === "local-newer" ? "This device's copy is newer." : "Both copies changed separately."}
      This device: {describe(pending.local!)}. Imported: {describe(pending.incoming)}.</p>
    <div class="row">
      <button type="button" class="plain" data-testid="import-keep" onclick={() => choose("keep")}>Keep this device's copy</button>
      <button type="button" class="primary" data-testid="import-replace" onclick={() => choose("replace")}>Use the imported copy</button>
      <button type="button" class="plain" data-testid="import-copy" onclick={() => choose("copy")}>Keep both</button>
    </div>
  </div>
{/if}

<style>
  .import { display: inline-flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  .filebtn { display: inline-flex; gap: 6px; align-items: center; cursor: pointer; padding: 8px 14px; border: 1px solid var(--color-line); border-radius: var(--radius-s); background: transparent; color: var(--color-text); font: inherit; }
  .filebtn input { position: absolute; width: 1px; height: 1px; opacity: 0; }
  .filebtn:focus-within { outline: 2px solid var(--color-focus); }
  .big { display: grid; justify-items: start; gap: 8px; }
  .big .filebtn { padding: 12px 16px; }
  .paste { display: grid; gap: 6px; width: 100%; }
  .paste textarea { width: 100%; background: var(--color-bg); color: var(--color-text); border: 1px solid var(--color-line); border-radius: var(--radius-s); padding: 8px; font: inherit; }
  .msg { font-size: var(--text-sm); color: var(--color-text-muted); }
  .err { font-size: var(--text-sm); color: var(--accent); }
  .compare { position: fixed; inset: auto 12px 12px auto; z-index: 90; max-width: min(460px, calc(100vw - 24px)); padding: 12px 14px; border: 2px solid var(--color-text); background: var(--color-panel); color: var(--color-text); font-size: var(--text-sm); display: grid; gap: 6px; }
  .compare p { margin: 0; }
  .row { display: flex; gap: 8px; flex-wrap: wrap; }
  .compare :global(button) { padding: 6px 10px; font: inherit; border: 1px solid var(--color-line); border-radius: var(--radius-s); background: transparent; color: var(--color-text); cursor: pointer; }
  .compare :global(button.primary) { background: var(--accent); color: var(--on-accent); border-color: var(--accent); }
</style>
