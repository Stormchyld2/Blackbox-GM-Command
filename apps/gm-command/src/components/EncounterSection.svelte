<script lang="ts">
  import { toasts, undoReplacesConfirm } from "../lib/toasts.svelte";
  /**
   * Encounter board and initiative tracker (F11 §4.1 to 4.4, F12, GM-02).
   * Every participant rolls one D20 and adds the Initiative modifier (IM) once
   * per encounter; highest score first, ties to the higher Initiative stat,
   * then PER, then simultaneous. Surprised participants lose their actions in
   * round 1 only. A participant may delay (and then act after any turn) or
   * ready a response. Joiners roll when they join. The quick option uses the
   * Initiative stat as the score. All values are provisional in the rules
   * (playtest F36); the numbers come from the verified data in the engines.
   */
  import { Plus, Trash2 } from "lucide-svelte";
  import {
    D20_MAX,
    OUTCOME_LABELS,
    actionBudget,
    firstRoundForJoiner,
    hpLoss,
    initiative as initiativeFor,
    initiativeModifier,
    injurySeverity,
    isSimultaneous,
    orderEncounter,
    scoreFor,
    surpriseActive,
    type HarmProfile,
    type Outcome,
  } from "@blackbox/engines";
  import { reference } from "@blackbox/rules";
  import { campaign, type Combatant } from "../lib/campaign.svelte";
  import { characters } from "../lib/characters.svelte";

  let { compact = false }: { compact?: boolean } = $props();

  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  /** Range bands as written in the verified GM-02 "Position" row. */
  const BANDS: string[] = (() => {
    const flow = reference.panels.find((p) => p.id === "combat")?.sections.find((s) => s.id === "encounter-flow");
    const row = flow?.tables[0].rows.find((r) => r[0] === "Position");
    return row ? row[1].replace(/\s*\(.*\)/, "").split(" / ").map((b) => cap(b.trim())) : [];
  })();
  const PROFILES: HarmProfile[] = ["low", "moderate", "high", "extreme"];
  const SUCCESSES: Outcome[] = ["standard", "strong", "exceptional", "critical-success"];

  let selectedId = $state("");
  const encounters = $derived(campaign.value.encounters);
  const enc = $derived(encounters.find((e) => e.id === selectedId) ?? encounters[0]);
  type Row = Combatant & { score: number | null };
  const rowsOf = (list: Combatant[], quick: boolean): Row[] => list.map((c) => ({ ...c, score: scoreFor({ d20: c.d20, initiative: c.initiative, quick }) }));
  const order = $derived(orderEncounter(rowsOf(enc?.combatants ?? [], enc?.quick ?? false)));
  const surprise = $derived(surpriseActive(enc?.combatants ?? []));
  const started = $derived(!!enc && (enc.status === "active" || enc.round > 1 || enc.turnId !== ""));
  const ended = $derived(enc?.status === "ended");
  const budget = (c: Combatant) => actionBudget({ surprised: c.surprised, round: enc?.round ?? 1, surpriseActive: surprise, unable: c.unable });
  const im = (c: Combatant) => initiativeModifier(c.initiative);
  const sign = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : "0");
  const notice = $state({ text: "" });

  // Damage helper state, per combatant id.
  // One reactive form per combatant, created on first use (never written during rendering).
  interface DamageForm {
    d20: number;
    profile: HarmProfile;
    outcome: Outcome | "environment";
  }
  const dmg = new Map<string, DamageForm>();
  function dmgFor(id: string): DamageForm {
    let form = dmg.get(id);
    if (!form) {
      const created = $state<DamageForm>({ d20: 10, profile: "low", outcome: "standard" });
      dmg.set(id, created);
      form = created;
    }
    return form;
  }
  function loss(c: Combatant) {
    const d = dmgFor(c.id);
    try {
      return hpLoss({ d20: d.d20, profile: d.profile, outcome: d.outcome === "environment" ? undefined : d.outcome, armor: c.armor });
    } catch {
      return null;
    }
  }

  function newEncounter() {
    selectedId = campaign.addEncounter();
  }
  /** F11 4.4: a joiner rolls on joining; they act this round only if their slot is later than the current turn. */
  function settleJoin(id: string, override: Partial<Combatant> = {}) {
    if (!enc) return;
    const list = enc.combatants.map((c) => (c.id === id ? { ...c, ...override } : c));
    const me = list.find((c) => c.id === id);
    if (!me || me.firstRound <= enc.round) return;
    const next = orderEncounter(rowsOf(list, enc.quick));
    campaign.editCombatant(enc.id, id, { ...override, firstRound: firstRoundForJoiner(next, enc.turnId, id, enc.round) });
  }
  function addCombatant(seed: Partial<Combatant> = {}) {
    if (!enc) return;
    // Added mid-encounter: acts next round unless their roll places them later in this round (F11 4.4).
    const id = campaign.addCombatant(enc.id, started ? { firstRound: enc.round + 1, ...seed } : seed);
    if (started && enc.quick) settleJoin(id);
  }
  function addParty() {
    for (const pc of campaign.value.pcs) {
      // A PC added from a character sheet brings its real DEX, PER and Initiative.
      const sheet = characters.list.find((x) => x.partyId === pc.id);
      const a = sheet?.attributes;
      addCombatant({
        name: String(pc.name), kind: "pc", hp: Number(pc.hp), maxHp: Number(pc.maxHp),
        ...(a ? { dex: a.DEX, per: a.PER, initiative: initiativeFor(a.DEX, a.PER) } : {}),
      });
    }
  }
  function addFromRoster(id: string) {
    const npc = campaign.value.npcs.find((n) => n.id === id);
    if (npc) addCombatant({ name: String(npc.name), kind: "npc" });
  }
  function patch(c: Combatant, p: Partial<Combatant>) {
    if (!enc) return;
    if (("d20" in p || "initiative" in p) && c.firstRound > enc.round) settleJoin(c.id, p);
    else campaign.editCombatant(enc.id, c.id, p);
  }
  function num(c: Combatant, key: "dex" | "per" | "initiative" | "hp" | "maxHp" | "armor", raw: string, max = 100) {
    const n = Number(raw);
    if (raw !== "" && Number.isFinite(n)) patch(c, { [key]: Math.min(max, Math.max(0, Math.floor(n))) });
  }
  function setD20(c: Combatant, raw: string) {
    const n = Math.floor(Number(raw));
    patch(c, { d20: raw === "" || !Number.isFinite(n) ? 0 : Math.min(D20_MAX, Math.max(0, n)) });
  }
  /** One roll per encounter (F11 4.1): rolling again is refused once there is a die. */
  function roll(c: Combatant) {
    if (c.d20 > 0) return;
    patch(c, { d20: 1 + Math.floor(Math.random() * D20_MAX) });
  }
  function fromAttributes(c: Combatant) {
    patch(c, { initiative: initiativeFor(c.dex, c.per) });
  }
  const eligible = (c: Combatant, round: number) => c.firstRound <= round && !c.unable;
  /** A readied response that is not triggered before the participant's next turn expires (F11 4.3). Returns a notice or "". */
  function expireReady(id: string): string {
    const c = enc?.combatants.find((x) => x.id === id);
    if (!enc || !c?.readied) return "";
    campaign.editCombatant(enc.id, id, { readied: "" });
    return `${c.name || "Combatant"}'s readied action expired unused. `;
  }
  /** First turn or round of a planned encounter starts combat. */
  function begin() {
    if (!enc || enc.status === "active") return;
    campaign.editEncounter(enc.id, { status: "active" });
    toasts.info("Combat begins", enc.name || "", { key: "combat-state", essential: true });
  }
  function endCombat() {
    if (!enc) return;
    campaign.editEncounter(enc.id, { status: "ended", turnId: "" });
    toasts.info("Combat ended", `${enc.name || "Encounter"} lasted ${enc.round} round${enc.round === 1 ? "" : "s"}.`, { key: "combat-state", essential: true });
  }
  function resumeCombat() {
    if (!enc) return;
    campaign.editEncounter(enc.id, { status: "active" });
    toasts.info("Combat resumed", enc.name || "", { key: "combat-state", essential: true });
  }
  function nextTurn() {
    if (!enc || !order.length || ended) return;
    begin();
    let i = order.findIndex((c) => c.id === enc.turnId);
    for (i += 1; i < order.length; i++) {
      if (eligible(order[i], enc.round)) {
        campaign.editEncounter(enc.id, { turnId: order[i].id });
        notice.text = expireReady(order[i].id);
        toasts.info(`Next up: ${order[i].name || "Combatant"}`, `Round ${enc.round}`, { key: "combat", essential: true, timeout: 3500 });
        return;
      }
    }
    nextRound();
  }
  function nextRound() {
    if (!enc || ended) return;
    begin();
    const lost = enc.combatants.filter((c) => c.delaying).map((c) => c.name || "Combatant");
    const round = enc.round + 1;
    const first = order.find((c) => eligible(c, round));
    campaign.editEncounter(enc.id, {
      round,
      turnId: first?.id ?? "",
      combatants: enc.combatants.map((c) => ({ ...c, main: false, move: false, reaction: false, delaying: false })),
    });
    toasts.info(`Round ${round} begins`, first ? `${first.name || "Combatant"} acts first.` : "", { key: "combat", essential: true, timeout: 4000 });
    notice.text =
      (lost.length ? `${lost.join(", ")} delayed and never acted, so lost that round's main action and movement; the score is unchanged. ` : "") +
      (first ? expireReady(first.id) : "") +
      "New round: actions reset. If anyone's DEX or PER changed, update the Initiative stat: IM recalculates and the D20 stays (F11 4.1).";
  }
  /** F11 4.3: delay before using any action; the turn passes on. */
  function delay(c: Combatant) {
    patch(c, { delaying: true });
    nextTurn();
  }
  /** F11 4.3: act immediately after the turn now in progress, never inside it. */
  function actAfterCurrent(c: Combatant) {
    if (!enc || !enc.turnId || enc.turnId === c.id) return;
    patch(c, { delaying: false, after: enc.turnId });
  }
  function ready(c: Combatant, text: string) {
    if (text.trim()) patch(c, { readied: text.trim(), main: true });
  }
  function triggered(c: Combatant) {
    patch(c, { readied: "", reaction: true });
    notice.text = `${c.name || "Combatant"}'s readied response happens now and uses their reaction (F11 4.3).`;
  }
  const readyDraft = new Map<string, { text: string }>();
  function draftFor(id: string) {
    let d = readyDraft.get(id);
    if (!d) {
      const created = $state({ text: "" });
      readyDraft.set(id, created);
      d = created;
    }
    return d;
  }
  function applyDamage(c: Combatant) {
    const l = loss(c);
    if (l === null) return;
    patch(c, { hp: Math.max(0, c.hp - l) });
    notice.text = `${c.name || "Combatant"} lost ${l} HP (${injurySeverity(l)} injury).${c.hp - l <= 0 ? " At zero HP: see the Injury panel (F13)." : ""}`;
  }
  const tied = (i: number) =>
    (i > 0 && isSimultaneous(order[i - 1], order[i])) || (i + 1 < order.length && isSimultaneous(order[i], order[i + 1]));
</script>

<div class="eb" class:eb--compact={compact} data-testid="encounter-section">
  <div class="eb__top">
    {#if encounters.length}
      <select aria-label="Encounter" data-testid="encounter-select" value={enc?.id} onchange={(e) => (selectedId = e.currentTarget.value)}>
        {#each encounters as e (e.id)}<option value={e.id}>{e.name || "Unnamed encounter"}</option>{/each}
      </select>
    {/if}
    <button type="button" data-testid="add-encounter" onclick={newEncounter}><Plus size={15} aria-hidden="true" /> New encounter</button>
    {#if enc}
      <button type="button" class="muted" aria-label="Delete encounter: {enc.name || 'Unnamed encounter'}" onclick={() => { if (undoReplacesConfirm() || confirm(`Delete ${enc.name || "this encounter"}?`)) campaign.removeEncounter(enc.id); }}><Trash2 size={14} aria-hidden="true" /> Delete</button>
    {/if}
  </div>

  {#if !enc}
    <p class="muted-text">No encounters yet. A round is 6 seconds. Each participant rolls one D20 for initiative at the start (F11 4.1).</p>
  {:else}
    <div class="eb__head">
      <input class="eb__name" aria-label="Encounter name" value={enc.name} oninput={(e) => campaign.editEncounter(enc.id, { name: e.currentTarget.value })} />
      <strong data-testid="round">Round {enc.round}</strong>
      <span class="tag" data-testid="combat-state">{ended ? "Combat ended" : started ? "Combat active" : "Not started"}</span>
      <button type="button" data-testid="next-turn" onclick={nextTurn} disabled={ended}>Next turn</button>
      <button type="button" data-testid="next-round" onclick={nextRound} disabled={ended}>Next round</button>
      {#if ended}<button type="button" data-testid="resume-combat" onclick={resumeCombat}>Resume combat</button>{:else if started}<button type="button" data-testid="end-combat" onclick={endCombat}>End combat</button>{/if}
      <label class="check" title="F11 4.1 quick option: the Initiative stat is the score and nothing is rolled">
        <input type="checkbox" data-testid="quick-mode" checked={enc.quick} onchange={(e) => campaign.editEncounter(enc.id, { quick: e.currentTarget.checked })} /> Quick (stat is score)
      </label>
    </div>
    {#if surprise && enc.round === 1}<p class="eb__notice" data-testid="surprise-banner">Surprise round: surprised participants have no main action, movement or reaction in round 1 only (F11 4.2).</p>{/if}
    {#if notice.text}<p class="eb__notice" role="status" data-testid="encounter-notice">{notice.text}</p>{/if}

    <div class="eb__add">
      <button type="button" data-testid="add-combatant" onclick={() => addCombatant()}><Plus size={15} aria-hidden="true" /> Combatant</button>
      <button type="button" data-testid="add-party" onclick={addParty}>Add party</button>
      {#if campaign.value.npcs.length}
        <select aria-label="Add NPC from roster" value="" onchange={(e) => { addFromRoster(e.currentTarget.value); e.currentTarget.value = ""; }}>
          <option value="">Add NPC from roster…</option>
          {#each campaign.value.npcs as n (n.id)}<option value={n.id}>{n.name || "Unnamed NPC"}</option>{/each}
        </select>
      {/if}
    </div>

    <ol class="eb__list" data-testid="initiative-order">
      {#each order as c, i (c.id)}
        <li class="comb" class:comb--turn={enc.turnId === c.id} data-testid="combatant" aria-current={enc.turnId === c.id ? "step" : undefined}>
          <div class="comb__line">
            <span class="comb__mark" aria-hidden="true">{enc.turnId === c.id ? "▶" : i + 1}</span>
            <input class="comb__name" aria-label="Name" placeholder="Name" value={c.name} oninput={(e) => patch(c, { name: e.currentTarget.value })} />
            <span class="comb__init" data-testid="combatant-initiative" title="D20 + IM; the Initiative stat is {c.initiative}">
              {#if c.score === null}Not rolled{:else}Score {c.score}{/if}{#if !enc.quick && c.score !== null} <small>(D20 {c.d20} {sign(im(c))})</small>{/if}
            </span>
            {#if tied(i)}<span class="tag" data-testid="tied-tag" title="Same initiative and PER: simultaneous declared actions, GM adjudicates (F11)">Simultaneous</span>{/if}
            {#if !c.aware}<span class="tag" title="No reaction until aware (F11 4.4)">Unaware</span>{/if}
            {#if c.firstRound > enc.round}<span class="tag" data-testid="joiner-tag" title="F11 4.4: first acts next round">Joins round {c.firstRound}</span>{/if}
            {#if c.unable}<span class="tag">Unable: skips turn</span>{/if}
            {#if c.delaying}<span class="tag" data-testid="delaying-tag">Delaying</span>{/if}
            {#if c.surprised && surprise}<span class="tag tag--alert" data-testid="surprised-tag">Surprised</span>{/if}
            {#if c.maxHp > 0 && c.hp === 0}<span class="tag tag--alert">0 HP</span>{/if}
            <button type="button" class="icon" aria-label="Remove combatant: {c.name || 'Unnamed combatant'}" onclick={() => { if (enc && confirm(`Remove ${c.name || "this combatant"}?`)) campaign.removeCombatant(enc.id, c.id); }}><Trash2 size={14} aria-hidden="true" /></button>
          </div>
          <div class="comb__grid">
            <label>Type
              <select value={c.kind} onchange={(e) => patch(c, { kind: e.currentTarget.value === "pc" ? "pc" : "npc" })}>
                <option value="pc">PC</option><option value="npc">NPC</option>
              </select>
            </label>
            <label>DEX<input type="number" min="0" max="100" value={c.dex} oninput={(e) => num(c, "dex", e.currentTarget.value)} /></label>
            <label>PER<input type="number" min="0" max="100" value={c.per} oninput={(e) => num(c, "per", e.currentTarget.value)} /></label>
            <label>Initiative stat (IM {sign(im(c))})
              <span class="comb__initrow">
                <input type="number" min="0" max="100" aria-label="Initiative" data-testid="initiative-input" value={c.initiative} oninput={(e) => num(c, "initiative", e.currentTarget.value)} />
                <button type="button" title="floor((DEX + PER) / 2)" data-testid="init-from-attributes" onclick={() => fromAttributes(c)}>From DEX+PER</button>
              </span>
            </label>
            {#if !enc.quick}
              <label>D20 (once per encounter)
                <span class="comb__initrow">
                  <input type="number" min="1" max="20" aria-label="Initiative D20" data-testid="d20-input" value={c.d20 || ""} oninput={(e) => setD20(c, e.currentTarget.value)} />
                  <button type="button" data-testid="roll-d20" disabled={c.d20 > 0} title="Rolled once; not re-rolled each round" onclick={() => roll(c)}>Roll</button>
                </span>
              </label>
            {/if}
            <label>Range band
              <select value={c.band} onchange={(e) => patch(c, { band: e.currentTarget.value })}>
                <option value="">—</option>
                {#each BANDS as b (b)}<option value={b}>{b}</option>{/each}
              </select>
            </label>
            <label>HP<span class="comb__initrow">
              <input type="number" min="0" max="99" aria-label="HP now" value={c.hp} oninput={(e) => num(c, "hp", e.currentTarget.value, 99)} />
              <span>/</span>
              <input type="number" min="0" max="99" aria-label="HP max" value={c.maxHp} oninput={(e) => num(c, "maxHp", e.currentTarget.value, 99)} />
            </span></label>
            <label>Armor (0–3)<input type="number" min="0" max="3" value={c.armor} oninput={(e) => num(c, "armor", e.currentTarget.value, 3)} /></label>
          </div>
          <div class="comb__used" role="group" aria-label="Actions used this round">
            {#if budget(c).main}
              <label class="check"><input type="checkbox" data-testid="used-main" checked={c.main} onchange={(e) => patch(c, { main: e.currentTarget.checked })} /> Main</label>
              <label class="check"><input type="checkbox" data-testid="used-move" checked={c.move} onchange={(e) => patch(c, { move: e.currentTarget.checked })} /> Move</label>
              <label class="check"><input type="checkbox" data-testid="used-reaction" checked={c.reaction} onchange={(e) => patch(c, { reaction: e.currentTarget.checked })} /> Reaction</label>
            {:else}
              <span class="tag" data-testid="no-actions">{c.unable ? "Unable to act" : "No main, move or reaction this round"}</span>
            {/if}
            <label class="check"><input type="checkbox" checked={c.aware} onchange={(e) => patch(c, { aware: e.currentTarget.checked })} /> Aware</label>
            <label class="check"><input type="checkbox" data-testid="surprised-check" checked={c.surprised} onchange={(e) => patch(c, { surprised: e.currentTarget.checked })} /> Surprised</label>
            <label class="check"><input type="checkbox" checked={c.unable} onchange={(e) => patch(c, { unable: e.currentTarget.checked })} /> Unable to act</label>
          </div>
          <div class="comb__used" role="group" aria-label="Delay and ready">
            {#if enc.turnId === c.id}
              <button type="button" data-testid="delay" disabled={c.main || c.move} title="Only before using any action (F11 4.3)" onclick={() => delay(c)}>Delay</button>
            {/if}
            {#if c.delaying && enc.turnId && enc.turnId !== c.id}
              <button type="button" data-testid="act-after" title="Act immediately after the current turn ends (F11 4.3)" onclick={() => actAfterCurrent(c)}>Act after this turn</button>
            {/if}
            {#if c.readied}
              <span class="tag" data-testid="readied-tag">Readied: {c.readied}</span>
              <button type="button" data-testid="ready-triggered" onclick={() => triggered(c)}>Triggered (uses reaction)</button>
            {:else}
              <input aria-label="Readied trigger and response" placeholder="Ready: trigger → response" value={draftFor(c.id).text} oninput={(e) => (draftFor(c.id).text = e.currentTarget.value)} />
              <button type="button" data-testid="ready" disabled={c.main} title="Spends the main action (F11 4.3)" onclick={() => { ready(c, draftFor(c.id).text); draftFor(c.id).text = ""; }}>Ready</button>
            {/if}
          </div>
          <input class="comb__note" aria-label="Condition and resources" placeholder="Condition, resources, intent" value={c.note} oninput={(e) => patch(c, { note: e.currentTarget.value })} />
          <details class="dmg">
            <summary>Damage (one D20, F12)</summary>
            <div class="dmg__grid">
              <label>D20<input type="number" min="1" max="20" value={dmgFor(c.id).d20} oninput={(e) => (dmgFor(c.id).d20 = Number(e.currentTarget.value))} /></label>
              <label>Harm profile
                <select value={dmgFor(c.id).profile} onchange={(e) => (dmgFor(c.id).profile = e.currentTarget.value as HarmProfile)}>
                  {#each PROFILES as p (p)}<option value={p}>{cap(p)}</option>{/each}
                </select>
              </label>
              <label>Success degree
                <select value={dmgFor(c.id).outcome} onchange={(e) => (dmgFor(c.id).outcome = e.currentTarget.value as Outcome | "environment")}>
                  {#each SUCCESSES as o (o)}<option value={o}>{OUTCOME_LABELS[o]}</option>{/each}
                  <option value="environment">Environmental (no degree)</option>
                </select>
              </label>
              <span class="dmg__result" data-testid="damage-result">{loss(c) === null ? "D20 must be 1–20" : `HP loss ${loss(c)} (${injurySeverity(loss(c) ?? 0)})`}</span>
              <button type="button" data-testid="apply-damage" onclick={() => applyDamage(c)}>Apply</button>
            </div>
          </details>
        </li>
      {/each}
    </ol>
    <p class="muted-text">Order: highest score (D20 + IM) first, ties to the higher Initiative stat, then PER, then simultaneous. One main action, one movement and one reaction per round; unused actions expire. Provisional values pending playtest (F11 4.1 to 4.4, F36). Someone who leaves is removed; if they return after leaving they join again and roll again.</p>
    <label class="eb__notes">Encounter notes<textarea rows="2" value={enc.notes} oninput={(e) => campaign.editEncounter(enc.id, { notes: e.currentTarget.value })}></textarea></label>
  {/if}
</div>

<style>
  .eb {
    display: grid;
    gap: var(--space-2);
  }
  .eb__top,
  .eb__head,
  .eb__add {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }
  .eb__name {
    flex: 1;
    min-width: 120px;
  }
  .eb__notice {
    margin: 0;
    padding: 6px 10px;
    border: 1px solid var(--color-line);
    border-left: 3px solid var(--accent);
    border-radius: var(--radius-s);
    font-size: var(--text-sm);
  }
  .eb__list {
    display: grid;
    gap: var(--space-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .comb {
    display: grid;
    gap: 6px;
    padding: 8px 10px;
    border: 1px solid var(--color-line);
    border-radius: var(--radius-s);
    background: var(--color-bg);
  }
  .comb--turn {
    border-color: var(--accent);
    background: var(--accent-soft);
  }
  .comb__line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }
  .comb__mark {
    min-width: 1.6em;
    text-align: center;
    font-weight: 800;
  }
  .comb__name {
    flex: 1;
    min-width: 100px;
    font-weight: 700;
  }
  .comb__init {
    font-size: var(--text-sm);
    font-weight: 700;
  }
  .comb__grid,
  .dmg__grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(110px, 1fr));
    gap: 6px;
    align-items: end;
  }
  .comb__initrow {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .comb__initrow input {
    width: 100%;
  }
  .comb__used {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
  }
  .tag {
    padding: 0 6px;
    border: 1px solid var(--color-line);
    border-radius: 999px;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }
  .tag--alert {
    border-color: var(--accent);
    color: var(--color-text);
  }
  .dmg summary {
    cursor: pointer;
    font-size: var(--text-sm);
    font-weight: 600;
  }
  .dmg__result {
    font-size: var(--text-sm);
    font-weight: 700;
  }
  .muted-text {
    margin: 0;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
  }
  label {
    display: grid;
    gap: 3px;
    color: var(--color-text-muted);
    font-size: var(--text-xs);
    font-weight: 600;
  }
  label.check {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--color-text);
    font-size: var(--text-sm);
  }
  input:not([type="checkbox"]),
  select,
  textarea {
    min-width: 0;
    padding: 5px 8px;
    border: 1px solid var(--color-line);
    border-radius: var(--radius-s);
    background: var(--color-panel);
    color: var(--color-text);
    font: inherit;
    font-size: var(--text-sm);
  }
  button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 4px 10px;
    border: 1px solid var(--color-line);
    border-radius: var(--radius-s);
    background: transparent;
    color: var(--color-text);
    font-size: var(--text-sm);
    font-weight: 600;
    cursor: pointer;
  }
  button:hover {
    background: var(--color-panel-raised);
  }
  button.muted,
  button.icon {
    color: var(--color-text-muted);
    font-weight: 500;
  }
</style>
