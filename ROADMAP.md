# Roadmap

Work is split into blocks. Each block ends with a working, tested app and a PR.
Later blocks are a plan, not a promise; reorder them as priorities change.

## Block 01 — Foundation and GM Screen ✅
- Monorepo (npm workspaces), guardrails, roadmap, CI.
- `packages/dice-tray` from dice-tray-standalone, embedded with one Vite plugin.
- `packages/rules`: GM-01 to GM-04 reference tables extracted from
  Blackbox-Protocol at a pinned commit, with a verification test.
- `packages/engines`: D100 target and outcome bands (R01–R06), D20 damage (F12),
  injury severity and recovery (F13), stress and resilience (F14).
- `packages/shared-ui`: calm palette, accents, Inter, Modal.
- GM Command GM Screen: reference index, four reference columns, check
  calculator, session notes, dice tray modal (button and D), fullscreen and
  back, settings for accent, text size, shortcuts and column layout.

## Block 02 — Full GM reference: panels plus ready modals
Design rule (Jason, 2026-11-29): easy to use, but holding what a GM needs for
nearly any situation. What a GM needs **all the time** stays on screen as
panels. **Everything else** sits in modals that are always one click or one key
away, like the dice tray. Every value is still extracted from Blackbox-Protocol
and verified; sections the rules mark provisional carry a "Provisional" tag, and
sections marked not approved are left out.

**On-screen panels (always visible, as in Block 01)**
| Panel | Source | Why it stays on screen |
|---|---|---|
| Checks | GM-01 (R01–R06) | Every scene has D100 checks |
| Combat | GM-02, F12 | Rounds, cover and damage are needed mid-fight |
| Injury & dying | GM-03, F13 | Zero HP and deterioration are time-critical |
| Stress | GM-04, F14 | Pressure events happen in any scene |
| Side panel: Check calculator, Session notes | engines | Used constantly |

**Reference modals (toolbar "References" menu, each with its own key)**
| Modal | Key | Source | Contents |
|---|---|---|---|
| Combat extras | C | F12 | Grappling and restraint, chases, reloading and ammunition, rapid fire |
| NPCs | N | GM-05 | Fast NPC preparation, tier reference, archetype index, derived stats, NPC card |
| Investigation | I | GM-06, F15 | Running an investigation, clue routing, evidence card |
| Social | S | GM-07, F16 | Adjudicating social scenes, qualitative attitude, what to keep distinct |
| Travel & exertion | T | GM-08, F19 | Travel resolution, route worksheet |
| Survival & resources | R | GM-09, F20 | Approved daily baseline and resource ledger (provisional deprivation worksheet left out) |
| Economy | E | GM-10, F18 | Starting funds, monthly accounting, scarcity and access, Means alternative |
| Dice tray | D | dice-tray | Unchanged |
| Search | Ctrl+K or / | all references | Search everything, jump to the result |

**Finding things fast**
- **Search modal** (Ctrl+K or /, plus a toolbar button): opens over the screen
  like the dice tray, searches every panel and modal table and note as you type,
  and Enter jumps to the matching section (opening its modal if needed). No
  permanent search box on the screen.
- **Pin to screen**: any reference modal can be pinned as an extra column, and
  any column can be unpinned back to a modal. This uses the same panel list as
  Block 01's layout settings, so each GM chooses what is "always needed".
- **Saved layouts**: named sets of columns (for example "Combat night",
  "Investigation").

**Also in Block 02**
- Light "paper" theme matching the printed handbook, for bright rooms.
- Windows desktop app (Tauri) built by GitHub Actions; native fullscreen.

## Block 03 — Campaign data
- Campaign manifest pinned to a rules version (F31); local storage with
  revisions, snapshots, backup and restore.
- Characters and NPC records using the character builder data model
  (reuse Catalyst-Character-Builder after audit).
- Encounter tracker built on the GM-02 encounter record.

## Block 04 — Blackbox OS (player companion)
- `apps/blackbox-os-web`: join by QR, character sheet, dice (same dice tray),
  messages, evidence, notes (F33).
- `packages/synchronization`: revisions, command IDs, reconnect (F35).
- `packages/sharing-server`: local GM host, server-side projections
  (reuse Cindrix-Ops after audit).

## Block 05 — Mailbox, display and Android
- `packages/mailbox`: in-character messages and handouts.
- Player display controller (F34).
- `apps/blackbox-os-android`: Android build of Blackbox OS.

## Later
- Dashboard with the industrial Blackbox look (the GM Screen stays plain).
- Era support (Core, Signal Lost, Dead Zone) once the rules define era tables.
- Printable equivalents for every screen (F32 acceptance).
