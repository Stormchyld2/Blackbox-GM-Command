<script lang="ts">
  import { RESOLVE_MAX, equipmentById, isArmor, isWeapon, kitItems, encumbrance, ENCUMBRANCE_BANDS, totals } from "@blackbox/engines";
  import { fmtMass } from "../../lib/units";
  import type { EquipmentEntry } from "@blackbox/rules";
  import { optionalRuleValue } from "@blackbox/rules";
  import type { Character } from "@blackbox/sheet-ui";
  import Ed from "./Ed.svelte";
  import { characters } from "../../lib/creator.svelte";
  import SheetPage from "./SheetPage.svelte";
  import SheetPanel from "./SheetPanel.svelte";
  import SheetTable from "./SheetTable.svelte";
  import { sheetModel, signed } from "./model";

  let { c }: { c: Character } = $props();
  const setD = (k: string) => (v: string) => characters.setDossier(c.id, k, v);
  const setC = (patch: (v: string) => Partial<Character>) => (v: string) => characters.edit(c.id, patch(v));
  const m = $derived(sheetModel(c));
  const ids = $derived([...new Set([...kitItems(c.occupationId, { tier: c.tier, omitted: c.omitted }), ...c.extraItems])]);
  const items = $derived(ids.map((id) => equipmentById(id)).filter((e): e is EquipmentEntry => !!e));
  const weapons = $derived(items.filter(isWeapon));
  const armor = $derived(items.filter(isArmor));
  const gear = $derived(items.filter((e) => !isWeapon(e) && !isArmor(e)));
  const gearTotals = $derived(totals(ids));
  const athletics = $derived(m.skills.find((l) => l.skill.name === "Athletics")?.total ?? 0);
  const load = $derived(encumbrance(gearTotals.weightOz, m.attrs.STR, athletics));
  const tracked = $derived(["advanced", "simulation"].includes(String(optionalRuleValue(c.campaignRules, "complexity"))));
  const resolveOn = $derived(optionalRuleValue(c.campaignRules, "resolve") === "individual");
  const pad = (n: number, min: number) => Array.from({ length: Math.max(0, min - n) });
  const mark = (id: string) => (c.approved.includes(id) ? " (GM approved)" : "");
</script>

<SheetPage title="Equipment & Combat" n={3}>
  <div class="s12 top">
    <div class="f"><b>Character name:</b><span><Ed value={c.name} save={setC((v) => ({ name: v }))} label="Character name" /></span></div>
    <div class="f"><b>Occupation:</b><span>{c.occupation}</span></div>
    <div class="f"><b>Load class:</b><span data-testid="p3-loadclass">{load.percent === null ? "" : `${load.percent}% ${load.rule.band}`}</span></div>
    <div class="f"><b>Total capacity:</b><span data-testid="p3-capacity">{fmtMass(load.capacityOz)}</span></div>
  </div>

  <div class="s7 col">
    <SheetPanel title="Weapons">
      <table data-testid="ps-weapons">
        <thead><tr><th>Weapon (type)</th><th>D20 harm profile</th><th>Wt</th><th>Notes</th></tr></thead>
        <tbody>
          {#each weapons as e (e.id)}<tr><td>{e.name}{mark(e.id)}</td><td>{e.harm?.join(" / ")}</td><td>{fmtMass(e.weightOz)}</td><td>{e.notes}</td></tr>{/each}
          {#each pad(weapons.length, 5) as _, i (i)}<tr><td></td><td></td><td></td><td></td></tr>{/each}
        </tbody>
      </table>
    </SheetPanel>
    <SheetPanel title="Armor and protection" note={`Armor value ${c.armor} (0 to 3, subtracted once per hit)`}>
      <table data-testid="ps-armor">
        <thead><tr><th>Item / type</th><th class="r">Armor</th><th>Wt</th><th>Condition</th><th>Notes</th></tr></thead>
        <tbody>
          {#each armor as e (e.id)}<tr><td>{e.name}{c.armorWorn.includes(e.id) ? " (worn)" : ""}</td><td class="r">{e.armor ? (e.armor[0] === e.armor[1] ? e.armor[0] : `${e.armor[0]}–${e.armor[1]}`) : ""}</td><td>{fmtMass(e.weightOz)}</td><td></td><td>{e.notes}</td></tr>{/each}
          {#each pad(armor.length, 3) as _, i (i)}<tr><td></td><td></td><td></td><td></td><td></td></tr>{/each}
        </tbody>
      </table>
    </SheetPanel>
    <SheetPanel title="Ammunition and loads"><SheetTable {c} name="ammo" /></SheetPanel>
    <SheetPanel title="Equipment and gear" note={`${fmtMass(gearTotals.weightOz)} carried`}>
      <table data-testid="ps-gear">
        <thead><tr><th class="r">#</th><th>Item</th><th class="r">Qty</th><th>Wt</th><th>Condition</th><th>Notes</th></tr></thead>
        <tbody>
          {#each gear as e, i (e.id)}<tr><td class="r">{i + 1}</td><td>{e.name}{mark(e.id)}</td><td class="r">1</td><td>{fmtMass(e.weightOz)}</td><td></td><td></td></tr>{/each}
          {#each pad(gear.length, 6) as _, i (i)}<tr><td class="r">{gear.length + i + 1}</td><td></td><td></td><td></td><td></td><td></td></tr>{/each}
        </tbody>
      </table>
      <p class="muted">Resource tier: {c.tier}.{c.gmBuild ? " GM build: restricted and rare gear allowed by the GM." : ""} Items marked as GM approved were approved by the GM. Condition is usable, degraded or unusable, changed only by an explicit wear event (F17).</p>
    </SheetPanel>
  </div>

  <div class="s5 col">
    <SheetPanel title="Combat tracking">
      <div class="grid g2">
        <div class="cell"><small>Initiative</small><span class="big">{m.stats.initiative}</span><small data-testid="p3-init">D20 {signed(m.initiativeMod)}</small></div>
        <div class="cell"><small>Rolled score</small><span class="big">&nbsp;</span></div>
        {#if resolveOn}<div class="cell"><small>Resolve</small><span class="big">{c.resolve}</span><small>of {RESOLVE_MAX}</small></div>{/if}
        <div class="cell"><small>Armor</small><span class="big">{c.armor}</span></div>
      </div>
      <div class="f"><b>Turn / round:</b><span class="turns">{#each Array.from({ length: 10 }, (_, i) => i + 1) as n (n)}<span class="box"></span>{n} {/each}</span></div>
    </SheetPanel>
    <SheetPanel title="Combat notes"><div class="lines" data-testid="p3-combat-notes"><Ed long value={c.dossier.combatNotes ?? ""} save={setD("combatNotes")} label="Combat notes" /></div></SheetPanel>
    <SheetPanel title="Carry and load">
      <div class="f"><b>Base capacity (STR):</b><span data-testid="p3-base">{fmtMass(load.baseOz)}</span></div>
      <div class="f"><b>Athletics bonus:</b><span data-testid="p3-athletics">Athletics {athletics}: +{load.bonusPct}%</span></div>
      <div class="f"><b>Total capacity:</b><span>{fmtMass(load.capacityOz)}</span></div>
      <div class="f"><b>Current load:</b><span data-testid="p3-load">{fmtMass(gearTotals.weightOz)}</span></div>
      <div class="f"><b>Load class:</b><span>{load.percent === null ? "" : `${load.percent}% ${load.rule.band}`}</span></div>
      <div class="row" data-testid="p3-bands">
        {#each ENCUMBRANCE_BANDS as b (b.band)}<span><span class="box" class:on={load.rule.band === b.band}></span>{b.band}</span>{/each}
      </div>
      <div class="f"><b>Penalties:</b><span data-testid="p3-penalties">{load.rule.skills}; {load.rule.movement}{load.travelFactor < 1 ? `; foot travel x${load.travelFactor}` : ""}{load.immobile ? "; cannot move unaided" : ""}</span></div>
      <p class="muted">Bands are shares of total capacity: up to 50%, 51 to 75%, 76 to 100%, over 100%. {tracked ? "Tracked in this campaign (Advanced or Simulation)." : "Encumbrance is an Advanced and Simulation rule; in other modes the GM calls a load heavy only when it is plainly beyond the character's capacity."}</p>
    </SheetPanel>
    <SheetPanel title="Specialized / mission gear"><SheetTable {c} name="missionGear" /></SheetPanel>
    <SheetPanel title="Vehicles and transport"><SheetTable {c} name="transport" /></SheetPanel>
  </div>

  <div class="s12">
    <SheetPanel title="Equipment notes, maintenance and repairs"><div class="lines" data-testid="p3-equipment-notes"><Ed long value={c.dossier.equipmentNotes ?? ""} save={setD("equipmentNotes")} label="Equipment notes" /></div></SheetPanel>
  </div>
</SheetPage>

<style>
  .top { display: grid; grid-template-columns: 1fr 1fr 1fr 1fr; gap: 10px; background: #f6f6f4; padding: 3px 8px; border-radius: 4px; }
  .col { display: grid; gap: 8px; align-content: start; }
  .g2 { grid-template-columns: 1fr 1fr; }
  .turns { border: 0; }
  .muted { margin: 4px 0 0; font-size: 9px; }
</style>
