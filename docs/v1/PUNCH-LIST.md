# GM Command v1 audit and punch list (2026-12-01)

Read-only audit of `main` (a1ede33, #39) against ROADMAP, CAMPAIGN-PLAN, CASTING-PLAN, MAPS-PLAN, creator plans and checklist. Nothing was run on a device; "built" means the code and its tests exist and CI is green on main (CI, Windows build, Creator Windows and Android builds all succeeded). Campaign tab code is Jason's and was not touched or assessed beyond the plan docs.

## Status by area

| Area | Status | v1 |
|---|---|---|
| App shell: left nav, era dropdown, jump highlight, tabbed Settings | Built | Must |
| GM Screen: locked full-window, 4 reference columns, check calculator, Exit, scroll-only columns | Built | Must |
| Dice tray (Ctrl+D), D100/D20, "Use for" | Built | Must |
| Notes modal (rich text, save to file) | Built | Must |
| Search Ctrl+K (tables, modals, campaign records) | Built. Pin and map notes not yet searchable (Maps item 4) | Must (core), nice (map notes) |
| Reference modals GM-05 to GM-10, pin as column | Built (44 of 47 sections; the 3 left are blank printable forms) | Must |
| Campaign tab (overview, prep, sessions, party, NPCs, locations, clues, threads, factions, calendar, handouts, encounters) | Built per plan; Jason finishing workflow (about 80%) | Must, Jason owns |
| Campaign modals on GM Screen (Ctrl+Shift keys) | Built | Must |
| Encounter tracker (F11 initiative, surprise, delay, ready, joiners, F12 damage) | Built | Must |
| Factions: numeric standing, meter, faction-to-faction | Built | Must |
| Handout images (12 per handout, IndexedDB, embedded in export) | Built | Must |
| Maps: pins, nesting, categories, tags, era, search | Built (PRs 23, 24). Layers/floors, map-note search, cast zoom sync, fog: not built | Must for base; the rest nice |
| Casting: HDMI second screen, Wi-Fi page, DLNA push | Built, never tested on real TV | Must (HDMI), should (Wi-Fi), nice (DLNA) |
| Character Creator tab, Characters tab, pregens (10), Quick NPC, Add to campaign | Built (creator thread still active, see below) | Must |
| Campaign save, export/import, backup of last 5 on import | Built | Must |
| Offline guard (tests scan for network use) | Built | Must |
| Windows exe (Tauri, Actions, private draft release) | Built, unsigned | Must |
| Printing: creator sheet pages | Built, print preview untested | Must |
| Printing: blank forms (encounter record, stress tracker, market card, evidence card, route worksheet, NPC card, resource ledger) | Missing | Should (the GM-aid sections cite them) |
| Light "paper" theme for bright rooms | Not found in Settings | Nice |
| Saved layouts / drag and drop | Missing (fixed layout, show/hide/reorder only) | Nice |
| Market tracker, character stress tracker (Block 03) | Missing | Nice |
| Snapshots/revisions of the campaign (Block 03: "revisions, snapshots, backup and restore") | Partial: only backup on import | Should: one-click "Back up now" and restore list |
| Roll buttons inside GM Command's own Characters tab sheet | Missing (exist in creator Play tab and Creator tab) | Nice |
| Characters tab sheet shows creation attributes, not checkpoint gains | Partial | Should (confirm with Jason) |
| Automatic stamina/stress effects from conditions | Missing by design (reminders only) | Nice |
| Cartographer map editor | Plan only | Out of v1 |
| Blackbox OS player companion, sync, mailbox, player display, Android Blackbox OS | Not started (Blocks 04, 05) | Out of v1 |
| GM Command on Android | Deferred until Windows is done | Out of v1 |
| Era-specific tables for Signal Lost / Dead Zone | Rules not written | Out of v1 (Core only) |

## Known risks (none checked on real hardware)
1. Windows exe: first real run by a person. Check window sizing, fullscreen, file save/open dialogs, and that Save notes / campaign export actually land on disk from the Tauri webview (browser-style download may behave differently).
2. Print preview: Letter size, five-page sheet, "sheet only" hiding logic. Not seen in a real print dialog or PDF.
3. Casting: Windows firewall prompt on first Wi-Fi share, DLNA discovery, which TV models show images, Stop behaviour, large images, Roku via phone mirroring.
4. Android share sheet (creator export) and the Android APK. Out of scope for v1 GM Command, but the creator APK is listed.
5. Unsigned exe: browsers and Windows SmartScreen will warn. Fine for Jason's own use.
6. Rules marked Proposed or Provisional (F10B checkpoints, F12A/B combat numbers, armor stacking, initiative) are built but unplaytested.
7. Docs are stale in places: `docs/RULES-COVERAGE.md` still says the encounter tracker is "Not yet", and the Block 03 roadmap text predates what shipped. Cosmetic, but it will confuse any later audit.
8. Long-session behaviour (4 to 6 hours): no soak test. Worth watching memory with many images and autosave frequency.

## Overlap with the Finish the Character Creator thread
Do not duplicate: five-page sheet (merged #39), banner and portrait (#38), age trade (#37), Quick NPC (#36), pregens (#35), and wiring encumbrance into the sheet. Remaining there: encumbrance wiring, any sheet-page polish, and Jason's own multipage sheet design for Resolve, languages, identity prompts and cash/bank. This audit adds no creator items except the Characters-tab attribute display above.

## Recommended order
1. Finish: Jason's Campaign tab workflow (his), creator encumbrance and sheet (other thread).
2. Freeze features, then one Windows "dress rehearsal" build. Jason runs the existing checklist plus a new GM session script (item 6) and logs bugs.
3. Back up now / restore list for the campaign (small, protects against loss during real use).
4. Blank printable forms for the three "Not yet" GM-aid sections plus NPC card and encounter record (one PR, uses existing print approach).
5. Characters tab: show current (checkpoint-adjusted) attributes, or confirm it is intentionally creation-only.
6. Write a GM-session test script (new docs file): prep, open GM Screen, roll, run an encounter, add NPC via Quick NPC, change faction standing, cast a handout and a map, take notes, save, quit, reopen, export, print a sheet. Cover offline (Wi-Fi off).
7. Fix bugs from the rehearsal. Refresh RULES-COVERAGE and ROADMAP.
8. Optional if time: Maps items 3 and 4 (layers, map-note search). Defer fog, zoom sync, light theme, saved layouts.

## Proposed definition of "v1 done"
GM Command v1 is done when, on Windows with the network off, Jason can run a full session start to finish using only the exe: create or load a campaign, run the GM Screen (reference, check calculator, dice, notes, search, pinned modals), build and run an encounter, manage NPCs (including Quick NPC and pregens), factions, clues, handouts and maps, show a handout or map on a TV or second screen by HDMI (Wi-Fi page working is a bonus), switch era, save, close, reopen with everything intact, back up and restore, export and import the campaign, and print a character sheet and the blank GM forms. All must-have rows above are built, the dress-rehearsal script passes with no open crash or data-loss bugs, and the docs match the app. Everything marked nice or out of v1 stays on a post-v1 list and is not a blocker.

## Decisions (Jason, 2026-12-01)
- Approved: the must / nice / out split.
- Casting: HDMI is enough for v1, but Wi-Fi page and DLNA must also work; both are in the test script.
- Required for v1: blank printable GM forms, and the filled-in five-page sheet from the creator workflow (creator thread owns the sheet).

## Original questions
- Approve the must / should / nice split and the "out of v1" list (Blackbox OS, Android, cartographer, era tables).
- Is Wi-Fi/DLNA casting required for v1, or is HDMI second screen enough?
- Are blank printable forms required for v1 (recommended: yes)?
