<script lang="ts">
  /**
   * Roll buttons for the play sheet: one click per skill, competency or attribute, using the
   * character's own current numbers (R01 to R06), then a D20 damage roll for a weapon after a
   * successful attack (F12). Penalties from conditions and injury are offered as ticks, never
   * applied by themselves, because the GM decides whether a task is affected.
   */
  import {
    ATTRIBUTES, DIFFICULTY, OUTCOME_LABELS, PROFILE_BONUS, competencyBonus, competencyById, competencyLines, conditionPenalty, equipmentById, finalTarget,
    hpLoss, injuryPenalty, injurySeverity, isWeapon, kitItems, occupationById, resolveD100, type DifficultyId, type HarmProfile, type Outcome,
  } from "@blackbox/engines";
  import { currentSkillLines, effectiveAttributesOf, type Character } from "@blackbox/sheet-ui";
  import { rollOneD100, rollOneD20 } from "../lib/rollCheck";

  let { c }: { c: Character } = $props();

  const lines = $derived(currentSkillLines(c));
  const attrs = $derived(effectiveAttributesOf(c));
  const comps = $derived(competencyLines({ grants: occupationById(c.occupationId)?.grants ?? [], excluded: c.excluded, personal: c.competencies }));
  const weapons = $derived(
    [...new Set([...kitItems(c.occupationId, { tier: c.tier, omitted: c.omitted }), ...c.extraItems])]
      .map((id) => equipmentById(id))
      .filter((e) => !!e && isWeapon(e)),
  );

  let difficulty = $state<DifficultyId>("standard");
  let situational = $state(0);
  let ticked = $state<Record<string, boolean>>({});
  let armor = $state(0);
  let profileOf = $state<Record<string, string>>({});

  /** Penalties the character could be carrying: condition effects and the worst injury. */
  const offers = $derived.by(() => {
    const out: { key: string; label: string; value: number }[] = [];
    for (const name of c.conditions) {
      const v = conditionPenalty(name);
      if (v) out.push({ key: `cond-${name}`, label: `${name} (${v})`, value: v });
    }
    const inj = injuryPenalty(c.injury as ReturnType<typeof injurySeverity>);
    if (inj) out.push({ key: "injury", label: `Injury: ${c.injury} (${inj})`, value: inj });
    return out;
  });
  const applied = $derived(offers.filter((o) => ticked[o.key]).reduce((n, o) => n + o.value, 0));

  interface Result { id: number; label: string; target: number; roll: number; outcome: Outcome }
  let results = $state<Result[]>([]);
  let lastAttack = $state<Result | null>(null);
  let damage = $state<{ text: string; id: number } | null>(null);
  let err = $state("");
  let seq = 0;

  async function check(label: string, base: number) {
    err = "";
    const target = finalTarget({ base, difficulty, situational: situational + applied });
    const roll = await rollOneD100();
    if (roll === null) { err = "The dice tray did not give a single D100. Roll one D100 in the tray and try again."; return; }
    const r: Result = { id: ++seq, label, target, roll, outcome: resolveD100(roll, target) };
    results = [r, ...results].slice(0, 10);
    lastAttack = r;
    damage = null;
  }

  const canHurt = (o: Outcome | undefined) => o === "standard" || o === "strong" || o === "exceptional" || o === "critical-success";

  async function hurt(name: string, profile: HarmProfile) {
    err = "";
    if (!lastAttack || !canHurt(lastAttack.outcome)) return;
    const d20 = await rollOneD20();
    if (d20 === null) { err = "The dice tray did not give a single D20. Roll one D20 in the tray and try again."; return; }
    const loss = hpLoss({ d20, profile, outcome: lastAttack.outcome, armor });
    damage = { id: ++seq, text: `${name}: D20 ${d20}, ${profile} profile (+${PROFILE_BONUS[profile]}), ${OUTCOME_LABELS[lastAttack.outcome]}, armor ${armor}: ${loss} HP lost (${injurySeverity(loss)} injury).` };
  }
</script>

<section class="rolls no-print" data-testid="play-rolls">
  <h3>Roll from the sheet</h3>
  <div class="row">
    <label>Difficulty
      <select data-testid="roll-difficulty" bind:value={difficulty}>
        {#each DIFFICULTY as d (d.id)}<option value={d.id}>{d.label} ({d.modifier >= 0 ? "+" : ""}{d.modifier})</option>{/each}
      </select>
    </label>
    <label>Situational<input type="number" data-testid="roll-situational" bind:value={situational} /></label>
  </div>
  {#if offers.length}
    <fieldset class="offers" data-testid="roll-offers">
      <legend>Penalties that may apply to this task (the GM decides)</legend>
      {#each offers as o (o.key)}
        <label><input type="checkbox" data-testid="offer-{o.key}" bind:checked={ticked[o.key]} /> {o.label}</label>
      {/each}
    </fieldset>
  {/if}
  {#if err}<p class="err" role="alert" data-testid="roll-error">{err}</p>{/if}
  {#if results.length}
    <div class="results" data-testid="roll-results" aria-live="polite">
      <strong data-testid="roll-latest">{results[0].label}: target {results[0].target}, rolled {results[0].roll}: {OUTCOME_LABELS[results[0].outcome]}.</strong>
      {#if results.length > 1}<ul>{#each results.slice(1) as r (r.id)}<li>{r.label}: target {r.target}, rolled {r.roll}, {OUTCOME_LABELS[r.outcome]}</li>{/each}</ul>{/if}
    </div>
  {/if}

  <h4>Skills</h4>
  <div class="grid">
    {#each lines as l (l.skill.name)}
      <button type="button" data-testid="roll-skill-{l.skill.name}" onclick={() => check(l.skill.name, l.total)}><span>{l.skill.name}</span><b>{l.total}</b></button>
    {/each}
  </div>

  {#if comps.length}
    <h4>Competencies (skill plus the competency bonus)</h4>
    <div class="grid">
      {#each comps as l (l.id)}
        {@const skill = lines.find((s) => s.skill.name === competencyById(l.id)?.skill)}
        {#if skill}
          <button type="button" data-testid="roll-comp-{l.id}" onclick={() => check(`${l.competency?.name ?? l.id} (${skill.skill.name})`, skill.total + competencyBonus(l.level))}><span>{l.competency?.name ?? l.id}</span><b>{skill.total + competencyBonus(l.level)}</b></button>
        {/if}
      {/each}
    </div>
  {/if}

  <h4>Raw attribute checks</h4>
  <div class="grid">
    {#each ATTRIBUTES as a (a)}
      <button type="button" data-testid="roll-attr-{a}" onclick={() => check(a, attrs[a])}><span>{a}</span><b>{attrs[a]}</b></button>
    {/each}
  </div>

  {#if weapons.length}
    <h4>Damage (after a successful attack)</h4>
    <div class="row">
      <label>Target armor (0 to 3)<input type="number" min="0" max="3" data-testid="roll-armor" bind:value={armor} /></label>
      <span class="hint" data-testid="roll-attack-state">{lastAttack ? (canHurt(lastAttack.outcome) ? `Last attack: ${lastAttack.label}, ${OUTCOME_LABELS[lastAttack.outcome]}.` : "The last roll failed, so there is no damage to roll.") : "Roll an attack check above first."}</span>
    </div>
    <ul class="weapons">
      {#each weapons as w (w!.id)}
        {@const profiles = (w!.harm ?? []) as HarmProfile[]}
        <li>
          <span>{w!.name}</span>
          {#if profiles.length > 1}
            <select aria-label="{w!.name} harm profile" data-testid="profile-{w!.id}" bind:value={profileOf[w!.id]}>
              {#each profiles as p (p)}<option value={p} selected={(profileOf[w!.id] ?? profiles[0]) === p}>{p}</option>{/each}
            </select>
          {:else}<small>{profiles[0]}</small>{/if}
          <button type="button" data-testid="roll-damage-{w!.id}" disabled={!lastAttack || !canHurt(lastAttack.outcome)} onclick={() => hurt(w!.name, (profileOf[w!.id] ?? profiles[0]) as HarmProfile)}>Roll damage (D20)</button>
        </li>
      {/each}
    </ul>
    {#if damage}<p data-testid="roll-damage-result"><strong>{damage.text}</strong></p>{/if}
    <p class="hint">Two profiles means the weapon can be used either way: choose how it is used. Armor is the target's, applied once (F12).</p>
  {/if}
</section>

<style>
  .rolls { display: grid; gap: var(--space-2); padding: var(--space-3); border: 1px solid var(--rule); background: var(--paper); }
  h3 { margin: 0; font-size: var(--text-sm); text-transform: uppercase; letter-spacing: 0.12em; }
  h4 { margin: var(--space-2) 0 0; font-size: var(--text-sm); border-bottom: 1px solid var(--rule); }
  .row { display: flex; gap: var(--space-2); flex-wrap: wrap; align-items: end; }
  label { display: grid; gap: 2px; font-size: var(--text-sm); color: var(--ink-muted); }
  select, input[type="number"] { padding: 6px; font: inherit; border: 1px solid var(--rule); background: var(--paper-raised); color: var(--ink); }
  input[type="number"] { width: 80px; }
  .offers { display: flex; gap: var(--space-2) var(--space-3); flex-wrap: wrap; border: 1px solid var(--rule); padding: 6px 10px; }
  .offers label { display: inline-flex; gap: 4px; align-items: center; color: var(--ink); }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 6px; }
  .grid button { display: flex; justify-content: space-between; gap: 8px; padding: 8px; border: 1px solid var(--rule); background: var(--paper-raised); color: var(--ink); font: inherit; text-align: left; }
  .grid button:hover { border-color: var(--accent); }
  .results { padding: 8px 10px; border-left: 4px solid var(--accent); background: var(--paper-raised); font-size: var(--text-sm); }
  .results ul { margin: 4px 0 0; padding-left: 18px; color: var(--ink-muted); }
  .err { margin: 0; color: var(--accent-text); }
  .hint { margin: 0; color: var(--ink-muted); font-size: var(--text-sm); }
  .weapons { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
  .weapons li { display: flex; gap: var(--space-2); align-items: center; flex-wrap: wrap; }
</style>
