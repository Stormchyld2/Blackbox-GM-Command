<script lang="ts">
  /**
   * The finished sheet, as Jason's five pages: 1 Character Sheet, 2 Competencies & Advancement,
   * 3 Equipment & Combat, 4 Finances & Resources, 5 Character Dossier. Print renders this directly.
   * `pages` picks which pages show (and print); pregens and Quick NPCs default to page 1.
   */
  import type { Character } from "@blackbox/sheet-ui";
  import Page1 from "./sheet/Page1.svelte";
  import Page2 from "./sheet/Page2.svelte";
  import Page3 from "./sheet/Page3.svelte";
  import Page4 from "./sheet/Page4.svelte";
  import Page5 from "./sheet/Page5.svelte";

<<<<<<< HEAD
  let { c, pages = [1, 2, 3, 4, 5] }: { c: Character; pages?: number[] } = $props();
</script>

<article class="paper" data-testid="print-sheet">
  {#if pages.includes(1)}<Page1 {c} />{/if}
  {#if pages.includes(2)}<Page2 {c} />{/if}
  {#if pages.includes(3)}<Page3 {c} />{/if}
  {#if pages.includes(4)}<Page4 {c} />{/if}
  {#if pages.includes(5)}<Page5 {c} />{/if}
</article>

<style>
  .paper { display: grid; gap: var(--space-4); }
  @media print { .paper { gap: 0; } }
=======
  import PortraitFrame from "./PortraitFrame.svelte";
  import SheetBanner from "./SheetBanner.svelte";

  let { c }: { c: Character } = $props();
  const attrs = $derived(effectiveAttributesOf(c));
  const stats = $derived(derive(attrs));
  const skills = $derived(currentSkillLines(c));
  const comps = $derived(competencyLines({ grants: occupationById(c.occupationId)?.grants ?? [], excluded: c.excluded, personal: c.competencies }));
  const compTotals = $derived(competencyTotals(comps));
  const levels = $derived(levelsOf(c));
  const rows = $derived(Object.entries(levels).map(([id, level]) => { const competency = competencyById(id); return { id, competency, level, bonus: competencyBonus(level), cdr: competencyCdr(competency?.complexity ?? 0, level) }; }));
  const cdrTotal = $derived(rows.reduce((n, r) => n + r.cdr, 0));
  const ids = $derived([...kitItems(c.occupationId, { tier: c.tier, omitted: c.omitted }), ...c.extraItems]);
  const gear = $derived(totals(ids));
  const items = $derived([...new Set(ids)].map((id) => equipmentById(id)).filter((e): e is NonNullable<ReturnType<typeof equipmentById>> => !!e));
  const stack = $derived(stackedArmor(c.armorWorn));
  const rules = $derived(activeOptionalRules(c.campaignRules));
  const prompts = $derived(IDENTITY_PROMPTS.filter((p) => c.identityPrompts[p.name]?.trim()));
  const imText = (n: number) => { const m = initiativeModifier(n); return m > 0 ? `+${m}` : `${m}`; };
  const DERIVED = [["health", "Health"], ["stamina", "Stamina"], ["resilience", "Resilience"], ["initiative", "Initiative"], ["movementIndex", "Movement index"], ["recovery", "Recovery index"]] as const;
</script>

<article class="paper" data-testid="print-sheet">
  <header>
    <SheetBanner title="Character Sheet" />
    <div class="idrow">
    <dl class="id">
      <div><dt>Name</dt><dd data-testid="ps-name">{c.name || "—"}</dd></div>
      <div><dt>Player</dt><dd>{c.player || "—"}</dd></div>
      <div><dt>Setting</dt><dd>{SETTING_NAMES[c.setting]}</dd></div>
      {#if c.startingAge}<div><dt>Starting age</dt><dd data-testid="ps-age">{c.startingAge}{c.ageTrade ? `, age trade ${c.ageTrade.points} points ${c.ageTrade.from} to ${c.ageTrade.to}` : ""}</dd></div>{/if}
      <div><dt>Occupation</dt><dd>{c.occupation || "—"}</dd></div>
      <div class="wide"><dt>Concept</dt><dd>{c.concept || "—"}</dd></div>
    </dl>
    <PortraitFrame src={c.portrait} width="104px" />
    </div>
  </header>

  <h3>Attributes</h3>
  <div class="attrs">{#each ATTRIBUTES as a (a)}<div><span>{a}</span><strong>{attrs[a]}</strong></div>{/each}</div>

  <h3>Derived</h3>
  <div class="derived">{#each DERIVED as [k, label] (k)}<div title={DERIVED_FORMULAS[k]}><span>{label}</span><strong>{stats[k]}</strong>{#if k === "initiative"}<small data-testid="ps-initiative-mod">D20 {imText(stats.initiative)}</small>{/if}</div>{/each}</div>

  <h3>Skills <small>{skills.reduce((n, l) => n + l.occupational, 0)}/{SKILL_RULES.occupationalTotal} occupational · {skills.reduce((n, l) => n + l.personal, 0)}/{SKILL_RULES.personalPool} personal</small></h3>
  <table>
    <thead><tr><th>Skill</th><th>Attr</th><th class="r">Base</th><th class="r">Occ.</th><th class="r">Pers.</th><th class="r">Play</th><th class="r">Total</th></tr></thead>
    <tbody>{#each skills as l (l.skill.name)}<tr><td>{l.skill.name}</td><td>{l.skill.attribute}</td><td class="r">{l.base}</td><td class="r">{l.occupational || ""}</td><td class="r">{l.personal || ""}</td><td class="r">{l.gained ? `+${l.gained}` : ""}</td><td class="r"><strong>{l.total}</strong></td></tr>{/each}</tbody>
  </table>

  <h3>Competencies <small>{compTotals.spent}/{COMPETENCY_BUDGET[c.setting]} points · CDR {cdrTotal}</small></h3>
  {#if rows.length}
    <table data-testid="ps-comps">
      <thead><tr><th>Competency</th><th>Skill</th><th class="r">Level</th><th class="r">Bonus</th><th class="r">CDR</th></tr></thead>
      <tbody>{#each rows as l (l.id)}<tr><td>{l.competency?.name ?? l.id}</td><td>{l.competency?.skill}</td><td class="r">{ROMAN_LEVELS[l.level]}</td><td class="r">+{l.bonus}</td><td class="r">{l.cdr}</td></tr>{/each}</tbody>
    </table>
  {:else}<p class="none">None.</p>{/if}

  <h3>Equipment <small>{formatMass(gear.weightOz)} · {formatMoney(gear.minCents)}–{formatMoney(gear.maxCents)}</small></h3>
  <ul class="gear" data-testid="ps-gear">{#each items as e (e.id)}<li>{e.name}{c.approved.includes(e.id) ? " (GM approved)" : ""}</li>{:else}<li class="none">No kit.</li>{/each}</ul>
  <p class="line">Resource tier: {c.tier}.{c.gmBuild ? " GM build: restricted and rare gear and weapons allowed by the GM." : ""} {c.setting === "BP" ? `Cash $${c.cash}, bank $${Math.max(0, 2500 - c.cash)}.` : "No new starting grant."} Armor {c.armor} (worn pieces {armorText([stack.min, stack.max])}).</p>
  {#if c.startingStanding.length}<p class="line" data-testid="ps-standing">Starting faction standing: {c.startingStanding.map((s) => `${s.faction} toward ${s.audience} ${s.value > 0 ? "+" : ""}${s.value}`).join("; ")}.</p>{/if}
  {#if c.contact || c.access}<p class="line">Contact: {c.contact || "—"} · Access: {c.access || "—"}</p>{/if}
  {#if c.effects}<p class="line">Personal effects: {c.effects}</p>{/if}

  <h3>Current state</h3>
  <div class="state"><div><span>Health</span><b>{c.health < 0 ? stats.health : c.health} / {stats.health}</b></div><div><span>Stamina</span><b>{c.stamina < 0 ? stats.stamina : c.stamina} / {stats.stamina}</b></div><div><span>Stress</span><b>{c.stress}</b></div><div><span>Injury</span><b>{c.injury}</b></div></div>
  {#if optionalRuleValue(c.campaignRules, "resolve") === "individual"}<p class="line" data-testid="ps-resolve">Resolve: {c.resolve} / {RESOLVE_MAX}</p>{/if}
  {#if c.agingReviews.length}<p class="line" data-testid="ps-aging">Aging reviews: {c.agingReviews.map((r) => `${r.date} ${r.points} ${r.from} to ${r.to}`).join("; ")}.</p>{/if}
  {#if rules.length}<p class="line" data-testid="ps-rules">Campaign rules: {rules.map((r) => `${r.name}: ${r.label}`).join("; ")}.</p>{/if}
  {#if prompts.length}<h3>Who they are</h3><ul class="gear" data-testid="ps-prompts">{#each prompts as p (p.name)}<li><strong>{p.name}:</strong> {c.identityPrompts[p.name]}</li>{/each}</ul>{/if}
  <p class="line" data-testid="ps-conditions">Conditions: {c.conditions.length ? c.conditions.join(", ") : "none"}</p>

  {#if c.background}<h3>Background</h3><p class="text">{c.background}</p>{/if}
  {#if c.notes}<h3>Notes</h3><p class="text">{c.notes}</p>{/if}
  <p class="stamp">Version {c.version} · saved {c.updatedAt.slice(0, 10)}</p>
</article>

<style>
  .paper { border: 2px solid var(--ink); padding: var(--space-4); background: var(--paper-raised); display: grid; gap: var(--space-2); }
  h3 { margin: var(--space-2) 0 0; font-size: var(--text-sm); text-transform: uppercase; letter-spacing: 0.12em; border-bottom: 2px solid var(--ink); }
  h3 small { font-weight: 500; letter-spacing: 0; text-transform: none; color: var(--ink-muted); }
  dl { margin: 0; }
  .idrow { display: flex; gap: var(--space-3); align-items: flex-start; }
  .idrow .id { flex: 1; }
  .id { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 6px; margin-top: var(--space-2); }
  .id .wide { grid-column: 1 / -1; }
  dt { font-size: 10px; text-transform: uppercase; letter-spacing: 0.12em; color: var(--ink-muted); }
  dd { margin: 0; font-weight: 600; border-bottom: 1px solid var(--rule); min-height: 1.3em; }
  .attrs { display: grid; grid-template-columns: repeat(7, 1fr); text-align: center; border: 1px solid var(--rule); }
  .attrs div, .derived div, .state div { display: grid; padding: 4px; }
  .attrs span, .derived span, .state span { font-size: 10px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; }
  .attrs strong { font-size: 1.3rem; }
  .derived { display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); text-align: center; border: 1px solid var(--rule); }
  .state { display: grid; grid-template-columns: repeat(4, 1fr); border: 1px solid var(--rule); text-align: center; }
  table { width: 100%; border-collapse: collapse; font-size: var(--text-sm); }
  th, td { padding: 2px 6px; border-bottom: 1px solid var(--rule-soft); text-align: left; }
  .r { text-align: right; }
  .gear { margin: 0; padding-left: 18px; columns: 2; font-size: var(--text-sm); }
  .line, .text, .none { margin: 0; font-size: var(--text-sm); white-space: pre-wrap; }
  .none { color: var(--ink-muted); }
  .stamp { margin: 0; font-size: 11px; color: var(--ink-muted); }
  @media print { .paper { border: 0; padding: 0; } }
>>>>>>> origin/main
</style>
