<script lang="ts">
  /**
   * Maps: the maps your GM shared and the maps you bring (a file, or a photo of a paper map). The viewer pans, zooms and
   * rotates. Your markers, notes and routes are kept apart from the map image, so an update from the GM never erases them.
   * Everything works offline. Sharing your own maps, freehand drawing and links to missions or contacts are not built yet.
   */
  import { onDestroy } from "svelte";
  import { assetKey } from "../lib/assets";
  import { prepareAttachments } from "../lib/attachments";
  import { useOs } from "../lib/context";
  import {
    addMap, addMapFolder, addMarker, addRoute, addRoutePoint, checkMapFile, deleteMap, deleteMapFolder, fractionAt, initialView, loadMapBook, newMapId,
    panBy, personalKey, removeMarker, removeRoute, rotateBy, saveMapBook, sharedKey, shareText, viewCss, visibleMaps, zoomBy, type MapBook, type ViewState,
  } from "../lib/maps";

  const os = useOs();
  const scope = $derived(os.scope);
  let book = $state<MapBook>({ version: 1, folders: [], maps: [], markers: {}, routes: {} });
  let loadedScope = "";
  $effect(() => { if (scope !== loadedScope) { book = loadMapBook(os.store, scope); loadedScope = scope; openKey = ""; folder = null; } });

  let folder = $state<string | null>(null);
  let query = $state("");
  let newFolder = $state("");
  let openKey = $state("");
  let error = $state("");
  let confirmDelete = $state(false);
  let view = $state<ViewState>(initialView());
  let tool = $state<"" | "marker" | "move" | "route">("");
  let selected = $state("");
  let routeId = $state("");
  let urls = $state<Record<string, string>>({});
  const made = new Set<string>();
  const makeUrl = (b: Blob) => { const u = URL.createObjectURL(b); made.add(u); return u; };
  onDestroy(() => { for (const u of made) URL.revokeObjectURL(u); });

  const sharedMaps = $derived(os.view?.maps ?? []);
  const live = $derived(sharedMaps.find((m) => m.live));
  const mine = $derived(visibleMaps(book, folder, query));
  const gm = $derived(sharedMaps.find((m) => sharedKey(m.id) === openKey));
  const own = $derived(book.maps.find((m) => personalKey(m.id) === openKey));
  const title = $derived(gm?.name || own?.name || "Map");
  const markers = $derived(book.markers[openKey] ?? []);
  const routes = $derived(book.routes[openKey] ?? []);
  const marker = $derived(markers.find((m) => m.id === selected));
  const imageId = $derived(gm ? gm.assets[0]?.id : own?.id);
  const url = $derived(imageId ? urls[imageId] : undefined);

  async function load(id: string, file: string) {
    if (urls[id]) return;
    try { const b = await os.blobs.get(file); if (b) urls[id] = makeUrl(b); } catch { /* the viewer says the image is missing */ }
  }
  // Shared images arrive after a sync; look again each time a download finishes.
  $effect(() => { void os.filesTick; if (gm?.assets[0]) void load(gm.assets[0].id, assetKey(gm.assets[0].id)); if (own) void load(own.id, own.id); });

  function persist(): boolean {
    const ok = saveMapBook(os.store, scope, $state.snapshot(book) as MapBook);
    error = ok ? "" : "This device could not save your maps. Free some space; your last change is not stored yet.";
    return ok;
  }
  function openMap(key: string) { openKey = key; view = initialView(); tool = ""; selected = ""; routeId = ""; confirmDelete = false; error = ""; }

  async function pick(e: Event, source: "capture" | "import") {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    const bad = checkMapFile(file);
    if (bad) { error = bad; return; }
    const id = newMapId();
    try { await os.blobs.put(id, file); } catch { error = "This device could not store the map. Free some space and try again."; return; }
    addMap(book, { id, name: file.name.replace(/\.[^.]+$/, "") || (source === "capture" ? "Photo of a map" : "Imported map"), folder: folder ?? "", mime: file.type, size: file.size, source });
    if (!persist()) { try { await os.blobs.delete(id); } catch { /* nothing more to do */ } book.maps = book.maps.filter((m) => m.id !== id); return; }
    urls[id] = makeUrl(file);
    openMap(personalKey(id));
  }

  // ---- the viewer: drag to pan, two fingers or the wheel to zoom, buttons to rotate ----
  const pointers = new Map<number, { x: number; y: number }>();
  let moved = false;
  let pinch = 0;
  function down(e: PointerEvent) { pointers.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = false; pinch = pointers.size === 2 ? gap() : 0; }
  const gap = () => { const [a, b] = [...pointers.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };
  function move(e: PointerEvent) {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) { const g = gap(); if (pinch && g) { view = zoomBy(view, g / pinch); moved = true; } pinch = g; return; }
    if (Math.abs(dx) + Math.abs(dy) > 0 && (moved || Math.abs(dx) + Math.abs(dy) > 3)) { moved = true; view = panBy(view, dx, dy); }
  }
  function up(e: PointerEvent) { pointers.delete(e.pointerId); pinch = 0; }
  function wheel(e: WheelEvent) { e.preventDefault(); view = zoomBy(view, e.deltaY < 0 ? 1.15 : 1 / 1.15); }

  function tap(e: MouseEvent) {
    if (moved) { moved = false; return; }
    const el = e.currentTarget as HTMLElement;
    const { x, y } = fractionAt((e as MouseEvent & { offsetX?: number }).offsetX ?? el.offsetWidth / 2, (e as MouseEvent & { offsetY?: number }).offsetY ?? el.offsetHeight / 2, el.offsetWidth, el.offsetHeight);
    if (tool === "marker") {
      const m = addMarker(book, openKey, x, y);
      if (!m) { error = "That map holds at most 300 markers."; return; }
      selected = m.id; tool = ""; persist();
    } else if (tool === "move" && marker) {
      marker.x = x; marker.y = y; tool = ""; persist();
    } else if (tool === "route") {
      const r = routes.find((q) => q.id === routeId);
      if (r && !addRoutePoint(r, x, y)) error = "A route holds at most 200 points.";
      persist();
    }
  }
  function startRoute() { const r = addRoute(book, openKey, `Route ${routes.length + 1}`); routeId = r.id; tool = "route"; persist(); }
  function finishRoute() { tool = ""; const r = routes.find((q) => q.id === routeId); if (r && r.points.length < 2) removeRoute(book, openKey, r.id); routeId = ""; persist(); }
  async function remove() {
    if (!own) return;
    if (!confirmDelete) { confirmDelete = true; return; }
    try { await os.blobs.delete(own.id); } catch { /* the record goes either way */ }
    deleteMap(book, own.id); openKey = ""; persist();
  }
  // Sharing one of my own maps: it goes as a message with the picture attached, to the GM, one character or the whole party.
  let shareOpen = $state(false);
  let shareTo = $state("");
  let shareNote = $state("");
  let shareMarkers = $state(true);
  let shareMsg = $state("");
  const recipients = $derived([{ id: "gm", name: "GM" }, { id: "party", name: "The whole party" }, ...(os.view?.mailTo ?? [])]);
  async function share() {
    if (!own) return;
    shareMsg = "";
    const blob = await os.blobs.get(own.id).catch(() => undefined);
    if (!blob) { shareMsg = "This map's file is missing from this phone."; return; }
    const prepared = await prepareAttachments([new File([blob], `${own.name || "map"}.${blob.type === "image/png" ? "png" : "jpg"}`, { type: blob.type })]);
    if ("error" in prepared) { shareMsg = prepared.error; return; }
    const err = os.sendMail({ to: shareTo, subject: `Map: ${own.name || "Shared map"}`, body: shareText(shareNote, markers, shareMarkers), attachments: prepared.items });
    if (err) { shareMsg = err; return; }
    shareMsg = "Sent. It waits in your Outbox until GM Command is reachable. Your own markers stay private unless you included them.";
    shareOpen = false; shareNote = "";
  }
  function makeFolder() { error = addMapFolder(book, newFolder); if (!error) { folder = newFolder.trim(); newFolder = ""; persist(); } }
  function dropFolder() { if (folder !== null) { deleteMapFolder(book, folder); folder = null; persist(); } }
  const points = (r: { points: { x: number; y: number }[] }) => r.points.map((p) => `${p.x},${p.y}`).join(" ");
</script>

<main class="maps" data-testid="maps-section">
  {#if error}<p class="error" role="alert" data-testid="maps-error">{error}</p>{/if}
  {#if openKey && (gm || own)}
    <button class="chip" data-testid="map-back" onclick={() => (openKey = "")}>Back to my maps</button>
    <article class="card" data-testid="map-viewer">
      <h2>{title}</h2>
      {#if gm?.source}<p class="muted">Source: {gm.source}</p>{/if}
      {#if gm?.live}<p class="status" data-testid="map-live-badge">Live: your GM is showing this map to the table now. It updates when you sync.</p>{/if}
      {#if gm}<p class="muted">Shared by your GM. Your markers below are private and stay when the GM updates the map.</p>{/if}
      <div class="tools" role="toolbar" aria-label="Map view">
        <button class="chip" data-testid="map-zoom-in" onclick={() => (view = zoomBy(view, 1.25))}>Zoom in</button>
        <button class="chip" data-testid="map-zoom-out" onclick={() => (view = zoomBy(view, 0.8))}>Zoom out</button>
        <button class="chip" data-testid="map-rot-left" onclick={() => (view = rotateBy(view, -15))}>Rotate left</button>
        <button class="chip" data-testid="map-rot-right" onclick={() => (view = rotateBy(view, 15))}>Rotate right</button>
        <button class="chip" data-testid="map-reset" onclick={() => (view = initialView())}>Reset view</button>
      </div>
      {#if url}
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div class="viewport" data-testid="map-viewport" onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} onwheel={wheel}>
          <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
          <div class="stage" class:placing={tool !== ""} data-testid="map-stage" style:transform={viewCss(view)} onclick={tap}>
            <img src={url} alt={`Map: ${title}`} draggable="false" />
            <svg viewBox="0 0 1 1" preserveAspectRatio="none" class="routes" aria-hidden="true">
              {#each routes as r (r.id)}<polyline points={points(r)} data-testid="map-route" />{/each}
            </svg>
            {#if gm}{#each gm.pins as p (p.id)}
              <span class="gmpin" data-testid="map-gm-pin" style:left={`${p.x * 100}%`} style:top={`${p.y * 100}%`} style:transform={`translate(-50%, -50%) rotate(${-view.rot}deg) scale(${1 / view.zoom})`} title={p.label}>{p.n}<em>{p.label}</em></span>
            {/each}{/if}
            {#each markers as m (m.id)}
              <button class="marker" class:on={m.id === selected} data-testid="map-marker" aria-label={`Marker: ${m.label || "unnamed"}`} style:left={`${m.x * 100}%`} style:top={`${m.y * 100}%`} style:transform={`translate(-50%, -100%) rotate(${-view.rot}deg) scale(${1 / view.zoom})`}
                onclick={(e) => { e.stopPropagation(); if (!moved) selected = m.id; moved = false; }}>◆<em>{m.label}</em></button>
            {/each}
          </div>
        </div>
        <p class="muted" data-testid="map-hint">{tool === "marker" ? "Tap the map to place the marker." : tool === "move" ? "Tap the map to move the marker." : tool === "route" ? "Tap the map to add route points, then finish the route." : "Drag to move the map. Pinch or use the buttons to zoom and rotate."}</p>
      {:else}
        <p class="muted" data-testid="map-missing">{gm ? "This map's picture is still downloading. Connect to GM Command to finish." : "This map's file is missing from this phone."}</p>
      {/if}

      <div class="tools">
        <button class="chip" aria-pressed={tool === "marker"} data-testid="map-add-marker" disabled={!url} onclick={() => (tool = tool === "marker" ? "" : "marker")}>Add marker</button>
        {#if tool === "route"}
          <button class="primary" data-testid="route-finish" onclick={finishRoute}>Finish route</button>
        {:else}
          <button class="chip" data-testid="route-start" disabled={!url} onclick={startRoute}>Plan a route</button>
        {/if}
      </div>

      {#if marker}
        <section class="card" data-testid="marker-editor">
          <label>Label<input data-testid="marker-label" bind:value={marker.label} oninput={() => persist()} maxlength="60" /></label>
          <label>Note<textarea rows="3" data-testid="marker-note" bind:value={marker.note} oninput={() => persist()} maxlength="1000"></textarea></label>
          <div class="tools">
            <button class="chip" data-testid="marker-move" aria-pressed={tool === "move"} onclick={() => (tool = tool === "move" ? "" : "move")}>Move marker</button>
            <button class="chip" data-testid="marker-delete" onclick={() => { removeMarker(book, openKey, marker.id); selected = ""; persist(); }}>Delete marker</button>
          </div>
        </section>
      {/if}
      {#if routes.length}
        <section class="card" data-testid="route-list">
          {#each routes as r (r.id)}
            <div class="tools" data-testid="route-row">
              <input aria-label="Route name" bind:value={r.name} oninput={() => persist()} maxlength="60" />
              <span class="muted">{r.points.length} points</span>
              <button class="chip" data-testid="route-delete" onclick={() => { removeRoute(book, openKey, r.id); if (routeId === r.id) { routeId = ""; tool = ""; } persist(); }}>Delete</button>
            </div>
          {/each}
        </section>
      {/if}
      {#if own}
        <section class="card">
          <label>Name<input data-testid="map-name" bind:value={own.name} oninput={() => persist()} maxlength="80" /></label>
          <label>Folder
            <select data-testid="map-folder-select" bind:value={own.folder} onchange={() => persist()}>
              <option value="">Unfiled</option>
              {#each book.folders as f (f)}<option value={f}>{f}</option>{/each}
            </select>
          </label>
          {#if os.profile}
            <button class="chip" data-testid="map-share" onclick={() => (shareOpen = !shareOpen)}>Share this map</button>
            {#if shareOpen}
              <div class="card" data-testid="map-share-panel">
                <label>Share with
                  <select data-testid="map-share-to" bind:value={shareTo}>
                    <option value="">Choose…</option>
                    {#each recipients as r (r.id)}<option value={r.id}>{r.name}</option>{/each}
                  </select>
                </label>
                <label>A note (optional)<textarea rows="2" data-testid="map-share-note" bind:value={shareNote} maxlength="1000"></textarea></label>
                <label class="chk"><input type="checkbox" data-testid="map-share-markers" bind:checked={shareMarkers} /> Include my markers as text ({markers.length})</label>
                <p class="muted">The picture is shrunk to fit. Your markers are never sent as part of the picture, and the GM's maps cannot be shared from here.</p>
                <button class="primary" data-testid="map-share-send" disabled={!shareTo} onclick={share}>Send</button>
              </div>
            {/if}
            {#if shareMsg}<p class="muted" role="status" data-testid="map-share-msg">{shareMsg}</p>{/if}
          {/if}
          <button class="chip" data-testid="map-delete" onclick={remove}>{confirmDelete ? "Tap again to delete this map from this phone" : "Delete map"}</button>
        </section>
      {/if}
    </article>
  {:else}
    <section class="card" data-testid="maps-shared">
      <h2>From your GM</h2>
      {#if !os.profile}
        <p class="muted" data-testid="maps-unlinked">Link this character to GM Command to receive maps from your GM. You can still add your own maps below.</p>
      {:else if os.view && os.view.maps === undefined}
        <p class="muted" data-testid="maps-old">The GM Command you are linked to does not share maps yet.</p>
      {:else if !sharedMaps.length}
        <p class="muted" data-testid="maps-shared-empty">Nothing shared yet.</p>
      {/if}
      {#if live}<button class="row live" data-testid="live-map" onclick={() => openMap(sharedKey(live.id))}><strong>● Live map: {live.name || "Untitled map"}</strong><span class="muted">Your GM is showing this to the table now</span></button>{/if}
      <ul class="list">
        {#each sharedMaps as m (m.id)}
          <li><button class="row" data-testid="shared-map-item" onclick={() => openMap(sharedKey(m.id))}><strong>{m.name || "Untitled map"}</strong><span class="muted">From your GM{m.era ? ` · ${m.era}` : ""}</span></button></li>
        {/each}
      </ul>
    </section>

    <section class="card">
      <h2>My maps</h2>
      <div class="top">
        <label class="chip primary pickbtn">Photograph a map<input type="file" accept="image/*" capture="environment" data-testid="map-camera" onchange={(e) => pick(e, "capture")} /></label>
        <label class="chip pickbtn">Add from this phone<input type="file" accept="image/*" data-testid="map-import" onchange={(e) => pick(e, "import")} /></label>
        <label class="search">Search<input type="search" data-testid="map-search" bind:value={query} autocomplete="off" /></label>
      </div>
      <nav class="tabs" aria-label="Folders">
        <button class="chip" aria-pressed={folder === null} data-testid="map-folder-all" onclick={() => (folder = null)}>All maps</button>
        <button class="chip" aria-pressed={folder === ""} data-testid="map-folder-none" onclick={() => (folder = "")}>Unfiled</button>
        {#each book.folders as f (f)}<button class="chip" aria-pressed={folder === f} data-testid="map-folder-chip" onclick={() => (folder = f)}>{f}</button>{/each}
      </nav>
      <div class="tools">
        <input aria-label="New folder name" placeholder="New folder" data-testid="map-folder-name" bind:value={newFolder} onkeydown={(e) => e.key === "Enter" && makeFolder()} />
        <button class="chip" data-testid="map-folder-add" onclick={makeFolder}>Add folder</button>
        {#if folder}<button class="chip" data-testid="map-folder-delete" onclick={dropFolder}>Delete folder (keeps maps)</button>{/if}
      </div>
      {#if !mine.length}<p class="muted" data-testid="maps-empty">{query ? "No maps match." : "No maps of your own yet. Photograph a paper map or add a picture from this phone."}</p>{/if}
      <ul class="list">
        {#each mine as m (m.id)}
          <li><button class="row" data-testid="map-item" onclick={() => openMap(personalKey(m.id))}><strong>{m.name || "Untitled map"}</strong><span class="muted">{m.folder || "Unfiled"} · {m.source === "capture" ? "photo" : "file"} · {new Date(m.created).toLocaleDateString()}</span></button></li>
        {/each}
      </ul>
    </section>
  {/if}
</main>

<style>
  .maps { max-width: 720px; margin: 0 auto; padding: 16px; display: grid; gap: 12px; align-content: start; }
  h2 { margin: 0; font-size: var(--text-lg); }
  p { margin: 0; }
  .card { background: var(--color-panel); border: 1px solid var(--color-line); border-radius: 8px; padding: 12px; display: grid; gap: 8px; }
  .muted { color: var(--color-text-muted); font-size: var(--text-sm); }
  .status { font-size: var(--text-sm); border-left: 3px solid var(--accent-text); padding-left: 8px; }
  .error { color: var(--color-critical); }
  .top, .tools, .tabs { display: flex; gap: 6px; flex-wrap: wrap; align-items: end; }
  .search { flex: 1 1 140px; }
  .chip, .primary { border: 1px solid var(--color-line); background: var(--color-panel-raised); color: var(--color-text); border-radius: 6px; padding: 8px 12px; cursor: pointer; font: inherit; }
  .chip[aria-pressed="true"], .primary { border-color: var(--accent-text); }
  .pickbtn { position: relative; overflow: hidden; }
  .pickbtn input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
  .list { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
  .row { width: 100%; text-align: left; display: grid; gap: 2px; background: var(--color-panel); color: var(--color-text); border: 1px solid var(--color-line); border-radius: 6px; padding: 10px 12px; cursor: pointer; font: inherit; }
  label { display: grid; gap: 2px; font-size: var(--text-sm); }
  label.chk { display: flex; gap: 6px; align-items: center; }
  input:not([type="file"]), select, textarea { background: var(--color-bg); color: var(--color-text); border: 1px solid var(--color-line); border-radius: 6px; padding: 8px; font: inherit; width: 100%; box-sizing: border-box; }
  .viewport { overflow: hidden; touch-action: none; border: 1px solid var(--color-line); border-radius: 6px; background: var(--color-bg); height: min(70vh, 520px); position: relative; }
  .stage { position: relative; width: 100%; transform-origin: center; user-select: none; }
  .stage.placing { cursor: crosshair; }
  .stage img { display: block; width: 100%; height: auto; pointer-events: none; }
  .routes { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
  .routes polyline { fill: none; stroke: var(--accent-text); stroke-width: 3; vector-effect: non-scaling-stroke; stroke-dasharray: 6 4; }
  .marker, .gmpin { position: absolute; font-size: var(--text-sm); }
  .marker { background: var(--color-panel); color: var(--color-text); border: 1px solid var(--accent-text); border-radius: 6px; padding: 2px 6px; cursor: pointer; font: inherit; white-space: nowrap; }
  .marker.on { background: var(--accent-text); color: var(--color-bg); }
  .live { border-color: var(--accent-text); }
  .gmpin { background: var(--color-panel); color: var(--color-text); border: 1px solid var(--color-line); border-radius: 999px; padding: 2px 8px; white-space: nowrap; pointer-events: none; }
  em { font-style: normal; margin-left: 4px; }
</style>
