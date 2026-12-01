# Map editor plan

Status: **plan only, nothing implemented.** Requested by Jason, 2026-12-01: a
built-in map editor, as close to Inkarnate as is realistic with open-source
parts, whose output lands in the Maps section (PR #20, `docs/design/MAPS-PLAN.md`).

Constraints that shape everything below: fully offline (GUARDRAILS 8), Windows
first with no Android work, calm palette (GUARDRAILS 11/12), portable code, and
**no edits to Campaign tab code** while Jason finishes that workflow.

Verification key used in this doc: **[V]** checked in a primary source this
session (npm registry, the project's own page); **[U]** not checked, from general
knowledge, confirm before relying on it.

## 1. The most important finding: Blackbox is not a fantasy setting

Inkarnate is built for fantasy overland maps (mountains, forests, castles).
Blackbox Protocol is modern and near-future (Cindrix, Signal Lost, Dead Zone).
What a GM needs here is mostly **region and city maps, site maps, building floor
plans and tactical rooms**, drawn in a calm survey or blueprint style. So "as
close to Inkarnate as is realistic" should mean Inkarnate's *interaction model*
(paint terrain with textured brushes, drop stamps, layers, labels, one-click
export), not its fantasy art. The stamp library is therefore the big content
question, not the code (section 5).

## 2. v1 feature set

In scope for v1 (Windows, offline):

| Area | v1 | Notes |
|---|---|---|
| Canvas | Fixed-size map, pan (space-drag or middle mouse), wheel zoom, fit-to-window | Sizes 2048, 4096 (default), 8192 square or 3:2 |
| Terrain painting | Textured brushes (ground, grass, sand, water, road/asphalt, concrete, snow, rock). Soft or hard edge, size, opacity, eraser | Painted into a mask, filled with a tiling texture. This is the Inkarnate feel. |
| Water edge | Optional shoreline darkening/shadow on the water mask | Cheap 2D filter; no physics |
| Stamps | Place, move, rotate, scale, flip, duplicate, delete, z-order, snap to grid (optional) | Search plus category list; recent and favourites |
| Paths | Roads, rivers, borders as smoothed line brushes with width and style (solid, dashed) | `perfect-freehand` [V] or own spline |
| Shapes | Rectangle, polygon and ellipse for buildings and rooms, fill + outline, wall tool for floor plans | Needed for building and tactical maps |
| Labels | Text with the app's bundled fonts, size, colour, curved-along-path as phase 4 | Straight labels in v1 |
| Layers | Fixed named layers: Terrain, Water, Paths, Stamps, Shapes, Labels, Overlay. Per-layer show/hide, lock, opacity | Not arbitrary user layers in v1 (keeps memory predictable) |
| Undo/redo | Full command stack, 100 steps, Ctrl+Z / Ctrl+Y | Brush strokes stored as strokes, not bitmaps |
| Grid | Optional square/hex overlay, measure scale label | Overlay layer; never baked in unless chosen |
| Save | Editable project file (`.bbmap` JSON) inside the app's image store, plus export/import of the file | Re-open and keep editing |
| Export | PNG/WebP into Maps in one click, with auto-filled source and licence text | Section 7 |
| Look | Calm palette UI, bundled fonts, keyboard shortcuts, accessible labels | Per GUARDRAILS 13/14 |

Deferred (not v1): arbitrary layers and blend modes, procedural generation
(Azgaar), fog of war and reveal masks, animated/weather effects, shared/online
maps, custom stamp import (planned for phase 5), Android.

## 3. Canvas library comparison

Versions and licences from the npm registry **[V]** (checked 2026-12-01).
Everything else about the libraries is general knowledge **[U]**.

| Library | Version [V] | Licence [V] | Fit for this editor |
|---|---|---|---|
| **Konva** | 10.12.0 | MIT | 2D canvas scene graph: layers, groups, drag, a ready-made `Transformer` for rotate/scale handles, hit detection, `toBlob` export with pixel ratio. ~2 MB unpacked [V], small bundle [U]. |
| Fabric.js | 7.4.0 | MIT | Similar object model and has a free-drawing brush; more all-in-one but a bigger package (22 MB unpacked [V]) and its brush model is vector-path based, a poorer fit for textured terrain. |
| PixiJS | 8.23.0 | MIT | WebGL renderer, best raw performance for huge maps and many sprites. No built-in transformer/selection UI and a much larger package (80 MB unpacked [V]); we would write handles, hit-testing and export ourselves. |
| Paper.js | 0.17.0 | MIT | Excellent vector paths, weak for raster brushes and big images. Not chosen. |

**Recommendation: Konva.** It gives stamps, rotation handles, layers and export
for free, and terrain painting is done with plain `<canvas>` compositing that
Konva can display as an image node. If a 8192-pixel map proves too slow, the
data model (section 4) is renderer-independent, so moving the display to PixiJS
later does not change files or tools. Decision for Jason: none needed unless he
wants PixiJS up front.

Other small parts (all MIT/ISC **[V]**): `perfect-freehand` 1.2.3 for smooth
strokes, `simplex-noise` 4.0.3 for subtle texture variation, `polygon-clipping`
0.15.7 for merging building shapes, `d3-delaunay` 6.0.6 (ISC) only if
procedural generation is added. Each would be audited under GUARDRAILS 16 and
recorded in `docs/decisions` when adopted.

## 4. Architecture (portable, Campaign-tab-free)

- **`packages/map-editor`** (new workspace, pure TypeScript + Konva): document
  model, tools, command stack, renderer, export. No Tauri API calls and no
  Svelte inside, so it is testable in Vitest and could later run in a browser or
  Android WebView unchanged.
- **`apps/gm-command/src/components/MapEditor*.svelte`**: a thin Svelte shell
  (toolbar, palettes, properties) mounted from the Maps section only. It touches
  only the Maps files from PR #20 and the nav, never Campaign tab code.
- **Document model**: a JSON document of ordered layers; terrain is a list of
  strokes (`brush id, points, size, opacity, erase`), stamps and shapes are
  objects with transform. Strokes (not bitmaps) are what make undo cheap and the
  file small; the terrain mask is re-rendered from strokes and cached.
- **Terrain rendering**: per terrain type, one mask canvas; fill = tiling
  texture drawn through the mask (`globalCompositeOperation = "source-in"`),
  then layered. This is the standard way to get Inkarnate-style textured paint
  on a 2D canvas **[U]**.
- **Storage**: documents and stamp assets in the existing on-device image store
  (`lib/handoutImages.ts` pattern), a map record gains an optional
  `editorDocId`. Campaign exports embed the `.bbmap` so an exported campaign
  can still be edited. Image import rules (no SVG import from users) stay.
- **Bundled art SVG**: our own vector stamps are rasterised through `Image` from
  a data URL (SVG in `<img>` cannot run script). This is separate from the
  user-import rule and needs a test and a line in the decisions doc.
- **Offline**: no CDN, no remote tiles or fonts. All textures, stamps and fonts
  ship in the app bundle. The existing offline test (`offline.test.ts`) must
  pass unchanged, and a new test will reject any remote URL in map-editor
  sources. The current CSP already allows `blob:` and `data:` images and
  `blob:` workers, so no loosening is needed **[V, tauri.conf.json]**.

## 5. The look, and where the art comes from

### Look
Calm, desaturated "survey atlas" style by default: muted ground tones, thin
dark outlines, soft shadow under stamps, no glow, no parchment. A second
"blueprint/tactical" style (flat fills, hard lines, grid on) for floor plans.
UI chrome follows the existing calm palette; red is not used except logos.

### Sourcing and licences
Rule: **only art we can ship in a (possibly published) game tool, with its
origin recorded** (GUARDRAILS 10, 16). Priority order:

1. **Original art made for Blackbox** (our own SVG/PNG stamps and seamless
   textures, drawn or generated in this repo). No licence risk, and the only way
   to get a consistent modern/near-future look. This is the recommended core
   set: roughly 150 stamps (buildings, vehicles, roads/utility, facilities,
   props, vegetation, markers) and 12 to 16 textures for v1.
2. **CC0 / public domain** packs. Kenney states on its support page that its
   asset pages are public domain (CC0), usable in commercial projects, and that
   attribution is not required; logo not usable **[V, kenney.nl/support]**. The
   page points to a licence file inside each pack, so each pack's own file is
   checked when imported **[V]**. Which Kenney packs fit a modern look
   (e.g. top-down city/tile packs) is **[U]** and must be browsed by a human
   before choosing.
3. **OpenGameArt**: licences are per item (CC0, CC-BY, CC-BY-SA, GPL, others)
   **[U]**. Policy: accept CC0, and CC-BY only with the credit entered; reject
   CC-BY-SA, GPL and "non-commercial" items so the share-alike and commercial
   questions never arise.
4. **Real-place data** stays as PR #20 already documents (OpenStreetMap ODbL,
   public-domain USGS). The editor can place an imported base image under the
   map; a credit is kept with it.

### Credit handling
- Every bundled asset carries `{name, author, licence, url, file}` in an
  `assets/CREDITS.json` that ships in the app.
- The editor tracks which assets a map actually uses and, on export, **fills the
  map's existing "Source and licence" field** with an auto-built credit string
  (e.g. "Made in Blackbox Map Editor. Stamps: Kenney (CC0). Textures:
  Blackbox original."), which the GM can edit.
- A "Credits" screen in Settings lists everything, regardless of whether a
  licence demands it.
- Imported base images keep the user-entered source field.
- A repo test fails the build if an asset file has no CREDITS entry.

### Azgaar's Fantasy Map Generator (optional generation)
Checked **[V]** via its GitHub page: MIT licence, copyright Max Haniyeu
(Azgaar), with an added clause that derivatives (including created maps,
images and screenshots) can be used commercially without restriction.
**Not verified**: whether its bundled icons and map styles have separate
licences (the README showed no credits section; the source tree was not
inspected), whether the web version works offline, and its export formats.
Also, it is a fantasy-world generator: the terrain, states and burgs fit
Blackbox poorly. Recommendation: **do not embed it.** Keep it as the
documented "invented region" import path already in the README, and revisit
only if Jason wants a generated Dead Zone wilderness, in which case a small
custom heightmap/noise generator (`simplex-noise`) is lighter and offline-safe
than vendoring a 100k-line app.

### Inkarnate itself (for reference, not to copy)
From inkarnate.com/faq **[V]**: free tier = 3 maps, 2k export, personal-use
licence, small art selection; Creator = more maps, 8k export, custom art upload;
Studio = commercial use, 16k export. It is online-only ("you'll need to have
Internet connection"). The FAQ and changelog did not confirm details of its
brush, layer and undo behaviour, so the tool list in section 2 is our own
design, not a verified copy. Inkarnate's art is proprietary and is **not** to be
imported, traced or reproduced.

## 6. Tauri / Windows performance

Tauri on Windows renders in WebView2 (Chromium-based) **[U]**, so Canvas 2D and
Konva behave like Chrome. Budget **[U], to be measured in phase 1**:

- A 4096x4096 RGBA canvas is about 64 MB; 8192x8192 is about 256 MB. Seven
  full-size layers at 8192 would not fit comfortably, so: terrain layers share
  one composited canvas per type, stamps/labels are vector objects (cheap), and
  the cached result is re-rendered only on stroke end.
- Brush strokes draw to a small "live" canvas and commit on mouse-up.
- Pan/zoom uses the GPU-composited stage transform; heavy re-render only after
  zoom settles.
- Default map is 4096. 8192 is allowed with a warning and fewer terrain types.
- Phase 1 includes a measurable benchmark (frame time while painting at 4096
  and 8192 on a mid-range Windows laptop). **I cannot run that here**; it needs
  Jason's PC or a Windows CI job. Acceptance bar proposed: painting stays above
  ~45 fps at 4096.

**Export size catch:** PR #20 limits imported images to **8 MB**. A painted
4096x4096 PNG will often exceed that. Options: export WebP (quality ~90) by
default, and/or let editor-made maps bypass the import limit with a larger cap
(for example 40 MB), since the editor's own output is trusted. Decision needed.

## 7. Export into Maps

"Export to Maps" renders the stage (layers chosen, grid on/off, pin-free,
GM-only overlays excluded) at the chosen pixel size to PNG or WebP, stores it
through the existing image store and creates or updates a `MapRecord` using the
same functions PR #20 exposes. Editing an existing editor-made map overwrites
its image and keeps pins by their fractional positions (this works because
pins are stored as 0..1 of the image, so keep the aspect ratio when re-exporting
or warn on change). GM-only notes drawn in the editor live on an Overlay layer
that is never exported to cast.

## 8. Effort estimate by phase

Corrected 2026-12-01: the first draft quoted human-developer weeks. Build time
for a Claude thread is much shorter. These are **estimates, not measurements**
of one working session each (code, tests, check and build green, PR opened),
separated from art and from review waiting time, which are the real long poles.

| Phase | Content | Claude build time | Review/test gate |
|---|---|---|---|
| 0 | `packages/map-editor` skeleton, Konva audit, benchmark page at 4096/8192 | 1 to 2 hours | Jason runs the benchmark on his Windows PC (about 10 minutes) |
| 1 | Document model, canvas, pan/zoom, textured terrain brush, eraser, undo/redo, save/open `.bbmap`, export into Maps | 4 to 8 hours (1 to 2 sessions) | Hands-on feel check: does painting feel right? |
| 2 | Stamps: palette, transform, z-order, snap, CREDITS pipeline, loader for the first art set | 3 to 5 hours of code | Art set review (below) |
| 3 | Paths, shapes and walls, grid and scale overlay | 3 to 5 hours | Floor-plan test on a real map |
| 4 | Labels, layer panel polish, shoreline effect, blueprint style, keyboard/accessibility pass | 3 to 5 hours | Final usability pass |
| 5 (optional) | Custom stamp import, more art packs, noise-based region generator | 3 to 6 hours | Per feature |

Total code for v1 (phases 0 to 4): roughly **15 to 25 hours of build time,
about 3 to 5 working days if each phase is its own PR and reviewed in turn.**
It could be faster if phases are merged with light review, slower if
benchmarks force a PixiJS switch (add roughly a day).

**Art is separate and is the bigger unknown.** About 150 original stamps and
12 to 16 textures is a few hours of generation per batch, but the look has to
be judged by eye and iterated, so plan on 2 to 4 review rounds spread over days.
Using CC0 packs instead is faster but needs a human to pick packs that fit.

**Not estimated here:** anything found only on a real Windows machine
(WebView2 performance, mouse/tablet feel) can add fix-up rounds that code
reading cannot predict.

## 9. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Art volume and consistency (fantasy tools do not fit a modern setting) | The editor works but looks weak | Start with original simple vector stamps in one consistent style; add CC0 packs only where they match |
| Licence mistakes | Cannot publish the tool or maps | CC0 and credited CC-BY only, CREDITS.json plus a failing test, record origin per GUARDRAILS 16 |
| Canvas memory/performance at 8192 | Slowdowns or crashes in WebView2 | Stroke-based model, capped layers, 4096 default, early benchmark, PixiJS escape hatch |
| 8 MB image limit vs export size | Exports rejected | WebP default and/or raised cap for editor output (decision) |
| Scope creep toward "Inkarnate clone" | Never finishes | v1 table above is the contract; generators, fog, animation are explicitly deferred |
| Collision with Campaign tab work and PR #20 | Merge pain | Editor lives in its own package, touches only Maps files after #20 merges |
| SVG handling and CSP | Security regression | Bundled SVG only, rasterised via `<img>`, user imports remain raster-only, tests added |
| Unverified facts in this doc | Wrong assumptions | Marked [U]; phase 0 spike confirms performance and library behaviour |

## 10. Decisions Jason needs to make

1. **Look and subject**: modern survey/blueprint style as recommended, or do
   you also want a fantasy-style set (which would need much more art)?
2. **Art**: OK to build an original stamp and texture set for Blackbox (my
   recommendation), supplemented only by CC0 packs?
3. **Library**: Konva (recommended) or PixiJS from the start?
4. **Export size**: default WebP and a higher size cap for editor-made maps?
5. **Order**: start after PR #20 merges, and is 4096 as the default size right?
6. **Generation**: skip Azgaar embedding and defer any generator (recommended)?

## Not checked in this session

Konva, Fabric and PixiJS feature claims beyond version and licence; which
Kenney or OpenGameArt packs suit a modern setting; Azgaar's asset licences,
offline behaviour and export formats; WebView2 canvas limits and real
performance on Windows; Inkarnate's brush/layer/undo behaviour.
