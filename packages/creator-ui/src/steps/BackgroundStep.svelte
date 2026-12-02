<script lang="ts">
  import { IDENTITY_PROMPTS, standingBand } from "@blackbox/engines";
  import { optionalRuleValue } from "@blackbox/rules";
  import { characters } from "../lib/creator.svelte";
  import PortraitPicker from "../components/PortraitPicker.svelte";
  import SheetDetails from "../components/SheetDetails.svelte";
  import RandomFillButton from "../components/RandomFillButton.svelte";
  const c = $derived(characters.selected);
</script>

{#if c}
  <div class="grid2">
    <label>Character name<input data-testid="char-name" value={c.name} oninput={(e) => characters.edit(c.id, { name: e.currentTarget.value })} /></label>
    <label>Player<input data-testid="char-player" value={c.player} oninput={(e) => characters.edit(c.id, { player: e.currentTarget.value })} /></label>
    <label>Concept (one line)<input data-testid="char-concept" value={c.concept} oninput={(e) => characters.edit(c.id, { concept: e.currentTarget.value })} /></label>
  </div>
  <PortraitPicker />
  <SheetDetails />
  <label class="block">Background and history<textarea rows="6" data-testid="char-background" value={c.background} oninput={(e) => characters.edit(c.id, { background: e.currentTarget.value })}></textarea></label>
  <label class="block">Notes and connections<textarea rows="4" value={c.notes} oninput={(e) => characters.edit(c.id, { notes: e.currentTarget.value })}></textarea></label>
  {#if optionalRuleValue(c.campaignRules, "identity-prompts") === "on"}
    <p class="no-print"><RandomFillButton {c} /></p>
    <h3>Who they are (optional prompts)</h3>
    <p class="hint">Answer as few or as many as help; two or three are enough. These have no mechanical effect.</p>
    {#each IDENTITY_PROMPTS as p (p.name)}
      <label class="block">{p.name}<small>{p.questions}</small>
        <textarea rows="2" data-testid="prompt-{p.name}" value={c.identityPrompts[p.name] ?? ""} oninput={(e) => characters.edit(c.id, { identityPrompts: { ...c.identityPrompts, [p.name]: e.currentTarget.value } })}></textarea>
      </label>
    {/each}
  {/if}
  {#if c.startingStanding.length}
    <h3>Starting faction standing</h3>
    <ul data-testid="start-standing">
      {#each c.startingStanding as s (s.faction + "|" + s.audience)}<li>{s.faction} toward {s.audience}: {s.value > 0 ? "+" : ""}{s.value} ({standingBand(s.value).label})</li>{/each}
    </ul>
    <p class="hint">Set by the campaign file. Standing moves in play are the GM's.</p>
  {:else}
    <p class="hint">Faction standing is not set here: the rules start every standing at 0, and a campaign file may give a different start.</p>
  {/if}
{/if}

<style>
  .grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: var(--space-2); }
  label { display: grid; gap: 2px; font-size: var(--text-sm); color: var(--ink-muted); }
  input, textarea { padding: 8px; font: inherit; border: 1px solid var(--rule); background: var(--paper); color: var(--ink); }
  textarea { resize: vertical; }
  .hint { margin: 0; color: var(--ink-muted); font-size: var(--text-sm); }
</style>
