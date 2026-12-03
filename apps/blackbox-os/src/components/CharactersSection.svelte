<script lang="ts">
  /**
   * Characters: the existing Character Creator and sheet viewer (packages/creator-ui, packages/sheet-ui), embedded as they are.
   * It works with no GM Command: characters are saved on this device. With a profile, a character can also be sent to the GM,
   * who accepts or declines it. The creator's own screens are laid out for a wide window, so a phone layout pass is a separate,
   * device-tested step.
   */
  import { Creator, characters, CHARACTERS_KEY } from "@blackbox/creator-ui";
  import { ImportCharacter, type Character } from "@blackbox/sheet-ui";
  import { useOs } from "../lib/context";
  import { nav } from "../lib/nav.svelte";

  const os = useOs();
  let chosen = $state("");
  let error = $state("");
  const pick = $derived(characters.list.find((c) => c.id === chosen) ?? characters.list[0]);
  function send() {
    if (!pick) return;
    error = os.sendCharacter({ ...JSON.parse(JSON.stringify(pick)) });
  }
  /**
   * Save keeps the character on this device (it already autosaves as you type), checks that it really is in storage,
   * tells the player, and returns to the home screen. Exporting a file is a separate button in the Review step.
   */
  function onSave(c: Character): string {
    try {
      const stored = JSON.parse(localStorage.getItem(CHARACTERS_KEY) ?? "[]") as { id: string; version: number }[];
      const found = Array.isArray(stored) ? stored.find((x) => x.id === c.id) : undefined;
      if (!found || found.version < c.version) return "This device did not keep the character. Free some space or allow storage for this app, then press Save again.";
    } catch {
      return "This device could not read its saved characters. Allow storage for this app, then press Save again.";
    }
    os.notice = `Saved ${c.name.trim() || "your character"} on this device.`;
    nav.home();
    return "";
  }
  const WORD: Record<string, string> = { queued: "Waiting to reach GM Command", sent: "Sent", pending: "Waiting for the GM", accepted: "Accepted by the GM", rejected: "Declined by the GM", stale: "Replaced by a newer version", duplicate: "Already received" };
</script>

<div class="characters" data-testid="characters-section">
  {#if os.profile && characters.list.length}
    <section class="send" aria-label="Send a character to your GM" data-testid="send-card">
      <h2>Send a character to your GM</h2>
      <p class="muted">Your GM accepts or declines it. Until then it stays only on this device, and you can keep editing it.</p>
      <div class="row">
        <select aria-label="Character to send" data-testid="send-pick" bind:value={chosen}>
          {#each characters.list as c (c.id)}<option value={c.id}>{c.name || "Unnamed"}</option>{/each}
        </select>
        <button class="primary" data-testid="send-go" onclick={send}>Send to my GM</button>
      </div>
      {#if error}<p class="error" role="alert" data-testid="send-error">{error}</p>{/if}
      {#each os.submissions.filter((x) => x.kind !== "mission-apply" && x.kind !== "message-send") as s (s.id)}
        <p class="status" data-testid="send-status"><strong>{s.name}</strong> (version {s.version}): {WORD[s.status] ?? s.status}{s.status === "rejected" || s.status === "accepted" ? `. ${s.message}` : ""}</p>
      {/each}
    </section>
  {:else if !os.profile && characters.list.length}
    <section class="send" data-testid="send-hint">
      <p class="muted">When your GM gives you a link, <button class="link" onclick={() => nav.open("settings", "add-profile")}>add a profile</button> to send a character to them.</p>
    </section>
  {/if}
  <section class="send" aria-label="Import a character" data-testid="import-card">
    <h2>Import a character</h2>
    <p class="muted">Add a character file that is already on this phone (made in the Blackbox Character Creator or exported from GM Command).</p>
    <ImportCharacter store={characters} big />
  </section>
  <Creator embedded {onSave} />
</div>

<style>
  .characters { min-height: calc(100dvh - 64px); }
  .send { margin: 12px 16px 0; padding: 12px; background: var(--color-panel); border: 1px solid var(--color-line); border-radius: 8px; display: grid; gap: 8px; }
  h2 { margin: 0; font-size: var(--text-base); }
  p { margin: 0; }
  .muted { color: var(--color-text-muted); font-size: var(--text-sm); }
  .row { display: flex; gap: 8px; flex-wrap: wrap; }
  select { background: var(--color-bg); color: var(--color-text); border: 1px solid var(--color-line); border-radius: 6px; padding: 8px; font: inherit; }
  .primary { background: var(--accent); border: 1px solid var(--accent); color: var(--on-accent); border-radius: 6px; padding: 8px 14px; cursor: pointer; }
  .link { background: none; border: 0; color: var(--accent-text); padding: 0; cursor: pointer; text-decoration: underline; font: inherit; }
  .error { color: var(--color-critical); }
  .status { font-size: var(--text-sm); }
</style>
