# Cindrix Cartographer (map editor) plan

Status: **plan only, nothing implemented.** Requested by Jason, 2026-12-01: a
map editor named **Cindrix Cartographer** (Jason, 2026-12-01), as close to Inkarnate as is realistic with open-source parts, whose
output lands in the Maps section (PR #20, `docs/design/MAPS-PLAN.md`).

**Decision (Jason, 2026-12-01): Cindrix Cartographer is a separate standalone
program**, built like the Blackbox Character Creator (its own app plus shared
packages in this monorepo), not a tab inside GM Command. Maps move between the
editor and GM Command through a file and an import button (section 7).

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
| Save | Editable project file (`.bbmap`) saved and opened as a normal file, recent list, autosave recovery | Re-open and keep editing |
| Export | PNG/WebP image and a map package file for GM Command, with auto-filled source and licence text | Section 7 |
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

## 4. Repo and app layout (standalone program, Windows first)

It follows the Character Creator pattern already in this repo
(`apps/blackbox-character-creator`, `packages/creator-ui`,
`.github/workflows/character-creator-windows.yml`).

| Piece | Path | What it is |
|---|---|---|
| App | `apps/cindrix-cartographer` | Svelte 5 + Vite + TS shell and a Tauri 2 `src-tauri` (offline CSP, same stack as GM Command). Window with toolbar, tool and stamp palettes, layer panel, properties. Windows target; no Android work. |
| Editor module | `packages/cartographer` | The editor itself: document model, tools, command stack, Konva renderer, export, file format. Pure TypeScript + Konva with **no Tauri calls and no Svelte**, so it is testable in Vitest and portable to a browser or later Android WebView. |
| UI module (optional, phase 4+) | `packages/cartographer-ui` | The Svelte `MapEditor` component, split out only if GM Command ever wants to embed it as a tab, as `creator-ui` was for the Character Creator (Block 9). Not built in v1; the app can hold the component directly until then. |
| Map file | `packages/map-file` (small) | Shared schema, validator and (de)serialiser for the exchange file (section 7). Used by both the editor and GM Command so neither reimplements the format. Pure TS, no UI. |
| Art | `packages/cartographer-assets` | Bundled stamps, textures, fonts and `CREDITS.json`, imported by the editor only. Keeps big binary art out of GM Command's bundle. |
| CI | `.github/workflows/cindrix-cartographer-windows.yml` | Copy of the Character Creator Windows workflow, below. |

Add all new workspaces to the root `package.json` `workspaces` list; root
`npm test` and `npm run check` already run every workspace.

Internal design (unchanged by the split):

- **Document model**: a JSON document of ordered layers; terrain is a list of
  strokes (`brush id, points, size, opacity, erase`), stamps and shapes are
  objects with transform. Strokes (not bitmaps) make undo cheap and files small;
  the terrain mask is re-rendered from strokes and cached.
- **Terrain rendering**: per terrain type, one mask canvas; fill = tiling
  texture drawn through the mask (`globalCompositeOperation = "source-in"`),
  then layered. The standard way to get Inkarnate-style textured paint on a 2D
  canvas **[U]**.
- **Storage inside the editor**: projects are normal files the person saves and
  opens (`.bbmap`), with a "recent maps" list in local storage. Autosave to a
  recovery slot so a crash does not lose work.
- **Bundled SVG art**: our own vector stamps are rasterised through `Image` from
  a data URL (SVG in `<img>` cannot run script). User-imported images stay
  raster-only (PNG/WebP/JPEG), no SVG. Needs a test and a decisions-doc line.
- **Offline**: no CDN, remote tiles or fonts. All textures, stamps and fonts ship
  in the bundle. The editor gets its own `offline.test.ts` modelled on the one
  in GM Command and the Character Creator, and its Tauri CSP allows local origins
  only, with `blob:` and `data:` images (same CSP shape as GM Command, which is
  already known to permit that **[V, GM Command tauri.conf.json]**).

### Build and release setup
- `cindrix-cartographer-windows.yml` mirrors the Character Creator workflow **[V, read
  from the repo]**: trigger on changes under `apps/cindrix-cartographer/**`,
  `packages/**`, root `package.json`/lockfile; steps `npm ci`, `npm run check`,
  `npm test`, `npx tauri build` in the app folder; upload the portable exe and
  the NSIS and MSI installers as artifacts; then a plain exe plus SHA-256 on a
  **private draft release** (same convention as the other apps, avoiding the
  browser "virus" warning on zips).
- Art (supplied by Jason, 2026-12-01): main logo `images/logos/cindrix-cartographer-logo.png` (compass badge with the "Cindrix Cartographer" wordmark) and program icon `images/icons/cindrix-cartographer-icon.png` (the same badge without text). Both are 1254 x 1254 RGBA PNGs. The Tauri icon set (`.ico`, sizes down to 16 px) is generated from the icon in phase 0; at small sizes the thin ring lines will need checking. The badge is silver, black and red, so red appears here as part of the Cindrix mark.
- Names: window title "Cindrix Cartographer"; Cargo/binary `cindrix-cartographer`; release files `CindrixCartographer-portable-x64.exe` and its `.sha256`; artifacts `CindrixCartographer-windows-x64-portable` and `-installers`; npm scope `@blackbox/cindrix-cartographer`.
- Unsigned, like the others, until there is a code-signing certificate;
  Windows SmartScreen may warn.
- The Linux sandbox cannot compile Tauri (no GTK), so, as with the other apps,
  the first Windows run on GitHub is the real build check. **[V, ROADMAP notes]**
- Extend `ci.yml` to build the editor's web build too, as it does for the
  Character Creator.
- Versioning: its own version in `apps/cindrix-cartographer/package.json` and
  `tauri.conf.json`; the map file has its own format version (section 7).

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
  (e.g. "Made in Cindrix Cartographer. Stamps: Kenney (CC0). Textures:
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

## 7. How maps move between the editor and GM Command

Two programs, no shared storage, so the link is **files**, plus one import
button. This mirrors how the character file and campaign file already work.

**What the editor writes**
1. **Map image**: `Name.png` or `Name.webp`, the finished map (layers chosen,
   grid on/off, no GM-only overlay), straight into GM Command's existing Maps
   importer. This alone already works with PR #20 and needs no GM Command
   changes.
2. **Map package**: `Name.blackbox-map.json` (format `blackbox-map-file`,
   version 1), carrying the image bytes (base64, as campaign exports already do
   for handouts), name, a **source and licence string auto-built from the
   assets used** (editable), the image size, and optionally the editable `.bbmap`
   project embedded so a map imported into GM Command can be opened again in the
   editor. Pins are **not** in this file: they are GM Command's data.

**What GM Command gets (small change, after PR #20 merges)**
- A "Import map file" button in the Maps section that reads the package with
  the shared `packages/map-file` validator, creates a `MapRecord` with the image
  in the existing image store and the source/licence text filled in. Same 8 MB
  cap question applies (decision 4).
- Re-importing an updated file for a map that came from the editor (matched by a
  stable `mapId` in the file) **updates the image and keeps the pins**, after a
  confirmation, never silently. Pins are fractional (0..1) positions, so a
  changed aspect ratio is warned about.
- That is the only GM Command touch point. It lives in the Maps files from
  PR #20, never in Campaign tab code.

**"Open in the editor" from GM Command (optional, later)**
Let GM Command's Maps section save the embedded `.bbmap` to a file and show
"Open this in Cindrix Cartographer". Launching the other program directly from
the app (a Tauri shell open or a `blackbox-map://` link) depends on how the
installer registers the app and needs a Windows test **[U]**; v1 just uses file
open (double-click the `.bbmap`/package file, with the editor registered as its
handler by the installer, **[U]** to confirm in Tauri 2 bundling).

**Safety and privacy**
- The package is validated like the other imports (format name, version,
  size limits, image type check, no SVG) and refused with a readable reason.
- GM-only drawings (notes, markers on an overlay layer) are never rendered into
  the exported image, so casting stays clean (GUARDRAILS 6, 7).
- Either program works without the other.

## 8. Effort estimate by phase

Corrected 2026-12-01: the first draft quoted human-developer weeks. Build time
for a Claude thread is much shorter. These are **estimates, not measurements**
of one working session each (code, tests, check and build green, PR opened),
separated from art and from review waiting time, which are the real long poles.

| Phase | Content | Claude build time | Review/test gate |
|---|---|---|---|
| 0 | New workspaces (`apps/cindrix-cartographer`, `packages/cartographer`, `map-file`, `map-assets`), Tauri shell, Windows workflow copied from the Character Creator, Konva audit, benchmark page at 4096/8192 | 2 to 3 hours | Windows workflow goes green; Jason runs the benchmark exe on his PC (about 10 minutes) |
| 1 | Document model, canvas, pan/zoom, textured terrain brush, eraser, undo/redo, save/open `.bbmap`, export image and map package (section 7) | 4 to 8 hours (1 to 2 sessions) | Hands-on feel check: does painting feel right? |
| 2 | Stamps: palette, transform, z-order, snap, CREDITS pipeline, loader for the first art set | 3 to 5 hours of code | Art set review (below) |
| 3 | Paths, shapes and walls, grid and scale overlay | 3 to 5 hours | Floor-plan test on a real map |
| 4 | Labels, layer panel polish, shoreline effect, blueprint style, keyboard/accessibility pass | 3 to 5 hours | Final usability pass |
| 4b | GM Command side: "Import map file" button and update-keeps-pins, `packages/map-file` tests (needs PR #20 merged) | 2 to 3 hours | Round-trip test on a real map |
| 5 (optional) | Custom stamp import, more art packs, noise-based region generator | 3 to 6 hours | Per feature |

Total code for v1 (phases 0 to 4b): roughly **17 to 28 hours of build time,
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
| Collision with Campaign tab work and PR #20 | Merge pain | Editor is its own app; GM Command change is one import button in the Maps files after #20 merges |
| Two programs drift on the file format | Imports fail | One shared `packages/map-file` schema, versioned, with round-trip tests |
| Launching the editor from GM Command and file association are unverified on Windows | "Open in editor" may not work | v1 uses plain files; deep link is optional and tested on a real PC |
| SVG handling and CSP | Security regression | Bundled SVG only, rasterised via `<img>`, user imports remain raster-only, tests added |
| Unverified facts in this doc | Wrong assumptions | Marked [U]; phase 0 spike confirms performance and library behaviour |

## 10. Decisions Jason needs to make

1. **Look and subject**: modern survey/blueprint style as recommended, or do
   you also want a fantasy-style set (which would need much more art)?
2. **Art**: OK to build an original stamp and texture set for Blackbox (my
   recommendation), supplemented only by CC0 packs?
3. **Library**: Konva (recommended) or PixiJS from the start?
4. **Export size**: default WebP and a higher size cap for editor-made maps?
5. **Order**: phases 0 to 4 do not depend on PR #20, so they can start at once; only phase 4b (the GM Command import button) waits for #20. Is 4096 the right default size?
6. **Generation**: skip Azgaar embedding and defer any generator (recommended)?
7. **Icon and window branding** (answered 2026-12-01: Jason supplied both, see below; kept for the record): : the name is settled (Cindrix Cartographer, Jason 2026-12-01). It is an in-world Cindrix tool, so should it get a Cindrix wordmark and icon (needs art), or a plain placeholder icon for now? Logos for Blackbox stay red per GUARDRAILS 12; a Cindrix mark would need its own colour rule.

## Not checked in this session

Konva, Fabric and PixiJS feature claims beyond version and licence; which
Kenney or OpenGameArt packs suit a modern setting; Azgaar's asset licences,
offline behaviour and export formats; WebView2 canvas limits and real
performance on Windows; Inkarnate's brush/layer/undo behaviour.
