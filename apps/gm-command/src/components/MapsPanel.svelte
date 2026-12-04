<script lang="ts">
  /**
   * The Maps workspace, used full size in the Maps nav section and compact in
   * the GM Screen modal. One map at a time: its image with numbered pins on
   * top, a pin editor, and a list of maps (child maps nested under parents).
   * Pins and their notes are GM-only and drawn here only; casting sends the
   * clean image (see lib/maps.svelte.ts).
   */
  import { ArrowLeft, Eye, EyeOff, ImagePlus, MapPin as PinIcon, MonitorPlay, Plus, Trash2 } from "lucide-svelte";
  import { campaign } from "../lib/campaign.svelte";
  import { cast } from "../lib/cast.svelte";
  import { COLLECTION_BY_KEY } from "../lib/collections";
  import { imageUrl } from "../lib/handoutImages";
  import { jumpTo } from "../lib/jump";
  import { ERAS, eraInfo } from "../lib/era";
  import { settings } from "../lib/settings.svelte";
  import { rectBetween } from "@blackbox/engines";
  import { PIN_CATEGORIES, PIN_CATEGORY_LABEL, PIN_KINDS, PIN_KIND_LABEL, castMap, mapMatches, castProblem, maps, type MapPin, type PinCategory, type PinKind, type MapRecord } from "../lib/maps.svelte";
  import { ui } from "../lib/ui.svelte";

  let { compact = false }: { compact?: boolean } = $props();

  const current = $derived(maps.current);
  let url = $state<string | null>(null);
  let placing = $state(false);
  let showGm = $state(true);
  let confirmDelete = $state(false);
  /** Categories switched off in the filter. A view setting only: nothing is changed on the map. */
  // Find maps: search words, chosen tags, and (optionally) only the era chosen in the top bar. A view setting only.
  let query = $state("");
  let tagFilter = $state<string[]>([]);
  let thisEra = $state(false);
  let tagDraft = $state("");
  const filter = $derived({ text: query, tags: tagFilter.filter((t) => maps.allTags.includes(t)), era: thisEra ? settings.value.era : ("" as const) });
  const filtering = $derived(!!query.trim() || filter.tags.length > 0 || thisEra);
  const found = $derived(maps.list.filter((m) => mapMatches(m, filter)));
  const toggleTag = (t: string) => (tagFilter = tagFilter.includes(t) ? tagFilter.filter((x) => x !== t) : [...tagFilter, t]);
  function addTag() {
    if (current) maps.addTag(current.id, tagDraft);
    tagDraft = "";
  }
  let hiddenCats = $state<PinCategory[]>([]);
  let selectedPin = $state<string | null>(null);
  let stage = $state<HTMLElement>();
  // Fog of war: drag a rectangle on the map to uncover it for players.
  let fogTool = $state(false);
  let fogDrag = $state<{ ax: number; ay: number; x: number; y: number } | null>(null);
  const fogOn = $derived(!!current?.fog.enabled);
  function fogDown(event: PointerEvent) {
    if (!fogTool || !stage || event.target !== stage && !(event.target instanceof HTMLImageElement) && !(event.target as Element).classList?.contains("fogsvg")) return;
    const f = fraction(event);
    fogDrag = { ax: f.x, ay: f.y, x: f.x, y: f.y };
    stage.setPointerCapture?.(event.pointerId);
  }
  function fogMove(event: PointerEvent) { if (fogDrag && stage) fogDrag = { ...fogDrag, ...fraction(event) }; }
  function fogUp() {
    if (fogDrag && current) {
      const r = rectBetween({ x: fogDrag.ax, y: fogDrag.ay }, { x: fogDrag.x, y: fogDrag.y });
      if (r && !maps.revealArea(current.id, r)) maps.error = "A map holds at most 100 uncovered areas. Cover some again first.";
    }
    fogDrag = null;
  }
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  let drag = $state<{ id: string; x: number; y: number } | null>(null);

  // Show the first map when none is chosen yet (or the chosen one is gone).
  $effect(() => {
    if (!maps.current) maps.select(maps.roots[0]?.id ?? maps.list[0]?.id ?? null);
  });
  // Load the image for the current map.
  const imageId = $derived(current?.imageId);
  const mapId = $derived(current?.id);
  $effect(() => {
    const id = imageId;
    void mapId;
    url = null;
    selectedPin = null;
    placing = false;
    fogTool = false;
    fogDrag = null;
    confirmDelete = false;
    if (id) void imageUrl(id).then((u) => (url = u));
  });

  const catShown = (p: MapPin) => !hiddenCats.includes(p.category);
  const pins = $derived((current?.pins ?? []).filter((p) => (showGm || !p.gmOnly) && catShown(p)));
  const catCount = (c: PinCategory) => (current?.pins ?? []).filter((p) => p.category === c).length;
  const toggleCat = (c: PinCategory) => (hiddenCats = hiddenCats.includes(c) ? hiddenCats.filter((x) => x !== c) : [...hiddenCats, c]);
  const pin = $derived(current?.pins.find((p) => p.id === selectedPin));
  const problem = $derived(castProblem(current));
  const pos = (p: MapPin) => (drag?.id === p.id ? drag : p);

  /** Records a pin can point at. Read from the campaign; never changed here. */
  function targets(kind: PinKind): { id: string; label: string }[] {
    const c = campaign.value;
    if (kind === "npc") return c.npcs.map((i) => ({ id: i.id, label: COLLECTION_BY_KEY.npcs.summary(i) }));
    if (kind === "location") return c.locations.map((i) => ({ id: i.id, label: COLLECTION_BY_KEY.locations.summary(i) }));
    if (kind === "faction") return c.factions.map((f) => ({ id: f.id, label: f.name || "Unnamed faction" }));
    if (kind === "map") return maps.list.filter((m) => m.id !== current?.id).map((m) => ({ id: m.id, label: m.name || "Untitled map" }));
    return [];
  }
  const targetLabel = (p: MapPin) => (p.kind === "note" ? "" : (targets(p.kind).find((t) => t.id === p.targetId)?.label ?? ""));
  const pinTitle = (p: MapPin) => p.label || targetLabel(p) || `Pin ${p.n}`;

  function fraction(event: { clientX: number; clientY: number }) {
    const r = stage!.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (event.clientX - r.left) / (r.width || 1))), y: Math.min(1, Math.max(0, (event.clientY - r.top) / (r.height || 1))) };
  }
  function onStageClick(event: MouseEvent) {
    if (!placing || !current || !stage) return;
    const { x, y } = fraction(event);
    const id = maps.addPin(current.id, x, y);
    if (id) selectedPin = id;
    placing = false;
  }
  function startDrag(event: PointerEvent, p: MapPin) {
    selectedPin = p.id;
    if (placing) return;
    drag = { id: p.id, x: p.x, y: p.y };
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
  }
  function moveDrag(event: PointerEvent) {
    if (drag && stage) drag = { id: drag.id, ...fraction(event) };
  }
  function endDrag() {
    if (drag && current) maps.editPin(current.id, drag.id, { x: drag.x, y: drag.y });
    drag = null;
  }
  function nudge(event: KeyboardEvent, p: MapPin) {
    const d = event.shiftKey ? 0.05 : 0.01;
    const move: Record<string, [number, number]> = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] };
    const m = move[event.key];
    if (!m || !current) return;
    event.preventDefault();
    maps.editPin(current.id, p.id, { x: Math.min(1, Math.max(0, p.x + m[0])), y: Math.min(1, Math.max(0, p.y + m[1])) });
  }

  /** Follow a pin: open the child map, or jump to the linked record. */
  async function follow(p: MapPin) {
    if (p.kind === "map") {
      if (maps.byId(p.targetId)) maps.open(p.targetId);
    } else if (p.kind !== "note" && p.targetId) {
      const section = p.kind === "npc" ? "npcs" : p.kind === "location" ? "locations" : "factions";
      // The jump reuses the campaign's own landing highlight. It closes this modal on the GM Screen.
      ui.mapsOpen = false;
      await jumpTo(`c:${section}`, p.targetId);
    }
  }

  async function chooseImage(files: FileList | null | undefined) {
    const f = files?.[0];
    if (f && current) await maps.setImage(current.id, f);
  }
  async function castIt(m: MapRecord) {
    await castMap(m.id);
  }
</script>

{#snippet row(m: MapRecord, level: number, seen: string[])}
  <li>
    <button type="button" class="ml__item" class:ml__item--on={m.id === current?.id} style:padding-left="{8 + level * 14}px" aria-current={m.id === current?.id ? "true" : undefined} data-testid="map-row" onclick={() => maps.select(m.id)}>
      <span class="ml__name">{m.name || "Untitled map"}</span>
      <span class="ml__badge" class:ml__badge--on={m.revealed}>{m.revealed ? "Revealed" : "Hidden"}</span>
    </button>
    {#if level < 6}
      {@const kids = maps.childrenOf(m.id).filter((k) => !seen.includes(k.id))}
      {#if kids.length}
        <ul>{#each kids as k (k.id)}{@render row(k, level + 1, [...seen, m.id])}{/each}</ul>
      {/if}
    {/if}
  </li>
{/snippet}

<div class="mp" class:mp--compact={compact} data-testid="maps-panel">
  <aside class="ml" aria-label="Maps">
    <button type="button" class="mp__btn" data-testid="map-add" onclick={() => maps.add()}><Plus size={15} aria-hidden="true" /> Add map</button>
    {#if maps.list.length}
      <input type="search" class="ml__search" placeholder="Find a map" aria-label="Find a map" data-testid="map-search" bind:value={query} />
      {#if maps.allTags.length}
        <div class="cf" role="group" aria-label="Filter maps by tag" data-testid="map-tag-filter">
          {#each maps.allTags as t (t)}<button type="button" class="cf__chip" aria-pressed={filter.tags.includes(t)} data-testid="map-tag-chip" onclick={() => toggleTag(t)}>{t}</button>{/each}
        </div>
      {/if}
      <label class="ml__era"><input type="checkbox" data-testid="map-this-era" bind:checked={thisEra} /> Only {eraInfo(settings.value.era).label} and all-era maps</label>
      {#if filtering}
        <ul class="ml__list" data-testid="map-results">
          {#each found as m (m.id)}{@render row(m, 0, [m.id])}{:else}<li class="mp__hint" data-testid="map-no-match">No map matches.</li>{/each}
        </ul>
      {:else}
        <ul class="ml__list">{#each maps.roots as m (m.id)}{@render row(m, 0, [])}{/each}</ul>
      {/if}
    {:else}
      <p class="mp__hint" data-testid="maps-empty">No maps yet. Add one, then import an image for it.</p>
    {/if}
  </aside>

  <section class="mw">
    {#if maps.error}<p class="mp__err" role="alert" data-testid="map-error">{maps.error}</p>{/if}
    {#if current}
      <div class="mw__head">
        {#if maps.trail.length}
          <button type="button" class="mp__btn" data-testid="map-back" onclick={() => maps.back()}><ArrowLeft size={15} aria-hidden="true" /> Back to {maps.byId(maps.trail.at(-1)!)?.name || "previous map"}</button>
        {/if}
        <label class="mw__name">Name<input data-testid="map-name" value={current.name} oninput={(e) => maps.edit(current.id, { name: e.currentTarget.value })} /></label>
        <label class="mw__src">Source and licence<input data-testid="map-source" placeholder="e.g. OpenStreetMap contributors (ODbL), or drawn by me" value={current.source} oninput={(e) => maps.edit(current.id, { source: e.currentTarget.value })} /></label>
      </div>

      <div class="mw__head">
        <label class="mw__era">Era
          <select data-testid="map-era" value={current.era} onchange={(e) => maps.edit(current.id, { era: ERAS.find((x) => x.id === e.currentTarget.value)?.id ?? "" })}>
            <option value="">All eras</option>
            {#each ERAS as e (e.id)}<option value={e.id}>{e.label}</option>{/each}
          </select>
        </label>
        <div class="mw__tags" data-testid="map-tags">
          {#each current.tags as t (t)}<span class="ml__badge">{t} <button type="button" class="tagx" aria-label="Remove tag {t}" data-testid="map-tag-remove" onclick={() => maps.removeTag(current.id, t)}>×</button></span>{/each}
          <input class="tagin" placeholder="Add tag, then Enter" aria-label="Add a tag" data-testid="map-tag-input" bind:value={tagDraft} onkeydown={(e) => { if (e.key === "Enter") { e.preventDefault(); addTag(); } }} />
        </div>
      </div>

      <div class="mw__bar">
        <label class="mp__btn mp__file"><ImagePlus size={15} aria-hidden="true" /> {current.imageId ? "Replace image" : "Import image"}
          <input type="file" hidden accept="image/png,image/jpeg,image/webp" data-testid="map-image-input" onchange={(e) => { void chooseImage(e.currentTarget.files); e.currentTarget.value = ""; }} />
        </label>
        <button type="button" class="mp__btn" aria-pressed={placing} disabled={!url} data-testid="map-place" onclick={() => (placing = !placing)}><PinIcon size={15} aria-hidden="true" /> {placing ? "Click the map…" : "Add pin"}</button>
        <button type="button" class="mp__btn" aria-pressed={!showGm} data-testid="map-toggle-gm" onclick={() => (showGm = !showGm)}>{#if showGm}<Eye size={15} aria-hidden="true" /> GM-only pins shown{:else}<EyeOff size={15} aria-hidden="true" /> GM-only pins hidden{/if}</button>
        <button type="button" class="mp__btn" aria-pressed={current.revealed} data-testid="map-reveal" onclick={() => maps.edit(current.id, { revealed: !current.revealed })}>{current.revealed ? "Revealed to players: hide it" : "Hidden: reveal to players"}</button>
        <button type="button" class="mp__btn" aria-pressed={current.live} disabled={!current.revealed || !current.imageId} data-testid="map-live" title="Show this map to players' phones as the live map" onclick={() => maps.setLive(current.live ? null : current.id)}>{current.live ? "Live to players: stop" : "Make live map"}</button>
        <button type="button" class="mp__btn" disabled={!!problem} title={problem ?? "Show the clean map (no pins or notes) on the cast display"} data-testid="map-cast" onclick={() => castIt(current)}><MonitorPlay size={15} aria-hidden="true" /> Cast</button>
        {#if confirmDelete}
          <button type="button" class="mp__btn mp__btn--danger" data-testid="map-delete-confirm" onclick={() => { confirmDelete = false; void maps.remove(current.id); }}><Trash2 size={15} aria-hidden="true" /> Really delete map and image</button>
          <button type="button" class="mp__btn" onclick={() => (confirmDelete = false)}>Keep it</button>
        {:else}
          <button type="button" class="mp__btn mp__btn--danger" data-testid="map-delete" onclick={() => (confirmDelete = true)}><Trash2 size={15} aria-hidden="true" /> Delete map</button>
        {/if}
      </div>
      <section class="fog" data-testid="fog-section">
        <label class="pe__check"><input type="checkbox" data-testid="fog-enabled" checked={fogOn} onchange={(e) => maps.setFog(current.id, e.currentTarget.checked)} /> Fog of war: players see only the areas you uncover</label>
        {#if fogOn}
          <div class="mw__bar">
            <button type="button" class="mp__btn" aria-pressed={fogTool} disabled={!url} data-testid="fog-reveal" onclick={() => (fogTool = !fogTool)}>{fogTool ? "Drag on the map…" : "Uncover an area"}</button>
            <button type="button" class="mp__btn" disabled={!current.fog.rects.length} data-testid="fog-cover-all" onclick={() => maps.coverAll(current.id)}>Cover everything again</button>
          </div>
          {#each current.fog.rects as r, i (i)}
            <div class="pe__row" data-testid="fog-area"><span>Uncovered area {i + 1}: {pct(r.w)} by {pct(r.h)} at {pct(r.x)}, {pct(r.y)}</span><button type="button" class="mp__btn" data-testid="fog-cover" onclick={() => maps.coverArea(current.id, i)}>Cover again</button></div>
          {/each}
          <p class="mp__hint" data-testid="fog-note">{current.fog.rects.length ? "Players and the cast display get the map with everything else painted over. Pins in covered ground are not sent." : "Nothing is uncovered yet: players would see a black map."}</p>
        {/if}
      </section>
      {#if current.revealed}
        <label class="pe__note">Shared with (blank is the whole party; character names separated by commas)
          <input data-testid="map-to" value={current.to} oninput={(e) => maps.edit(current.id, { to: e.currentTarget.value })} />
        </label>
        <p class="mp__hint" data-testid="map-share-note">Players with sharing on hold a copy of the clean image plus only the pins you turn on for players. Notes, links and GM-only pins are never sent.</p>
      {/if}
      <p class="mp__hint" data-testid="map-cast-note">
        {#if problem && current.imageId}{problem}{:else if cast.error}{cast.error}{:else}Casting shows only the image. Pins and notes stay on this screen.{/if}
        {#if current.revealedAt} Revealed {current.revealedAt}.{/if}
      </p>

      {#if current.pins.length}
        <div class="cf" role="group" aria-label="Filter pins by category" data-testid="pin-filter">
          {#each PIN_CATEGORIES as c (c)}
            <button type="button" class="cf__chip" aria-pressed={!hiddenCats.includes(c)} data-testid="pin-filter-{c}" onclick={() => toggleCat(c)}>
              <span class="shape shape--{c}" aria-hidden="true"></span>{PIN_CATEGORY_LABEL[c]} <span class="cf__n">{catCount(c)}</span>
            </button>
          {/each}
          {#if hiddenCats.length}<button type="button" class="cf__chip cf__all" data-testid="pin-filter-all" onclick={() => (hiddenCats = [])}>Show all</button>{/if}
        </div>
      {/if}

      {#if url}
        <div class="stage no-scrollbar">
          <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
          <div class="stage__inner" class:stage__inner--place={placing || fogTool} bind:this={stage} data-testid="map-stage" onclick={onStageClick} onpointerdown={fogDown} onpointermove={fogMove} onpointerup={fogUp}>
            <img src={url} alt={current.name || "Map"} draggable="false" data-testid="map-image" />
            {#if fogOn}
              <svg class="fogsvg" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true" data-testid="fog-overlay">
                <defs><mask id="fogmask"><rect width="1" height="1" fill="white" />{#each current.fog.rects as r, i (i)}<rect x={r.x} y={r.y} width={r.w} height={r.h} fill="black" />{/each}</mask></defs>
                <rect width="1" height="1" fill="black" fill-opacity="0.55" mask="url(#fogmask)" />
                {#each current.fog.rects as r, i (i)}<rect x={r.x} y={r.y} width={r.w} height={r.h} fill="none" stroke="var(--accent, #6b9)" stroke-width="0.004" vector-effect="non-scaling-stroke" />{/each}
                {#if fogDrag}<rect x={Math.min(fogDrag.ax, fogDrag.x)} y={Math.min(fogDrag.ay, fogDrag.y)} width={Math.abs(fogDrag.x - fogDrag.ax)} height={Math.abs(fogDrag.y - fogDrag.ay)} fill="none" stroke="white" stroke-dasharray="0.01" stroke-width="0.004" />{/if}
              </svg>
            {/if}
            {#each pins as p (p.id)}
              <button
                type="button"
                class="pin"
                class:pin--gm={p.gmOnly}
                class:pin--on={p.id === selectedPin}
                data-category={p.category}
                style:left="{pos(p).x * 100}%"
                style:top="{pos(p).y * 100}%"
                aria-label="Pin {p.n}: {pinTitle(p)} ({PIN_CATEGORY_LABEL[p.category]}){p.gmOnly ? ' (GM only)' : ''}"
                data-testid="map-pin"
                onpointerdown={(e) => startDrag(e, p)}
                onpointermove={moveDrag}
                onpointerup={endDrag}
                onkeydown={(e) => nudge(e, p)}
                onclick={(e) => { e.stopPropagation(); selectedPin = p.id; }}
                ondblclick={() => follow(p)}><span class="shape shape--{p.category}">{p.n}</span></button>
            {/each}
          </div>
        </div>
      {:else if current.imageId}
        <p class="mp__hint">Loading the image… If it never appears, the image is missing from this device: import it again.</p>
      {:else}
        <p class="mp__hint" data-testid="map-no-image">This map has no image yet. Import a PNG, JPEG or WebP (up to 8 MB). It is kept on this device and included in a campaign export.</p>
      {/if}

      <div class="pe" data-testid="pin-editor">
        {#if pin}
          <div class="pe__row">
            <strong>Pin {pin.n}</strong>
            <label>Label<input data-testid="pin-label" value={pin.label} oninput={(e) => maps.editPin(current.id, pin.id, { label: e.currentTarget.value })} /></label>
            <label>Category
              <select data-testid="pin-category" value={pin.category} onchange={(e) => maps.editPin(current.id, pin.id, { category: PIN_CATEGORIES.find((c) => c === e.currentTarget.value) ?? "general" })}>
                {#each PIN_CATEGORIES as c (c)}<option value={c}>{PIN_CATEGORY_LABEL[c]}</option>{/each}
              </select>
            </label>
            <label>Links to
              <select data-testid="pin-kind" value={pin.kind} onchange={(e) => maps.editPin(current.id, pin.id, { kind: PIN_KINDS.find((k) => k === e.currentTarget.value) ?? "note" })}>
                {#each PIN_KINDS as k (k)}<option value={k}>{PIN_KIND_LABEL[k]}</option>{/each}
              </select>
            </label>
            {#if pin.kind !== "note"}
              <label>Which
                <select data-testid="pin-target" value={pin.targetId} onchange={(e) => maps.editPin(current.id, pin.id, { targetId: e.currentTarget.value })}>
                  <option value="">(choose)</option>
                  {#each targets(pin.kind) as t (t.id)}<option value={t.id}>{t.label}</option>{/each}
                </select>
              </label>
              <button type="button" class="mp__btn" disabled={!pin.targetId} data-testid="pin-follow" onclick={() => follow(pin)}>{pin.kind === "map" ? "Open map" : "Open record"}</button>
            {/if}
          </div>
          <label class="pe__note">GM-only note<textarea rows="3" data-testid="pin-note" value={pin.note} oninput={(e) => maps.editPin(current.id, pin.id, { note: e.currentTarget.value })}></textarea></label>
          <div class="pe__row">
            <label class="pe__check"><input type="checkbox" data-testid="pin-players" checked={pin.showPlayers} disabled={pin.gmOnly} onchange={(e) => maps.editPin(current.id, pin.id, { showPlayers: e.currentTarget.checked })} /> Show this pin to players (label and place only)</label>
            <label class="pe__check"><input type="checkbox" data-testid="pin-gm" checked={pin.gmOnly} onchange={(e) => maps.editPin(current.id, pin.id, { gmOnly: e.currentTarget.checked })} /> GM-only pin (can be hidden from the screen)</label>
            <button type="button" class="mp__btn mp__btn--danger" data-testid="pin-delete" onclick={() => { maps.removePin(current.id, pin.id); selectedPin = null; }}><Trash2 size={15} aria-hidden="true" /> Delete pin</button>
          </div>
        {:else if current.pins.length}
          <p class="mp__hint">Select a pin to edit it. Drag a pin to move it, or use the arrow keys (Shift for bigger steps). Double-click a pin to follow its link.</p>
        {:else}
          <p class="mp__hint">No pins yet. Use Add pin, then click the map.</p>
        {/if}
        {#if current.pins.length}
          <ol class="pe__list" aria-label="Pins on this map">
            {#each current.pins.filter(catShown) as p (p.id)}
              <li>
                <button type="button" class:on={p.id === selectedPin} data-testid="pin-row" onclick={() => (selectedPin = p.id)}>
                  <span class="shape shape--{p.category} shape--s">{p.n}</span> {pinTitle(p)} <span class="ml__badge">{PIN_CATEGORY_LABEL[p.category]}, {PIN_KIND_LABEL[p.kind]}{p.gmOnly ? ", GM only" : ""}</span>
                </button>
              </li>
            {/each}
          </ol>
        {/if}
      </div>
    {:else}
      <p class="mp__hint">Add a map to get started.</p>
    {/if}
  </section>
</div>

<style>
  .mp { display: grid; grid-template-columns: 210px minmax(0, 1fr); gap: var(--space-3); align-items: start; }
  .mp--compact { grid-template-columns: 160px minmax(0, 1fr); }
  @media (max-width: 760px) { .mp { grid-template-columns: 1fr; } }
  .ml { display: grid; gap: 8px; }
  .ml ul { margin: 0; padding: 0; list-style: none; }
  .ml__list { display: grid; gap: 2px; }
  .ml__item { display: flex; width: 100%; align-items: center; justify-content: space-between; gap: 6px; padding: 6px 8px; border: 1px solid transparent; border-radius: var(--radius-s); background: transparent; color: var(--color-text); font-size: var(--text-sm); text-align: left; cursor: pointer; }
  .ml__item:hover { background: var(--color-panel-raised); }
  .ml__item--on { border-color: var(--accent); background: var(--accent-soft); }
  .ml__name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .ml__badge { flex: none; padding: 0 6px; border: 1px solid var(--color-line); border-radius: 999px; color: var(--color-text-muted); font-size: var(--text-xs); }
  .ml__badge--on { color: var(--color-text); border-color: var(--accent); }
  .ml__search, .mw__head select, .tagin { padding: 5px 8px; border: 1px solid var(--color-line); border-radius: var(--radius-s); background: var(--color-bg); color: var(--color-text); font-size: var(--text-sm); }
  .ml__era { display: flex; align-items: center; gap: 6px; color: var(--color-text-muted); font-size: var(--text-xs); }
  .mw__tags { display: flex; flex: 1 1 220px; flex-wrap: wrap; align-items: center; gap: 4px; }
  .tagx { border: 0; background: transparent; color: var(--color-text-muted); cursor: pointer; padding: 0 2px; }
  .mw { display: grid; gap: 8px; min-width: 0; }
  .mw__head { display: flex; flex-wrap: wrap; align-items: end; gap: 8px; }
  .mw__head label { display: grid; gap: 2px; font-size: var(--text-xs); color: var(--color-text-muted); }
  .mw__name { flex: 1 1 180px; }
  .mw__src { flex: 2 1 260px; }
  .mw__head input { padding: 5px 8px; border: 1px solid var(--color-line); border-radius: var(--radius-s); background: var(--color-bg); color: var(--color-text); font-size: var(--text-sm); }
  .fogsvg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
  .fog { display: grid; gap: 6px; }
  .mw__bar { display: flex; flex-wrap: wrap; gap: 6px; }
  .mp__btn { display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px; border: 1px solid var(--color-line); border-radius: var(--radius-s); background: var(--color-panel); color: var(--color-text); font-size: var(--text-sm); font-weight: 600; cursor: pointer; }
  .mp__btn:disabled { opacity: 0.5; cursor: default; }
  .mp__btn[aria-pressed="true"] { border-color: var(--accent); background: var(--accent-soft); }
  .mp__btn--danger:hover { border-color: var(--accent); }
  .mp__hint { margin: 0; color: var(--color-text-muted); font-size: var(--text-sm); }
  .mp__err { margin: 0; padding-left: 8px; border-left: 3px solid var(--accent); font-size: var(--text-sm); }
  .stage { max-height: min(62vh, 720px); overflow: auto; border: 1px solid var(--color-line); border-radius: var(--radius-s); background: var(--color-panel); text-align: center; }
  .stage__inner { position: relative; display: inline-block; line-height: 0; touch-action: none; }
  .stage__inner--place { cursor: crosshair; }
  .stage__inner img { display: block; max-width: 100%; max-height: min(62vh, 720px); width: auto; height: auto; user-select: none; }
  .pin { position: absolute; transform: translate(-50%, -50%); display: grid; place-items: center; width: 30px; height: 30px; padding: 0; border: 0; background: transparent; cursor: grab; filter: drop-shadow(0 1px 2px rgb(0 0 0 / 0.6)); }
  .pin--gm { opacity: 0.8; outline: 1px dashed var(--color-text); outline-offset: 1px; }
  .pin--on { outline: 2px solid var(--accent); outline-offset: 2px; }
  /* Category shapes: each has its own outline as well as a colour. */
  .shape { --c: #d7dade; display: grid; place-items: center; width: 100%; height: 100%; background: var(--c); color: #14171a; font-size: var(--text-xs); font-weight: 800; line-height: 1; }
  .shape--s { display: inline-grid; flex: none; width: 20px; height: 20px; }
  .cf .shape { display: inline-block; width: 12px; height: 12px; }
  .shape--general { border-radius: 50%; }
  .shape--location { --c: #8fb3cf; border-radius: 3px; }
  .shape--danger { --c: #d98b6a; clip-path: polygon(50% 0, 100% 50%, 50% 100%, 0 50%); }
  .shape--clue { --c: #d6c36b; clip-path: polygon(25% 5%, 75% 5%, 100% 50%, 75% 95%, 25% 95%, 0 50%); }
  .shape--shop { --c: #8fc39a; clip-path: polygon(30% 0, 70% 0, 100% 30%, 100% 70%, 70% 100%, 30% 100%, 0 70%, 0 30%); }
  .shape--objective { --c: #b69bd1; clip-path: polygon(50% 0, 100% 38%, 82% 100%, 18% 100%, 0 38%); }
  .cf { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .cf__chip { display: inline-flex; align-items: center; gap: 6px; padding: 3px 9px; border: 1px solid var(--color-line); border-radius: 999px; background: transparent; color: var(--color-text-muted); font-size: var(--text-sm); cursor: pointer; }
  .cf__chip[aria-pressed="true"] { border-color: var(--accent); background: var(--accent-soft); color: var(--color-text); }
  .cf__n { color: var(--color-text-muted); font-size: var(--text-xs); }
  .pe { display: grid; gap: 8px; padding: 8px; border: 1px dashed var(--color-line); border-radius: var(--radius-s); }
  .pe__row { display: flex; flex-wrap: wrap; align-items: end; gap: 8px; }
  .pe label { display: grid; gap: 2px; font-size: var(--text-xs); color: var(--color-text-muted); }
  .pe input:not([type="checkbox"]), .pe select, .pe textarea { padding: 5px 8px; border: 1px solid var(--color-line); border-radius: var(--radius-s); background: var(--color-bg); color: var(--color-text); font: inherit; font-size: var(--text-sm); }
  .pe__check { display: flex !important; align-items: center; gap: 6px; }
  .pe__note { display: grid; }
  .pe__list { display: flex; flex-wrap: wrap; gap: 4px; margin: 0; padding: 0; list-style: none; }
  .pe__list button { display: inline-flex; align-items: center; gap: 6px; padding: 3px 8px; border: 1px solid var(--color-line); border-radius: var(--radius-s); background: transparent; color: var(--color-text); font-size: var(--text-sm); cursor: pointer; }
  .pe__list button.on { border-color: var(--accent); background: var(--accent-soft); }
</style>
