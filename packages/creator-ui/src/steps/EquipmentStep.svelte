<script lang="ts">
  import {
    ARMOR_MAX, CONSTRAINED_OMIT, EQUIPMENT, KITS_STATUS, NO_STARTING_CASH, NO_VEHICLE, NO_WEAPONS, PROFILE_BONUS, STARTING_FUNDS_BP, TIERS, fundsTotal,
    accessIn, armorText, equipmentById, formatMoney, hitRange, isArmor, isWeapon, kitFor, kitItems, encumbrance, fundsLeft, fundsLeftCents, gearSpend, skillLines, stackedArmor, totals, validateEquipment,
    type HarmProfile, type Tier,
  } from "@blackbox/engines";
  import { campaignContext, characters, session } from "../lib/creator.svelte";
  import { cardLabels } from "../lib/cards";
  import { fmtMass } from "../lib/units";

  const c = $derived(characters.selected);
  const kit = $derived(kitFor(c?.occupationId ?? ""));
  const kitIds = $derived(c ? kitItems(c.occupationId, { tier: c.tier, omitted: c.omitted }) : []);
  const ownedIds = $derived([...kitIds, ...(c?.extraItems ?? [])]);
  const gear = $derived(totals(ownedIds));
  const owned = $derived([...new Set(ownedIds)].map((id) => equipmentById(id)).filter((e): e is NonNullable<ReturnType<typeof equipmentById>> => !!e));
  const harmful = $derived(owned.filter((e) => e.harm));
  const armorPieces = $derived(owned.filter(isArmor));
  const stack = $derived(stackedArmor(c?.armorWorn ?? []));
  const athletics = $derived(c ? (skillLines(c.attributes, c.skills).find((l) => l.skill.name === "Athletics")?.total ?? 0) : 0);
  const load = $derived(c ? encumbrance(gear.weightOz, c.attributes.STR, athletics) : undefined);
  /** Players stop at 100% of capacity; GM mode (or a GM build) may go past it with the warning. */
  const mayOverload = $derived(session.gm || !!c?.gmBuild);
  const overloads = (weightOz: number) => !!c && encumbrance(gear.weightOz + weightOz, c.attributes.STR, athletics).percent !== null && (gear.weightOz + weightOz) > encumbrance(0, c.attributes.STR, athletics).capacityOz;
  const bp = $derived(c?.setting === "BP");
  const left = $derived(c ? fundsLeft(c.startingFunds, c.extraItems) : 0);
  const leftCents = $derived(c ? fundsLeftCents(c.startingFunds, c.extraItems) : 0);
  const spentCents = $derived(c ? gearSpend(c.extraItems) : 0);
  /** Added gear is paid from the starting funds (the kit is free); only a GM build may go past the balance. */
  const unaffordable = (priceMinCents: number) => !!c && bp && !c.gmBuild && priceMinCents > leftCents;
  $effect(() => { if (c && bp && c.cash > left) characters.edit(c.id, { cash: left }); });
  const profileText = (p: string[]) => p.map((x) => `${x} (+${PROFILE_BONUS[x as HarmProfile]})`).join(" to ");
  const TIER_LABEL: Record<Tier, string> = { constrained: "Constrained", ordinary: "Ordinary", "well-supported": "Well-supported" };
  /** The default total is stored as 0 ("no override"), so a campaign that never changed it keeps following the rules. */
  const setFunds = (id: string, v: number) => { const t = Math.max(0, Math.round(v || 0)); characters.edit(id, { startingFunds: t === STARTING_FUNDS_BP ? 0 : t }); };
  const findings = $derived(c ? validateEquipment({ occupationId: c.occupationId, setting: c.setting, tier: c.tier, omitted: c.omitted, extraItems: c.extraItems, approved: c.approved, gmBuild: c.gmBuild, cash: c.cash, funds: c.startingFunds, armorWorn: c.armorWorn, armor: c.armor }, c.attributes.STR).filter((f) => f.severity === "warning") : []);

  let text = $state("");
  const matches = $derived(EQUIPMENT.filter((e) => (!text || `${e.name} ${e.notes}`.toLowerCase().includes(text.toLowerCase())) && !ownedIds.includes(e.id)));
  const shown = $derived(matches);
  const n = (e: Event) => (e.currentTarget as HTMLInputElement).valueAsNumber;
</script>

{#if c}
  {@const camp = campaignContext.file}
  <p class="hint" data-testid="tier-source">
    {#if c.tierSource === "campaign"}
      Resource tier set by the campaign “{c.campaignName || "Unnamed campaign"}”.{camp && camp.id === c.campaignId && camp.tier !== c.tier ? ` A GM changed it from the campaign's ${camp.tier}.` : ""}
      {session.gm ? "GM mode: you can change it." : "Only the GM can change it."}
    {:else}
      Resource tier chosen by the player{camp ? "" : ". A GM's campaign file can set it: import one from the header"}.
    {/if}
  </p>
  {#if camp && (c.tierSource !== "campaign" || c.campaignId !== camp.id || c.tier !== camp.tier)}
    <p class="hint" data-testid="tier-offer">
      The campaign “{camp.name || "Unnamed campaign"}” sets the tier to {camp.tier}.
      <button type="button" class="plain" data-testid="tier-apply" onclick={() => characters.edit(c.id, { tier: camp.tier, tierSource: "campaign", campaignId: camp.id, campaignName: camp.name, startingStanding: (camp.startingStanding ?? []).map((x) => ({ ...x })), campaignRules: { ...(camp.optionalRuleSwitches ?? {}) } })}>Use the campaign's tier</button>
    </p>
  {/if}
  <div class="row">
    <select aria-label="Resource tier" data-testid="tier-select" disabled={c.tierSource === "campaign" && !session.gm} value={c.tier} onchange={(e) => characters.edit(c.id, { tier: TIERS.find((t) => t === e.currentTarget.value) ?? "ordinary" })}>
      {#each TIERS as t (t)}<option value={t}>{TIER_LABEL[t]}</option>{/each}
    </select>
    <span class="hint">{c.tier === "constrained" ? `Leave out exactly ${CONSTRAINED_OMIT} kit items.` : c.tier === "well-supported" ? "Kit plus the occupation's extras, or authorized shared access." : "The occupation's kit."}</span>
  </div>
  <label class="check" data-testid="gm-build-row">
    <input type="checkbox" data-testid="gm-build" checked={c.gmBuild} disabled={!session.gm} onchange={(e) => characters.edit(c.id, { gmBuild: e.currentTarget.checked })} />
    GM build: this character may take restricted or rare gear and special-authority weapons without the tier limits.
    {session.gm ? "" : "Only the GM can change this."}
  </label>
  <p class="hint" data-testid="kits-status">{KITS_STATUS} Masses and prices are approved representative estimates, provisional until playtest.</p>

  {#if !kit}
    <p class="hint">Choose an occupation to see its starting kit.</p>
  {:else}
    <div class="scroll">
      <table class="t cards" data-testid="kit-table" use:cardLabels>
        <thead><tr><th>Item</th><th class="r">Mass</th><th class="r">Price</th><th>{c.setting}</th><th>{c.tier === "constrained" ? "Leave out" : ""}</th><th>GM OK</th></tr></thead>
        <tbody>
          {#each [...kit.items, ...(c.tier === "well-supported" ? kit.extras : []), ...c.extraItems] as id (id)}
            {@const item = equipmentById(id)}
            {#if item}
              {@const a = accessIn(item, c.setting)}
              <tr class:muted={c.omitted.includes(id) && c.tier === "constrained"} data-testid="item-{id}">
                <td>{item.name}{#if c.extraItems.includes(id)} <small>(added)</small>{/if}</td>
                <td class="r">{fmtMass(item.weightOz)}</td>
                <td class="r">{formatMoney(item.priceMinCents)}–{formatMoney(item.priceMaxCents)}</td>
                <td>{a}</td>
                <td>
                  {#if c.extraItems.includes(id)}<button type="button" class="plain" aria-label="Remove {item.name}" onclick={() => characters.toggle(c.id, "extraItems", id)}>Remove</button>
                  {:else if c.tier === "constrained" && kit.items.includes(id)}<input type="checkbox" aria-label="Leave out {item.name}" checked={c.omitted.includes(id)} onchange={() => characters.toggle(c.id, "omitted", id)} />{/if}
                </td>
                <td>{#if a === "restricted" || a === "rare" || isWeapon(item)}<input type="checkbox" aria-label="GM approved {item.name}" checked={c.approved.includes(id)} onchange={() => characters.toggle(c.id, "approved", id)} />{/if}</td>
              </tr>
            {/if}
          {/each}
        </tbody>
      </table>
    </div>
    <p class="hint" data-testid="gear-totals">Carrying {fmtMass(gear.weightOz)}{load ? ` / ${fmtMass(load.capacityOz)}` : ""} · the kit is free{#if bp} · Added gear: <strong data-testid="gear-spent">{formatMoney(spentCents)}</strong> of ${fundsTotal(c.startingFunds).toLocaleString("en-US")} ({formatMoney(leftCents)} left){/if}</p>
    {#if kit.access.length}<p class="hint" data-testid="shared-access">Shared access (not owned, GM approval): {kit.access.map(([id, why]) => `${equipmentById(id)?.name ?? id} (${why})`).join("; ")}.</p>{/if}
    {#if kit.guidance}<p class="hint">{kit.guidance}</p>{/if}
  {/if}

  <h3>Add another item</h3>
  <input aria-label="Find equipment" placeholder="Find a catalogue item…" data-testid="gear-find" bind:value={text} />
  <ul class="list">
    {#each shown as e (e.id)}
      <li><button type="button" data-testid="gear-add-{e.id}" disabled={(!mayOverload && overloads(e.weightOz)) || unaffordable(e.priceMinCents)} title={unaffordable(e.priceMinCents) ? "You cannot afford this from your remaining starting funds" : !mayOverload && overloads(e.weightOz) ? "Too heavy: your load would pass 100% of your carrying capacity" : ""} onclick={() => characters.toggle(c.id, "extraItems", e.id)}><strong>{e.name}</strong><small>{e.availability[c.setting]} · costs {formatMoney(e.priceMinCents)}</small></button></li>
    {/each}
  </ul>

  {#if load}
    <p class="hint" data-testid="load-band">Load {fmtMass(gear.weightOz)} / {fmtMass(load.capacityOz)}{load.percent !== null ? ` (${load.percent}%)` : ""}: <strong>{load.rule.band}</strong>. {load.rule.skills === "None" ? "No penalties." : `Penalties: ${load.rule.skills}; ${load.rule.movement}.`} {mayOverload ? "GM mode: you may go past 100%." : "Items that would take you past 100% of capacity cannot be added."}</p>
  {/if}

  <h3>Funds and contacts</h3>
  {#if c.setting === "BP"}
    <div class="grid2">
      <label>Cash ($)<input type="number" min="0" max={left} data-testid="cash" value={c.cash} oninput={(e) => { const typed = n(e); if (Number.isNaN(typed)) return; const v = Math.min(left, Math.max(0, Math.round(typed))); characters.edit(c.id, { cash: v }); if (v !== typed) e.currentTarget.value = String(v); }} onchange={(e) => { const v = Math.min(left, Math.max(0, Math.round(n(e)) || 0)); characters.edit(c.id, { cash: v }); e.currentTarget.value = String(v); }} /></label>
      <label>Bank deposits ($)<input type="number" readonly data-testid="bank" value={Math.max(0, left - c.cash)} /></label>
      <label>Total starting funds ($)<input type="number" min="0" data-testid="funds-total" disabled={!session.gm} value={fundsTotal(c.startingFunds)} oninput={(e) => setFunds(c.id, n(e))} /></label>
    </div>
    <p class="hint">${STARTING_FUNDS_BP.toLocaleString("en-US")} total accessible funds by default, to spend. The occupation kit is free; items you add cost their lowest listed price from it (spent: {formatMoney(spentCents)}, left: {formatMoney(leftCents)}). What is left is split between cash and bank; the GM may override the total ({session.gm ? "GM mode: you can change it" : "turn on GM mode to change it"}). Kits are never converted to cash.</p>
  {:else}
    <p class="hint" data-testid="no-grant">No automatic new ${STARTING_FUNDS_BP.toLocaleString("en-US")} grant in Signal Lost or Dead Zone: only surviving resources and access persist.</p>
  {/if}
  <div class="grid2">
    <label>One plausible contact<input data-testid="contact" value={c.contact} oninput={(e) => characters.edit(c.id, { contact: e.currentTarget.value })} /></label>
    <label>Access record (employer or community facility)<input value={c.access} oninput={(e) => characters.edit(c.id, { access: e.currentTarget.value })} /></label>
  </div>
  <label class="block">Personal effects (not catalogued, no stats)<textarea rows="2" value={c.effects} oninput={(e) => characters.edit(c.id, { effects: e.currentTarget.value })}></textarea></label>
  <p class="hint">{NO_STARTING_CASH} {NO_WEAPONS} {NO_VEHICLE}</p>

  <h3>Weapons and armor</h3>
  {#if harmful.length}
    <div class="scroll">
      <table class="t cards" data-testid="weapons-table" use:cardLabels>
        <thead><tr><th>Weapon or tool</th><th>Harm profile</th><th class="r">HP lost per standard hit</th></tr></thead>
        <tbody>
          {#each harmful as w (w.id)}
            {@const r = hitRange(w.harm ?? [], c.armor)}
            <tr data-testid="weapon-{w.id}"><td>{w.name} <small>{isWeapon(w) ? "(weapon)" : "(tool, improvised)"}</small></td><td>{profileText(w.harm ?? [])}</td><td class="r">{r.min}–{r.max}</td></tr>
          {/each}
        </tbody>
      </table>
    </div>
  {:else}
    <p class="hint">No weapons or improvised tools.</p>
  {/if}
  {#each armorPieces as a (a.id)}
    <label class="check"><input type="checkbox" data-testid="worn-{a.id}" checked={c.armorWorn.includes(a.id)} onchange={() => characters.toggle(c.id, "armorWorn", a.id)} /> {a.name} (armor {armorText(a.armor ?? [0, 0])}, worn)</label>
  {/each}
  <p class="hint" data-testid="armor-stack">Worn pieces add together, capped at {ARMOR_MAX}: {armorText([stack.min, stack.max])}.</p>
  <label>Armor value (0–{ARMOR_MAX}, applied once)<input type="number" min="0" max={ARMOR_MAX} data-testid="armor-value" value={c.armor} oninput={(e) => characters.edit(c.id, { armor: Math.min(ARMOR_MAX, Math.max(0, n(e) || 0)) })} /></label>

  {#if findings.length}<ul class="warn" data-testid="equip-warnings">{#each findings as f (f.message)}<li>{f.message}</li>{/each}</ul>{/if}
{/if}

<style>
  .hint { margin: 0; color: var(--ink-muted); font-size: var(--text-sm); }
  .row { display: flex; gap: var(--space-2); align-items: center; flex-wrap: wrap; }
  h3 { margin: var(--space-2) 0 0; font-size: var(--text-sm); text-transform: uppercase; letter-spacing: 0.12em; border-bottom: 2px solid var(--ink); }
  .scroll { overflow-x: auto; }
  .t { width: 100%; border-collapse: collapse; font-size: var(--text-sm); }
  .t th, .t td { padding: 4px 6px; border-bottom: 1px solid var(--rule-soft); text-align: left; }
  .t .r { text-align: right; }
  .muted { color: var(--ink-muted); text-decoration: line-through; }
  input, select, textarea { padding: 6px; font: inherit; border: 1px solid var(--rule); background: var(--paper); color: var(--ink); }
  input[type="checkbox"] { padding: 0; }
  label { display: grid; gap: 2px; font-size: var(--text-sm); color: var(--ink-muted); }
  label.check { display: flex; gap: 6px; align-items: center; color: var(--ink); }
  .grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: var(--space-2); }
  .list { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 6px; max-height: 220px; overflow: auto; }
  .list button { width: 100%; display: grid; text-align: left; padding: 6px 8px; border: 1px solid var(--rule); background: var(--paper); color: var(--ink); font: inherit; }
  .list small { color: var(--ink-muted); }
  .warn { margin: 0; padding-left: 18px; color: var(--accent-text); font-size: var(--text-sm); }
</style>
