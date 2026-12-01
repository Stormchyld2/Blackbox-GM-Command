<script lang="ts">
  /** Digital character sheet: seven attributes, derived stats, 30 skills. Rules come from the verified data. */
  import { Plus, Printer, Trash2 } from "lucide-svelte";
  import {
    ATTRIBUTES, CREATION, DERIVED_FORMULAS, OCCUPATIONS, PRIMARY_BUDGET, SETTING_NAMES, COMPETENCIES, COMPETENCY_BUDGET, ROMAN_LEVELS, SKILL_RULES, applyOccupation, competencyById, competencyLines, competencyTotals, capacityFor, initiativeModifier, validateCompetencies, prerequisiteFindings, attributeTotal, derive,
    ageSkillCap, occupationById, resilience, secondaryRemaining, skillLines, stressBand, thresholds, validateAttributes, validateSkills, type Derived, type SettingId,
  } from "@blackbox/engines";
  import {
    CONSTRAINED_OMIT, EQUIPMENT, KITS_STATUS, LOAD_BANDS, NO_STARTING_CASH, NO_VEHICLE, NO_WEAPONS, STARTING_FUNDS_BP, TIERS, accessIn, carryReferenceLb, equipmentById, formatMass, formatMoney,
    kitFor, kitItems, loadBand, totals, validateEquipment, ARMOR_MAX, PROFILE_BONUS, armorText, hitRange, isArmor, isWeapon, stackedArmor, type HarmProfile, type Tier,
  } from "@blackbox/engines";
  import { INJURIES, effectiveAttributesOf, type Character, type CharacterStore } from "./characters.svelte";
  import type { PartyLink } from "./party";

  import ConditionsPanel from "./ConditionsPanel.svelte";
  import ResolvePanel from "./ResolvePanel.svelte";
  import { activeOptionalRules } from "@blackbox/rules";
  let { store: characters, party: partyLink }: { store: CharacterStore; party: PartyLink } = $props();

  const c = $derived(characters.selected);
  const total = $derived(c ? attributeTotal(c.attributes) : 0);
  /** Attributes as they stand now: creation scores plus play gains (F10B checkpoints, aging review). Derived statistics follow these. */
  const current = $derived(c ? effectiveAttributesOf(c) : undefined);
  const stats = $derived(c && current ? derive(current) : undefined);
  const lines = $derived(c ? skillLines(c.attributes, c.skills) : []);
  const grants = $derived(occupationById(c?.occupationId ?? "")?.grants ?? []);
  const compLines = $derived(c ? competencyLines({ grants, excluded: c.excluded, personal: c.competencies }) : []);
  const compTotals = $derived(competencyTotals(compLines));
  const slots = $derived(c ? capacityFor(compTotals.cdr, c.setting) : null);
  const kit = $derived(kitFor(c?.occupationId ?? ""));
  const equipmentState = $derived(c ? { occupationId: c.occupationId, setting: c.setting, tier: c.tier, omitted: c.omitted, extraItems: c.extraItems, approved: c.approved, gmBuild: c.gmBuild, cash: c.cash, funds: c.startingFunds, armorWorn: c.armorWorn, armor: c.armor } : undefined);
  const kitIds = $derived(c ? kitItems(c.occupationId, { tier: c.tier, omitted: c.omitted }) : []);
  const ownedIds = $derived([...kitIds, ...(c?.extraItems ?? [])]);
  const gear = $derived(totals(ownedIds));
  const ownedItems = $derived([...new Set(ownedIds)].map((id) => equipmentById(id)).filter((e): e is NonNullable<ReturnType<typeof equipmentById>> => !!e));
  const harmful = $derived(ownedItems.filter((e) => e.harm));
  const stack = $derived(stackedArmor(c?.armorWorn ?? []));
  const armorPieces = $derived(ownedItems.filter(isArmor));
  const profileText = (p: string[]) => p.map((x) => `${x} (+${PROFILE_BONUS[x as HarmProfile]})`).join(" to ");
  const load = $derived(c ? loadBand(gear.weightOz, c.attributes.STR) : undefined);
  const findings = $derived(c && equipmentState ? [...validateAttributes(c.attributes), ...validateSkills(lines, ageSkillCap(c.startingAge)), ...validateCompetencies(compLines, c.setting), ...prerequisiteFindings(compLines, c.gmBuild), ...validateEquipment(equipmentState, c.attributes.STR)] : []);
  const occSpent = $derived(lines.reduce((n, l) => n + l.occupational, 0));
  const perSpent = $derived(lines.reduce((n, l) => n + l.personal, 0));

  /** F11 4.1: the D20 modifier for an Initiative stat, shown with a sign. */
  const campaignRulesList = $derived(c ? activeOptionalRules(c.campaignRules) : []);
  const imText = (n: number) => { const m = initiativeModifier(n); return m > 0 ? `+${m}` : `${m}`; };
  const DERIVED: { key: keyof Derived; label: string; unit?: string }[] = [
    { key: "health", label: "Health" },
    { key: "stamina", label: "Stamina" },
    { key: "resilience", label: "Resilience" },
    { key: "initiative", label: "Initiative" },
    { key: "movementIndex", label: "Movement index" },
    { key: "walkPerRound", label: "Walk per round", unit: "m" },
    { key: "carryKg", label: "Reference carry", unit: "kg" },
    { key: "recovery", label: "Recovery index" },
  ];
  // Occupation picker: filter the 352 entries by setting and text.
  const pick = $state({ setting: "" as "" | SettingId, text: "" });
  const matches = $derived(
    OCCUPATIONS.filter((o) => (!pick.setting || o.setting === pick.setting) && (!pick.text || `${o.name} ${o.family}`.toLowerCase().includes(pick.text.toLowerCase()))).slice(0, 60),
  );
  const occ = $derived(c ? occupationById(c.occupationId) : undefined);
  const secondary = $derived(secondaryRemaining(c?.skills ?? {}));
  function applyOcc(id: string) {
    const o = occupationById(id);
    if (c && o) characters.setOccupation(c.id, o.id, o.name, applyOccupation(c.skills, o), o.setting);
  }

  // Competency picker: filter the 550 by tier and text.
  const cpick = $state({ tier: "" as "" | "general" | "occupational", text: "", chosen: "" });
  const cmatches = $derived(
    COMPETENCIES.filter((x) => (!cpick.tier || x.tier === cpick.tier) && (!cpick.text || `${x.name} ${x.id} ${x.skill}`.toLowerCase().includes(cpick.text.toLowerCase())) && !(c && c.competencies[x.id])).slice(0, 60),
  );
  function addCompetency() {
    if (c && cpick.chosen) {
      characters.setCompetency(c.id, cpick.chosen, 1);
      cpick.chosen = "";
    }
  }

  // Extra catalogue items.
  const gpick = $state({ text: "", chosen: "" });
  const gmatches = $derived(
    EQUIPMENT.filter((e) => (!gpick.text || `${e.name} ${e.notes}`.toLowerCase().includes(gpick.text.toLowerCase())) && !(c && ownedIds.includes(e.id))).slice(0, 60),
  );
  const TIER_LABEL: Record<Tier, string> = { constrained: "Constrained", ordinary: "Ordinary", "well-supported": "Well-supported" };

  // Current state (F07.7: recalculation never restores pools, it only clamps to the maximum).
  const cur = (v: number, max: number) => (v < 0 ? max : Math.min(v, max));
  const band = $derived(c && stats ? stressBand(c.stress, thresholds(resilience(c.attributes.WIL, c.attributes.CON))) : "composed");
  const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
  const party = $derived(c && partyLink.has(c.partyId) ? c.partyId : undefined);
  function toParty(ch: Character) {
    if (!stats) return;
    const patch = { name: ch.name, player: ch.player, hp: cur(ch.health, stats.health), maxHp: stats.health, stress: ch.stress, injury: ch.injury };
    if (party) partyLink.edit(party, patch);
    else characters.edit(ch.id, { partyId: partyLink.add(patch) });
  }

  const n = (e: Event) => (e.currentTarget as HTMLInputElement).valueAsNumber;
</script>

<div class="ch" data-testid="characters-view">
  <aside class="ch__list" aria-label="Characters">
    <button type="button" class="primary" data-testid="character-add" onclick={() => characters.add()}><Plus size={16} aria-hidden="true" /> New character</button>
    <ul>
      {#each characters.list as ch (ch.id)}
        <li>
          <button type="button" class="ch__pick" aria-current={c?.id === ch.id ? "true" : undefined} onclick={() => (characters.selectedId = ch.id)}>
            {ch.name || "Unnamed"}<small>{ch.occupation || "No occupation"}</small>
          </button>
        </li>
      {/each}
    </ul>
  </aside>

  {#if c && stats}
    <section class="sheet" aria-label="Character sheet" data-testid="character-sheet">
      <header class="sheet__head">
        <div class="grid2">
          <label>Name<input data-testid="char-name" value={c.name} oninput={(e) => characters.edit(c.id, { name: e.currentTarget.value })} /></label>
          <label>Player<input value={c.player} oninput={(e) => characters.edit(c.id, { player: e.currentTarget.value })} /></label>
          <label>Occupation<input value={c.occupation} data-testid="char-occupation" oninput={(e) => characters.edit(c.id, { occupation: e.currentTarget.value, occupationId: "" })} /></label>
          <label>Concept<input value={c.concept} oninput={(e) => characters.edit(c.id, { concept: e.currentTarget.value })} /></label>
        </div>
        <div class="sheet__actions no-print">
          <button type="button" onclick={() => window.print()}><Printer size={16} aria-hidden="true" /> Print</button>
          <button type="button" onclick={() => characters.remove(c.id)}><Trash2 size={16} aria-hidden="true" /> Delete</button>
        </div>
      </header>

      <h2>Attributes <small data-testid="attr-total" class:bad={total !== CREATION.total}>{total} / {CREATION.total}</small></h2>
      <p class="hint no-print">Start each at {CREATION.start}; {CREATION.distribute} points to distribute; each {CREATION.min}–{CREATION.max}; total exactly {CREATION.total}.</p>
      <div class="attrs">
        {#each ATTRIBUTES as a (a)}
          <label class="attr">
            <span>{a}</span>
            <input type="number" min={CREATION.min} max={CREATION.max} data-testid="attr-{a}" value={c.attributes[a]} oninput={(e) => characters.setAttribute(c.id, a, n(e))} />
            {#if current && current[a] !== c.attributes[a]}<small class="now" data-testid="attr-now-{a}">now {current[a]} ({current[a] > c.attributes[a] ? "+" : ""}{current[a] - c.attributes[a]})</small>{/if}
          </label>
        {/each}
      </div>

      {#if current && ATTRIBUTES.some((a) => current[a] !== c.attributes[a])}
        <p class="hint" data-testid="attr-now-note">The boxes above are the creation scores. “now” is what play has earned since (checkpoints and aging review); derived statistics below use the current values.</p>
      {/if}
      <h2>Derived statistics</h2>
      <div class="derived">
        {#each DERIVED as d (d.key)}
          <div class="stat" title={DERIVED_FORMULAS[d.key]}>
            <strong data-testid="derived-{d.key}">{stats[d.key]}{d.unit ? ` ${d.unit}` : ""}</strong>
            <span>{d.label}</span>
            <small>{DERIVED_FORMULAS[d.key]}</small>
            {#if d.key === "initiative"}<small data-testid="initiative-mod">D20 modifier {imText(stats.initiative)}</small>{/if}
          </div>
        {/each}
      </div>

      <h2>Occupation</h2>
      <div class="occ no-print">
        <select aria-label="Setting" bind:value={pick.setting}>
          <option value="">All settings</option>
          {#each Object.entries(SETTING_NAMES) as [id, label] (id)}<option value={id}>{label}</option>{/each}
        </select>
        <input aria-label="Find occupation" placeholder="Find an occupation or family…" bind:value={pick.text} />
        <select aria-label="Occupation" data-testid="occupation-select" value={c.occupationId} onchange={(e) => e.currentTarget.value && applyOcc(e.currentTarget.value)}>
          <option value="">{matches.length === 60 ? "Choose (first 60 matches)…" : `Choose (${matches.length} matches)…`}</option>
          {#each matches as o (o.id)}<option value={o.id}>{o.name} — {o.setting}, {o.family}</option>{/each}
        </select>
      </div>
      {#if occ}
        <p class="hint" data-testid="occupation-note">
          {occ.name} ({SETTING_NAMES[occ.setting]}, {occ.family}):
          {#if occ.primary.length}primary allocation {occ.primary.map(([sk, p]) => `${sk} +${p}`).join(", ")} = {PRIMARY_BUDGET[occ.setting]} of {SKILL_RULES.occupationalTotal}.
            {#if secondary > 0}{secondary} occupational points remain for documented secondary backgrounds.{/if}
          {:else}custom background: choose five distinct skills from prior experience with the approved setting weights.{/if}
          Applying an occupation replaces the occupational points; personal points stay.
        </p>
      {/if}

      <h2>Skills <small>occupational {occSpent}/{SKILL_RULES.occupationalTotal} · personal {perSpent}/{SKILL_RULES.personalPool}</small></h2>
      <table class="skills">
        <thead><tr><th>Skill</th><th>Attr</th><th class="r">Base</th><th class="r">Occ.</th><th class="r">Pers.</th><th class="r">Total</th></tr></thead>
        <tbody>
          {#each lines as l (l.skill.name)}
            <tr>
              <td>{l.skill.name}</td><td>{l.skill.attribute}</td><td class="r">{l.base}</td>
              <td class="r"><input type="number" min="0" aria-label="{l.skill.name} occupational" value={l.occupational} oninput={(e) => characters.setSkill(c.id, l.skill.name, "occupational", n(e))} /></td>
              <td class="r"><input type="number" min="0" aria-label="{l.skill.name} personal" value={l.personal} oninput={(e) => characters.setSkill(c.id, l.skill.name, "personal", n(e))} /></td>
              <td class="r"><strong data-testid="skill-{l.skill.name}">{l.total}</strong></td>
            </tr>
          {/each}
        </tbody>
      </table>

      <h2>Competencies <small data-testid="comp-totals">{compTotals.spent}/{COMPETENCY_BUDGET[c.setting]} points · CDR {compTotals.cdr}</small></h2>
      {#if slots}<p data-testid="slots">Slots: {slots.capacity} ({slots.extra} extra). {#if slots.next !== null}Next slot at CDR {slots.next}, {slots.remaining} to go ({Math.round(slots.progress)}%).{:else}Maximum slots reached.{/if} Retraining limit {slots.retrainingLimit}.</p>{/if}
      <div class="occ no-print">
        <select aria-label="Setting for budgets" data-testid="setting-select" value={c.setting} onchange={(e) => characters.edit(c.id, { setting: e.currentTarget.value === "SL" ? "SL" : e.currentTarget.value === "DZ" ? "DZ" : "BP" })}>
          {#each Object.entries(SETTING_NAMES) as [id, label] (id)}<option value={id}>{label} budget {COMPETENCY_BUDGET[id as SettingId]}</option>{/each}
        </select>
        <select aria-label="Competency tier" bind:value={cpick.tier}>
          <option value="">General and occupational</option><option value="general">General</option><option value="occupational">Occupational</option>
        </select>
        <input aria-label="Find competency" placeholder="Find a competency, ID or skill…" bind:value={cpick.text} />
        <select aria-label="Competency" data-testid="competency-select" bind:value={cpick.chosen}>
          <option value="">Choose ({cmatches.length === 60 ? "first 60 matches" : `${cmatches.length} matches`})…</option>
          {#each cmatches as x (x.id)}<option value={x.id}>{x.name} ({x.id}, c{x.complexity}, {x.skill})</option>{/each}
        </select>
        <button type="button" data-testid="competency-add" disabled={!cpick.chosen} onclick={addCompetency}>Add</button>
      </div>
      {#if compLines.length || grants.length}
        <table class="skills" data-testid="competencies">
          <thead><tr><th>Competency</th><th>Skill</th><th class="r">c</th><th class="r">Occ.</th><th class="r">Level</th><th class="r">Bonus</th><th class="r">Cost</th><th class="r">CDR</th><th class="no-print"></th></tr></thead>
          <tbody>
            {#each grants.filter(([id]) => c.excluded.includes(id)) as [id] (id)}
              <tr class="muted-row"><td>{competencyById(id)?.name} <small>({id}, omitted: no documented history)</small></td><td colspan="7"></td>
                <td class="no-print"><button type="button" data-testid="grant-include-{id}" onclick={() => characters.toggleGrant(c.id, id)}>Restore</button></td></tr>
            {/each}
            {#each compLines as l (l.id)}
              <tr data-testid="comp-{l.id}">
                <td>{l.competency?.name ?? l.id} <small>({l.id})</small></td>
                <td>{l.competency?.skill}</td>
                <td class="r">{l.competency?.complexity}</td>
                <td class="r">{l.occupational ? ROMAN_LEVELS[l.occupational] : "—"}</td>
                <td class="r">
                  <select aria-label="{l.competency?.name ?? l.id} level" value={l.level} onchange={(e) => characters.setCompetency(c.id, l.id, Number(e.currentTarget.value))}>
                    {#each [1, 2, 3, 4, 5].filter((x) => x >= l.occupational) as x (x)}<option value={x}>{ROMAN_LEVELS[x]}</option>{/each}
                  </select>
                </td>
                <td class="r">+{l.bonus}</td><td class="r" data-testid="cost-{l.id}">{l.cost}</td><td class="r">{l.cdr}</td>
                <td class="no-print">
                  {#if l.occupational}<button type="button" data-testid="grant-omit-{l.id}" onclick={() => characters.toggleGrant(c.id, l.id)}>Omit grant</button>
                  {:else}<button type="button" aria-label="Remove {l.competency?.name ?? l.id}" onclick={() => characters.setCompetency(c.id, l.id, 0)}>Remove</button>{/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      {/if}
      <p class="hint">Occupation grants are a proposed baseline: each needs documented history, so omit any you cannot justify (CDR recalculates). Level I gives no bonus; II to V give +5 to +20, highest only. Slots and CDR thresholds are not on the sheet yet.</p>

      <h2>Equipment and resources <small data-testid="gear-totals">{formatMass(gear.weightOz)} · {formatMoney(gear.minCents)}–{formatMoney(gear.maxCents)} reference value</small></h2>
      {#if c.gmBuild}<p class="hint" data-testid="gm-build-badge"><strong>GM build</strong>: restricted and rare gear and weapons allowed by the GM; the tier limits do not apply.</p>{/if}
      <p class="hint" data-testid="kits-status">{KITS_STATUS} Masses and prices are approved representative estimates, provisional until playtest.</p>
      <div class="occ no-print">
        <select aria-label="Resource tier" data-testid="tier-select" value={c.tier} onchange={(e) => characters.edit(c.id, { tier: TIERS.find((t) => t === e.currentTarget.value) ?? "ordinary" })}>
          {#each TIERS as t (t)}<option value={t}>{TIER_LABEL[t]}</option>{/each}
        </select>
        <span class="hint">{c.tier === "constrained" ? `Leave out exactly ${CONSTRAINED_OMIT} kit items.` : c.tier === "well-supported" ? "Kit plus the occupation's extras, or authorized shared access." : "The occupation's kit."}</span>
      </div>
      {#if !kit}
        <p class="hint">Choose an occupation to see its starting kit.</p>
      {:else}
        <table class="skills" data-testid="kit-table">
          <thead><tr><th>Item</th><th class="r">Mass</th><th class="r">Price</th><th>{c.setting}</th><th class="no-print">{c.tier === "constrained" ? "Leave out" : ""}</th><th class="no-print">GM OK</th></tr></thead>
          <tbody>
            {#each [...kit.items, ...(c.tier === "well-supported" ? kit.extras : []), ...c.extraItems] as id (id)}
              {@const item = equipmentById(id)}
              {#if item}
                {@const a = accessIn(item, c.setting)}
                <tr class:muted-row={c.omitted.includes(id) && c.tier === "constrained"} data-testid="item-{id}">
                  <td>{item.name}{#if c.extraItems.includes(id)} <small>(added)</small>{/if}</td>
                  <td class="r">{formatMass(item.weightOz)}</td>
                  <td class="r">{formatMoney(item.priceMinCents)}–{formatMoney(item.priceMaxCents)}</td>
                  <td>{a}</td>
                  <td class="no-print">
                    {#if c.extraItems.includes(id)}<button type="button" aria-label="Remove {item.name}" onclick={() => characters.toggle(c.id, "extraItems", id)}>Remove</button>
                    {:else if c.tier === "constrained" && kit.items.includes(id)}<input type="checkbox" aria-label="Leave out {item.name}" checked={c.omitted.includes(id)} onchange={() => characters.toggle(c.id, "omitted", id)} />{/if}
                  </td>
                  <td class="no-print">{#if a === "restricted" || a === "rare" || isWeapon(item)}<input type="checkbox" aria-label="GM approved {item.name}" checked={c.approved.includes(id)} onchange={() => characters.toggle(c.id, "approved", id)} />{/if}</td>
                </tr>
              {/if}
            {/each}
          </tbody>
        </table>
        {#if kit.access.length}
          <p class="hint" data-testid="shared-access">Shared access (not owned, GM approval): {kit.access.map(([id, why]) => `${equipmentById(id)?.name ?? id} (${why})`).join("; ")}.</p>
        {/if}
        {#if kit.guidance}<p class="hint">{kit.guidance}</p>{/if}
      {/if}
      <div class="occ no-print">
        <input aria-label="Find equipment" placeholder="Add another catalogue item…" bind:value={gpick.text} />
        <select aria-label="Equipment" data-testid="gear-select" bind:value={gpick.chosen}>
          <option value="">Choose ({gmatches.length === 60 ? "first 60 matches" : `${gmatches.length} matches`})…</option>
          {#each gmatches as e (e.id)}<option value={e.id}>{e.name} ({e.availability[c.setting]})</option>{/each}
        </select>
        <button type="button" data-testid="gear-add" disabled={!gpick.chosen} onclick={() => { characters.toggle(c.id, "extraItems", gpick.chosen); gpick.chosen = ""; }}>Add</button>
      </div>
      {#if load}
        <p class="hint" data-testid="load-band">Load {formatMass(gear.weightOz)} against a reference of {carryReferenceLb(c.attributes.STR).toFixed(1)} lb (STR × 0.5 kg): {load.band}{load.ratio ? `, ratio ${load.ratio.toFixed(2)}` : ""}. Burdened above {LOAD_BANDS.normal}, heavily burdened above {LOAD_BANDS.heavy}; a warning, not a limit.</p>
      {/if}
      {#if c.setting === "BP"}
        <div class="grid2">
          <label>Cash ($)<input type="number" min="0" max={STARTING_FUNDS_BP} data-testid="cash" value={c.cash} oninput={(e) => characters.edit(c.id, { cash: Math.max(0, n(e) || 0) })} /></label>
          <label>Bank deposits ($)<input type="number" readonly data-testid="bank" value={Math.max(0, STARTING_FUNDS_BP - c.cash)} /></label>
        </div>
        <p class="hint">${STARTING_FUNDS_BP.toLocaleString("en-US")} total accessible funds, split between cash and bank. Kits are never converted to cash.</p>
      {:else}
        <p class="hint" data-testid="no-grant">No automatic new ${STARTING_FUNDS_BP.toLocaleString("en-US")} grant in Signal Lost or Dead Zone: only surviving resources and access persist.</p>
      {/if}
      <div class="grid2">
        <label>One plausible contact<input value={c.contact} oninput={(e) => characters.edit(c.id, { contact: e.currentTarget.value })} /></label>
        <label>Access record (employer or community facility)<input value={c.access} oninput={(e) => characters.edit(c.id, { access: e.currentTarget.value })} /></label>
      </div>
      <label class="block">Personal effects (not catalogued, no stats)<textarea rows="2" value={c.effects} oninput={(e) => characters.edit(c.id, { effects: e.currentTarget.value })}></textarea></label>
      <p class="hint">{NO_STARTING_CASH} {NO_WEAPONS} {NO_VEHICLE}</p>

      <h2>Weapons and armor</h2>
      <p class="hint">No weapons are issued by occupation; add one from the catalogue above and tick GM approval. Harm is one D20 plus the profile adjustment, with armor 0–{ARMOR_MAX} applied once per hit (F12).</p>
      {#if harmful.length}
        <table class="skills" data-testid="weapons-table">
          <thead><tr><th>Weapon or tool</th><th>Harm profile</th><th class="r">HP lost per standard hit</th><th>Handling</th></tr></thead>
          <tbody>
            {#each harmful as w (w.id)}
              {@const r = hitRange(w.harm ?? [], c.armor)}
              <tr data-testid="weapon-{w.id}">
                <td>{w.name} <small>{isWeapon(w) ? "(weapon)" : "(tool, improvised)"}</small></td>
                <td>{profileText(w.harm ?? [])}</td>
                <td class="r">{r.min}–{r.max}</td>
                <td><small>{w.notes}</small></td>
              </tr>
            {/each}
          </tbody>
        </table>
        <p class="hint">HP lost uses this character's armor value of {c.armor} as if they were the target; for a target, use the target's own value.</p>
      {:else}
        <p class="hint">No weapons or improvised tools in the kit.</p>
      {/if}
      <div class="grid2">
        <div>
          {#each armorPieces as a (a.id)}
            <label class="check"><input type="checkbox" data-testid="worn-{a.id}" checked={c.armorWorn.includes(a.id)} onchange={() => characters.toggle(c.id, "armorWorn", a.id)} /> {a.name} (armor {armorText(a.armor ?? [0, 0])}, worn)</label>
          {:else}
            <span class="hint">No armor in the kit.</span>
          {/each}
        </div>
        <p class="hint" data-testid="armor-stack">Worn pieces add together, capped at {ARMOR_MAX}: {armorText([stack.min, stack.max])}.</p>
        <label>Armor value (0–{ARMOR_MAX}, applied once)<input type="number" min="0" max={ARMOR_MAX} data-testid="armor-value" value={c.armor} oninput={(e) => characters.edit(c.id, { armor: Math.min(ARMOR_MAX, Math.max(0, n(e) || 0)) })} /></label>
      </div>

      <h2>Current state</h2>
      <div class="derived">
        <label class="stat">Health <input type="number" min="0" max={stats.health} data-testid="cur-health" value={cur(c.health, stats.health)} oninput={(e) => characters.edit(c.id, { health: Math.min(stats.health, Math.max(0, n(e) || 0)) })} /><small>of {stats.health}</small></label>
        <label class="stat">Stamina <input type="number" min="0" max={stats.stamina} data-testid="cur-stamina" value={cur(c.stamina, stats.stamina)} oninput={(e) => characters.edit(c.id, { stamina: Math.min(stats.stamina, Math.max(0, n(e) || 0)) })} /><small>of {stats.stamina}</small></label>
        <label class="stat">Stress <input type="number" min="0" max="100" data-testid="cur-stress" value={c.stress} oninput={(e) => characters.edit(c.id, { stress: Math.min(100, Math.max(0, n(e) || 0)) })} /><small data-testid="stress-band">{cap(band)}</small></label>
        <label class="stat">Worst injury
          <select data-testid="cur-injury" value={c.injury} onchange={(e) => characters.edit(c.id, { injury: e.currentTarget.value })}>
            {#each INJURIES as i (i)}<option value={i}>{cap(i)}</option>{/each}
          </select>
        </label>
      </div>
      <ConditionsPanel {c} store={characters} />
      <ResolvePanel {c} store={characters} />
      {#if campaignRulesList.length}<p class="hint" data-testid="campaign-rules-line">Campaign rules: {campaignRulesList.map((r) => `${r.name}: ${r.label}`).join("; ")}.</p>{/if}
      <div class="no-print">
        <button type="button" data-testid="to-party" onclick={() => toParty(c)}>{party ? "Update Party entry from this sheet" : "Add to Party at a glance"}</button>
        <span class="hint">{party ? "Linked to the Party entry; the encounter tracker uses this sheet's DEX, PER and Initiative." : "Copies name, HP, stress and injury to the Campaign tab."}</span>
      </div>

      <h2>Checks</h2>
      <ul class="findings" data-testid="findings">
        {#each findings as f, i (i)}<li class={f.severity}>{f.message}</li>{:else}<li class="ok">Legal as far as these rules go.</li>{/each}
      </ul>

      <label class="block">Background<textarea rows="4" value={c.background} oninput={(e) => characters.edit(c.id, { background: e.currentTarget.value })}></textarea></label>
      <label class="block">Notes<textarea rows="4" value={c.notes} oninput={(e) => characters.edit(c.id, { notes: e.currentTarget.value })}></textarea></label>
      <p class="hint">Skill governing attributes are a working recommendation in the rules (DESIGN-NOTES). Competencies, occupations and equipment are not on the sheet yet.</p>
    </section>
  {:else}
    <p class="empty">No characters yet. Create one to start.</p>
  {/if}
</div>

<style>
  .ch { display: grid; grid-template-columns: 220px 1fr; gap: var(--space-4); padding: var(--space-4); align-items: start; }
  .ch__list { display: grid; gap: var(--space-2); }
  .ch__list ul { display: grid; gap: 4px; margin: 0; padding: 0; list-style: none; }
  .ch__pick { width: 100%; text-align: left; display: grid; padding: 8px; border: 1px solid var(--color-line); border-radius: var(--radius-s); background: var(--color-panel); color: var(--color-text); cursor: pointer; }
  .ch__pick[aria-current="true"] { border-color: var(--accent); background: var(--accent-soft); }
  .ch__pick small { color: var(--color-text-muted); }
  .sheet { display: grid; gap: var(--space-3); padding: var(--space-4); border: 1px solid var(--color-line); border-radius: var(--radius-m, 6px); background: var(--color-panel); min-width: 0; }
  .sheet__head { display: flex; gap: var(--space-3); justify-content: space-between; align-items: start; flex-wrap: wrap; }
  .grid2 { display: grid; grid-template-columns: repeat(2, minmax(160px, 1fr)); gap: var(--space-2); flex: 1; }
  label { display: grid; gap: 2px; font-size: var(--text-xs); color: var(--color-text-muted); }
  input, textarea { padding: 6px; border: 1px solid var(--color-line); border-radius: var(--radius-s); background: var(--color-bg); color: var(--color-text); font: inherit; }
  h2 { margin: var(--space-2) 0 0; font-size: var(--text-sm); text-transform: uppercase; letter-spacing: 0.1em; }
  h2 small { margin-left: 8px; font-weight: 500; letter-spacing: 0; text-transform: none; color: var(--color-text-muted); }
  h2 small.bad { color: var(--accent); font-weight: 700; }
  .hint, .empty { margin: 0; color: var(--color-text-muted); font-size: var(--text-xs); }
  .attrs { display: grid; grid-template-columns: repeat(7, minmax(60px, 1fr)); gap: var(--space-2); }
  .attr span { font-weight: 800; letter-spacing: 0.1em; color: var(--color-text); }
  .attr input { font-size: var(--text-lg, 1.1rem); text-align: center; }
  .derived { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: var(--space-2); }
  .stat { display: grid; padding: 8px; border: 1px solid var(--color-line); border-radius: var(--radius-s); }
  .stat strong { font-size: 1.4rem; }
  .stat small { color: var(--color-text-muted); font-size: 10px; }
  .occ { display: flex; flex-wrap: wrap; gap: var(--space-2); }
  .occ select { max-width: 100%; }
  .muted-row { color: var(--color-text-muted); }
  .skills select { padding: 2px; }
  .skills { width: 100%; border-collapse: collapse; font-size: var(--text-sm); }
  .skills th, .skills td { padding: 3px 6px; border-bottom: 1px solid var(--color-line); text-align: left; }
  .skills .r { text-align: right; }
  .skills input { width: 56px; text-align: right; padding: 2px 4px; }
  .findings { margin: 0; padding-left: 18px; font-size: var(--text-sm); }
  .findings .error { color: var(--accent); }
  .findings .warning { color: var(--color-text-muted); }
  .sheet__actions { display: flex; gap: var(--space-2); }
  textarea { resize: vertical; }
  @media (max-width: 900px) { .ch { grid-template-columns: 1fr; } .attrs { grid-template-columns: repeat(4, 1fr); } }
.now { color: var(--color-text-muted); font-size: var(--text-xs); }
</style>
