<script lang="ts">
  import { ATTRIBUTES, CONDITIONS, DERIVED_FORMULAS, SETTING_NAMES, carryReferenceLb } from "@blackbox/engines";
  import { activeOptionalRules, optionalRuleValue } from "@blackbox/rules";
  import { RESOLVE_MAX, stackedArmor, armorText } from "@blackbox/engines";
  import type { Character } from "@blackbox/sheet-ui";
  import PortraitFrame from "../PortraitFrame.svelte";
  import Ed from "./Ed.svelte";
  import { characters } from "../../lib/creator.svelte";
  import SheetPage from "./SheetPage.svelte";
  import SheetPanel from "./SheetPanel.svelte";
  import { sheetModel, signed } from "./model";

  let { c }: { c: Character } = $props();
  const setD = (k: string) => (v: string) => characters.setDossier(c.id, k, v);
  const setC = (patch: (v: string) => Partial<Character>) => (v: string) => characters.edit(c.id, patch(v));
  const m = $derived(sheetModel(c));
  const resolveOn = $derived(optionalRuleValue(c.campaignRules, "resolve") === "individual");
  const half = $derived(Math.ceil(m.skills.length / 2));
  const stack = $derived(stackedArmor(c.armorWorn));
  const rules = $derived(activeOptionalRules(c.campaignRules));
  const injuries = ["none", "minor", "moderate", "severe", "critical"];
</script>

<SheetPage title="Character Sheet" n={1}>
  <div class="s12">
    <SheetPanel title="Identity">
      <div class="id">
        <PortraitFrame src={c.portrait} width="92px" />
        <div class="fields">
          <div class="f"><b>Character name:</b><span data-testid="ps-name"><Ed value={c.name} save={setC((v) => ({ name: v }))} label="Character name" /></span></div>
          <div class="f"><b>Player:</b><span><Ed value={c.player} save={setC((v) => ({ player: v }))} label="Player" /></span></div>
          <div class="f"><b>Occupation:</b><span>{c.occupation}</span></div>
          <div class="f"><b>Setting:</b><span>{SETTING_NAMES[c.setting]}</span></div>
          <div class="f"><b>Affiliation / org:</b><span><Ed value={c.dossier.affiliation ?? ""} save={setD("affiliation")} label="Affiliation" /></span></div>
          <div class="f"><b>Experience level:</b><span data-testid="ps-experience">{m.experienceLabel}</span></div>
          <div class="f"><b>Nationality:</b><span><Ed value={c.dossier.nationality ?? ""} save={setD("nationality")} label="Nationality" /></span></div>
          <div class="f"><b>Residence (current):</b><span><Ed value={c.dossier.residence ?? ""} save={setD("residence")} label="Residence" /></span></div>
          {#if c.startingAge}<div class="f wide"><b>Starting age:</b><span data-testid="ps-age">{c.startingAge}{c.ageTrade ? `, age trade ${c.ageTrade.points} points ${c.ageTrade.from} to ${c.ageTrade.to}` : ""}</span></div>{/if}
          <div class="f wide"><b>Concept:</b><span><Ed value={c.concept} save={setC((v) => ({ concept: v }))} label="Concept" /></span></div>
        </div>
      </div>
    </SheetPanel>
  </div>

  <div class="s5 col">
    <SheetPanel title="Attributes" note="Total 350 points">
      <div class="attrs">
        {#each ATTRIBUTES as a (a)}<div class="cell"><small>{a}</small><span class="big">{m.attrs[a]}</span></div>{/each}
      </div>
    </SheetPanel>
    <SheetPanel title="Derived statistics">
      <div class="grid d">
        <div class="cell" title={DERIVED_FORMULAS.initiative}><small>Initiative</small><span class="big">{m.stats.initiative}</span><small data-testid="ps-initiative-mod">D20 {signed(m.initiativeMod)}</small></div>
        <div class="cell" title={DERIVED_FORMULAS.resilience}><small>Resilience</small><span class="big">{m.stats.resilience}</span></div>
        <div class="cell" title={DERIVED_FORMULAS.movementIndex}><small>Movement index</small><span class="big">{m.stats.movementIndex}</span><small>walk {m.stats.walkPerRound} m / round</small></div>
        <div class="cell" title={DERIVED_FORMULAS.recovery}><small>Recovery index</small><span class="big">{m.stats.recovery}</span></div>
        <div class="cell"><small>Carry capacity</small><span class="big">{carryReferenceLb(m.attrs.STR).toFixed(1)}</span><small>lb (STR)</small></div>
        <div class="cell"><small>Armor</small><span class="big">{c.armor}</span><small>worn {armorText([stack.min, stack.max])}</small></div>
      </div>
    </SheetPanel>
    <SheetPanel title="Condition and health">
      <div class="grid hp">
        <div class="cell"><small>Health</small><span class="big">{c.health < 0 ? m.stats.health : c.health}</span><small>of {m.stats.health}</small></div>
        <div class="cell"><small>Stamina</small><span class="big">{c.stamina < 0 ? m.stats.stamina : c.stamina}</span><small>of {m.stats.stamina}</small></div>
        <div class="cell"><small>Stress</small><span class="big">{c.stress}</span><small>of 100</small></div>
        {#if resolveOn}<div class="cell" data-testid="ps-resolve"><small>Resolve</small><span class="big">{c.resolve}</span><small>of {RESOLVE_MAX}</small></div>{/if}
      </div>
      <div class="row inj"><b>Worst injury:</b>{#each injuries as i (i)}<span><span class="box" class:on={c.injury === i && i !== "none"}></span>{i}</span>{/each}</div>
      <div class="f"><b>Wounds / injuries:</b><span><Ed value={c.dossier.wounds ?? ""} save={setD("wounds")} label="Wounds and injuries" /></span></div>
    </SheetPanel>
  </div>

  <div class="s7 col">
    <SheetPanel title="Skills" note="30 core skills, current rating">
      <div class="sk">
        {#each [m.skills.slice(0, half), m.skills.slice(half)] as colSkills, ci (ci)}
          <table>
            <thead><tr><th class="r">#</th><th>Skill (attribute)</th><th class="r">%</th></tr></thead>
            <tbody>{#each colSkills as l, i (l.skill.name)}<tr><td class="r">{ci * half + i + 1}</td><td>{l.skill.name} ({l.skill.attribute})</td><td class="r"><b>{l.total}</b></td></tr>{/each}</tbody>
          </table>
        {/each}
      </div>
    </SheetPanel>
    <div class="two">
      <SheetPanel title="Active conditions">
        <table data-testid="ps-conditions-table">
          <thead><tr><th>Condition</th><th>On</th></tr></thead>
          <tbody>{#each CONDITIONS as k (k.name)}<tr><td>{k.name}</td><td><span class="box" class:on={c.conditions.includes(k.name)}></span></td></tr>{/each}</tbody>
        </table>
        {#if c.conditions.length}<p class="muted" data-testid="ps-conditions">Conditions: {c.conditions.join(", ")}</p>{/if}
      </SheetPanel>
      <SheetPanel title="In-scene tracking">
        <div class="grid t">
          <div class="cell"><small>Initiative (D20 {signed(m.initiativeMod)})</small><span class="big">&nbsp;</span><small>rolled score</small></div>
          <div class="cell"><small>Condition</small><span class="big">&nbsp;</span></div>
        </div>
      </SheetPanel>
    </div>
    <SheetPanel title="Quick combat reference">
      <ul class="ref">
        <li><b>Attack test:</b> D100, success when the roll is at or under the final skill target.</li>
        <li><b>Damage:</b> one D20 per attack; the weapon's harm profile and the target's armor (0 to 3, once per hit) decide the loss.</li>
        <li><b>Initiative:</b> roll one D20 and add the modifier ({signed(m.initiativeMod)} here) when an encounter begins; the score sets the order.</li>
        <li><b>Grapple:</b> Close Combat against the defender's declared reaction; a hold only if the attacker strictly wins (F12).</li>
        <li><b>Conditions:</b> Unwell, Ill, Weakened and Sleepless: see the condition table (F20A).</li>
      </ul>
    </SheetPanel>
  </div>

  <div class="s12">
    <SheetPanel title="Notes" note="Session">
      <div class="lines" data-testid="ps-notes"><Ed long value={c.notes} save={setC((v) => ({ notes: v }))} label="Notes" /></div>
    </SheetPanel>
    {#if c.agingReviews.length}<p class="foot" data-testid="ps-aging">Aging reviews: {c.agingReviews.map((r) => `${r.date} ${r.points} ${r.from} to ${r.to}`).join("; ")}.</p>{/if}
    {#if rules.length}<p class="foot" data-testid="ps-rules">Campaign rules: {rules.map((r) => `${r.name}: ${r.label}`).join("; ")}.</p>{/if}
    <p class="foot">Version {c.version} · saved {c.updatedAt.slice(0, 10)}</p>
  </div>
</SheetPage>

<style>
  .id { display: flex; gap: 10px; align-items: flex-start; }
  .fields { flex: 1; display: grid; grid-template-columns: 1fr 1fr; column-gap: 12px; }
  .fields .wide { grid-column: 1 / -1; }
  .col { display: grid; gap: 8px; align-content: start; }
  .attrs { display: grid; grid-template-columns: repeat(7, 1fr); gap: 3px; }
  .d { grid-template-columns: repeat(3, 1fr); }
  .hp { grid-template-columns: repeat(auto-fit, minmax(70px, 1fr)); }
  .t { grid-template-columns: 1fr 1fr; }
  .inj { font-size: 10px; margin: 4px 0; }
  .sk { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .two { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .ref { margin: 0; padding-left: 16px; font-size: 10px; }
  .muted { margin: 4px 0 0; font-size: 10px; }
  .foot { margin: 3px 0 0; font-size: 9px; color: #ccc; }
</style>
