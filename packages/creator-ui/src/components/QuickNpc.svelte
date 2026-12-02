<script lang="ts">
  import { Dices, Printer, X } from "lucide-svelte";
  import { campaignContext, characters, wizard } from "../lib/creator.svelte";
  import { QUICK_NPC_OCCUPATIONS, generateNpc, type QuickNpc } from "../lib/quickNpc";
  import { ATTRIBUTES } from "@blackbox/engines";
  import { reference } from "@blackbox/rules";
  const npcSections = reference.modals.find(m => m.id === "npcs")!.sections;
  const archetypes = npcSections.find(s => s.id === "archetypes")!.tables[0].rows;
  const tiers = npcSections.find(s => s.id === "tiers")!.tables[0].rows;

  /** The host (GM Command) can offer "Add to campaign"; it receives the NPC's name and a notes block. */
  let { onAddToCampaign }: { onAddToCampaign?: (npc: { name: string; notes: string; archetype: string; tier: string; location: string }) => void } = $props();

  let open = $state(false);
  let find = $state("");
  let occupationId = $state("");
  let npc = $state<QuickNpc | undefined>();
  let message = $state("");
  let added = $state(false);
  let archetype = $state("");
  let tier = $state("Competent");
  let location = $state("");
  const matches = $derived(QUICK_NPC_OCCUPATIONS.filter((o) => !find || `${o.name} ${o.family}`.toLowerCase().includes(find.toLowerCase())).slice(0, 80));

  function roll(id = occupationId) {
    occupationId = id;
    npc = generateNpc(id);
    message = "";
    added = false;
    archetype = "";
    tier = "Competent";
    location = "";
  }
  const notesFor = (n: QuickNpc) => {
    const a = n.seed.attributes!;
    return `${n.hook}\n${ATTRIBUTES.map((k) => `${k} ${a[k]}`).join(", ")}. Best skills: ${n.topSkills.map(([s, v]) => `${s} ${v}`).join(", ")}. Quick NPC for ${n.seed.occupation}.`;
  };
  function saveSheet(print: boolean) {
    if (!npc) return;
    const link = campaignContext.seed() as Record<string, any>;
    characters.add({ ...npc.seed, ...(link.campaignId ? { campaignId: link.campaignId, campaignName: link.campaignName, startingStanding: link.startingStanding ?? [], campaignRules: link.campaignRules ?? {} } : {}) });
    wizard.go("review");
    open = false;
    if (print) setTimeout(() => document.querySelector<HTMLButtonElement>('[data-testid="print"]')?.click(), 50);
  }
  function addToCampaign() {
    if (!npc || !onAddToCampaign || added) return;
    onAddToCampaign({ name: String(npc.seed.name), notes: notesFor(npc), archetype, tier, location });
    added = true;
    message = `${npc.seed.name} is on the campaign's NPC roster.`;
  }
</script>

<button type="button" class="plain" data-testid="quick-npc-open" onclick={() => (open = !open)} aria-expanded={open}><Dices size={16} aria-hidden="true" /> Quick NPC</button>
{#if open}
  <div class="qnpc no-print" role="dialog" aria-label="Quick NPC" data-testid="quick-npc">
    <div class="qnpc__head">
      <strong>Quick NPC</strong>
      <button type="button" class="plain" aria-label="Close Quick NPC" onclick={() => (open = false)}><X size={16} aria-hidden="true" /></button>
    </div>
    <p class="hint">Pick an occupation for a random NPC built under the creator's rules. Funds, contact and access are yours to set.</p>
    <input aria-label="Find occupation" placeholder="Find an occupation…" data-testid="quick-npc-find" bind:value={find} />
    <ul class="qnpc__list" data-testid="quick-npc-list">
      {#each matches as o (o.id)}
        <li><button type="button" class="plain" data-testid={`quick-npc-pick-${o.id}`} aria-pressed={o.id === occupationId} onclick={() => roll(o.id)}>{o.name} <span class="hint">{o.family}</span></button></li>
      {/each}
    </ul>
    {#if npc}
      <div class="qnpc__result" data-testid="quick-npc-result">
        <strong>{npc.seed.name}</strong> <span class="hint">{npc.seed.occupation}</span>
        <p>{npc.hook}</p>
        <p class="hint">{ATTRIBUTES.map((k) => `${k} ${npc!.seed.attributes![k]}`).join(" · ")} · Best: {npc.topSkills.map(([s, v]) => `${s} ${v}`).join(", ")}</p>
        {#if onAddToCampaign}
          <label>Roster archetype <select bind:value={archetype}><option value="">None (full character)</option>{#each archetypes as a}<option value={a[0]}>{a[0]} {a[1]}</option>{/each}</select></label>
          <label>Roster skill tier <select bind:value={tier}>{#each tiers as t}<option value={t[0]}>{t[0]}</option>{/each}</select></label>
          <label>Roster location <input bind:value={location} /></label>
        {/if}
        <div class="qnpc__actions">
          <button type="button" class="plain" data-testid="quick-npc-reroll" onclick={() => roll()}>Reroll</button>
          <button type="button" class="primary" data-testid="quick-npc-sheet" onclick={() => saveSheet(false)}>Open sheet</button>
          <button type="button" class="plain" data-testid="quick-npc-print" onclick={() => saveSheet(true)}><Printer size={16} aria-hidden="true" /> Print</button>
          {#if onAddToCampaign}<button type="button" class="plain" data-testid="quick-npc-campaign" disabled={added} onclick={addToCampaign}>{added ? "Added to campaign" : "Add to campaign"}</button>{/if}
        </div>
        {#if message}<p class="ok" data-testid="quick-npc-message">{message}</p>{/if}
      </div>
    {/if}
  </div>
{/if}

<style>
  .qnpc { position: fixed; right: 12px; top: 56px; z-index: 30; width: min(520px, calc(100vw - 24px)); max-height: 75vh; overflow: auto; background: var(--paper-raised); color: var(--ink); border: 1px solid var(--rule); border-radius: var(--radius-l, 12px); padding: 12px; box-shadow: 0 10px 30px rgba(0, 0, 0, 0.55); display: grid; gap: 8px; }
  .qnpc__head { display: flex; justify-content: space-between; align-items: center; }
  .qnpc__list { list-style: none; margin: 0; padding: 0; max-height: 180px; overflow: auto; border: 1px solid var(--rule); }
  .qnpc__list { border-radius: var(--radius-m, 8px); }
  .qnpc__list li + li { border-top: 1px solid var(--rule); }
  .qnpc__list button { width: 100%; text-align: left; border: 0; border-radius: 0; background: transparent; }
  .qnpc__list button:hover { background: var(--paper); }
  .qnpc__list button[aria-pressed="true"] { font-weight: 700; background: var(--accent-soft); }
  .qnpc__actions { display: flex; gap: 8px; flex-wrap: wrap; }
  .qnpc__result p { margin: 4px 0; }
  .hint { font-size: var(--text-sm); color: var(--ink-muted); }
</style>
