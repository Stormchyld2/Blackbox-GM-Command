# Blackbox Character Creator: design plan

Status: proposal, updated 2026-11-29 with Jason's answers to all open questions. Nothing is built.

Decisions from Jason (2026-11-29):
- It is **Blackbox branded**, not Catalyst. (Catalyst code, such as the dice tray, may still be reused as before.)
- **Players and the GM** both use it.
- **Starting equipment rules are written**, so equipment is a real wizard step.

## Decisions so far

| Topic | Decision (Jason, 2026-11-29) |
|---|---|
| Brand | Blackbox, not Catalyst. Name: **Blackbox Character Creator** (`apps/blackbox-character-creator`). Red Blackbox logos. |
| Users | Players and the GM. |
| Equipment | Starting inventories approved (rules PR #17); equipment is a real wizard step. |
| Resource tier | The GM sets it per campaign and shares it in a file. The player's own pick is the fallback when no file is imported. |
| Look | Like the **printed character sheet**, not GM Command's palette. |
| Scope | **Create and edit** existing characters in v1. |
| Dice | **Include a dice tray.** |
| NPCs | Quick NPCs stay in GM Command. |

The era is chosen inside the app, so one name covers Blackbox Protocol, Signal Lost and Dead Zone.

## Goal

A standalone app that walks a player or GM through making a Blackbox character one step at a time, like the D&D Beyond builder: one decision per screen, a live summary always visible, Back and Next, and a finished sheet at the end. Works fully offline.

## What already exists (and where)

The character sheet engine is not on `main` yet. It lives in open PR #5 (branch `claude/project-thread-5ekrhg`):

- `packages/engines/src/character.ts`: attribute, skill, point-budget, competency cost/CDR and current-state logic.
- `packages/rules` (`occupations.mjs`, `competencies.mjs`, generated `reference.json`): 352 occupations with baseline grants, 550 competencies, setting budgets (BP 10, SL 15, DZ 20), extracted from Blackbox-Protocol with checks that fail the build on drift.
- `apps/gm-command/src/components/CharactersView.svelte` and `lib/characters.svelte.ts`: the sheet UI and local storage.

Equipment data is not extracted yet; see the Equipment step.

## Recommendation: new app inside the existing monorepo

Add `apps/blackbox-character-creator` to Blackbox-GM-Command. It imports `packages/rules`, `packages/engines`, `packages/dice-tray` and, for logos and the modal, `packages/shared-ui`. It does not use GM Command's palette tokens for its look (see Look).

Why not a copy: rules values are extracted, never hand-typed (GUARDRAILS). A copy would drift the first time the rules change. Why not a separate repo: the shared packages would need publishing or vendoring, and the monorepo already builds Windows installers from CI.

Small refactor first: the wizard must not import from `apps/gm-command`. What the sheet UI needs (sheet view, character storage types, print/summary layout) moves into a new `packages/sheet-ui` used by both apps. Engine rules stay in `packages/engines`.

GM Command keeps its Characters tab. The creator exports a character file that GM Command imports, so a player builds in the creator, sends the file, and the GM drops it into the Party.

## Players and GM

Both use the same wizard and the same rules. Differences are small and should stay small:

- **Player:** builds their own character, saves and exports it. Phone use is likely (at the table or away from a PC).
- **GM:** builds and edits party characters and important NPCs, with duplicate and the GM-only options below. Campaign data and quick NPCs stay in GM Command, and the creator only produces character files.
- **Resource tier** (Equipment step) is set by the GM per campaign and shared as a small campaign file that the player imports. If no file is imported, the player picks the tier themselves, and the character is marked "tier chosen by player" so the GM can see it. A GM can mark a character "GM build" to allow items the GM approves (restricted or rare gear, weapons by authority).
- No accounts, no network. Sharing is file based (export/import), same as GM Command.

## Wizard steps

Each step validates before Next unlocks, shows remaining budget, and can be revisited without losing later choices (later steps recalculate and flag anything that no longer fits).

1. **Setting**: Blackbox Protocol, Signal Lost or Dead Zone. Sets the competency budget (10/15/20) and which occupations appear.
2. **Occupation**: searchable, filterable list of the 352 entries, with suggested primary allocation and baseline competency grants. Signal Lost and Dead Zone show occupational points left over for secondary backgrounds.
3. **Attributes**: the 7 attributes (STR, CON, DEX, INT, PER, WIL, PRE) against the 350 total, with derived values (Health, Stamina, Initiative = floor((DEX+PER)/2)) live.
4. **Skills**: the 30 skills with occupational and personal points, occupation suggestion pre-filled.
5. **Competencies**: the 550, levels I to V, cost against the setting budget, CDR, prerequisites shown. Occupation baseline grants arrive free and can be omitted when there is no documented history.
6. **Equipment**: see below.
7. **Background**: name, age, appearance, history, connections, notes, plus faction standing only where the rules define the starting value.
8. **Review**: full sheet in the printed-sheet layout, a checklist of anything incomplete or over budget, then Save, Export (character file for GM Command) and Print/PDF. The same sheet has a dice tray button (see Dice tray).

### Equipment step (from the written rules)

Sources in Blackbox-Protocol: `notes/STARTING-INVENTORIES.md` and `notes/STARTING-INVENTORIES.json` (a kit for each of the 352 occupations, as item IDs) and `notes/EQUIPMENT-CATALOGUE.md` (145 items with availability, notes, harm/armor, required skill). Both must be extracted through the same checked pipeline as occupations, never typed by hand.

How the step works, following those rules:

1. **Resource tier** (set by GM): constrained, ordinary or well-supported. Ordinary is the occupation's kit. Constrained means the player leaves out two items of the GM's choice, so the step shows the kit and lets the GM (or player, for a GM-approved choice) mark two items as omitted. Well-supported adds the occupation's extras.
2. **Kit pre-fill:** the setting base (for example Blackbox Protocol: smartphone, flashlight, water bottle), then the occupation's family package and lead-skill items, as listed per occupation in the JSON.
3. **Era filtering:** items Unavailable in the character's setting are dropped and shown as "no equivalent, GM substitution allowed" (the JSON's `unavailableInEra`). Rare items are flagged and shown as shared or borrowed. Restricted items show the access they need.
4. **Rules shown, not overridden:** no starting cash comes from the occupation (funds come from background history), no weapons are issued by occupation, vehicles are not kit items. These are shown as notes on the step. A weapon, armor or vehicle can only be added with a GM approval flag.
5. **Load:** reference masses and price ranges come with the data. The review step can show carried mass against effective STR (the F17 load check) as a warning, not a block.
6. **Extras:** the player can add other catalogue items, flagged for GM approval where restricted or rare, plus a free-text line for personal effects (not catalogued, no stats).

Two things to confirm before building this step:
- The header of `STARTING-INVENTORIES.md` still reads "Proposed (requested by Jason 2026-11-25); not an approved rule until Jason approves". The catalogue is marked "Initial catalogue approved 2026-11-25" but publication and cross-system validation are pending. The step will build on both, but Jason should confirm the starting inventories are now approved so the status line can be updated.
- Prices and masses are approved representative estimates, provisional until playtested, so the app should label them provisional.

Not in v1: secondary background pickers, specializations, era-transition deficits, prerequisite enforcement (PR #5 shows prerequisite text but does not enforce it), shopping with funds (there is no starting cash).

## Look: like the printed character sheet

The wizard's live summary and the Review page are laid out like the printed sheet (`sheets/character-sheet.pdf` in the project files): same sections, same order, same field names, so a player can check the screen against paper. Consequences for scope:

- A new sheet-faithful layout in `packages/sheet-ui`, instead of reusing GM Command's calm dark palette and cards. GM Command's Characters tab can keep its own look or adopt the sheet layout later; they share the data and engine, not the styling.
- The creator needs its own light, paper-like theme and print stylesheet. The printed sheet becomes the print output, so Print/PDF is a direct rendering of the on-screen sheet, not a separate template.
- The pdf is a reference only. Field positions, fonts and any artwork must be rebuilt as HTML/CSS; dense sheet layouts are harder on a phone, so Android gets a stacked, section-by-section version of the same sheet (same content, not a scaled-down page).
- Logos stay red. Offline rule: fonts bundled, no web fonts.
- The earlier ChatGPT mockups are look-only and the 5-attribute mockup sheets are superseded: the sheet uses the 7 canonical attributes.

Open design input needed: the final printed sheet design (the current pdf may change), so the layout block should wait on a sheet Jason confirms.

## Create and edit

v1 supports both creating a character and editing an existing one (a file made in the creator, or exported from GM Command). Consequences for scope:

- **Edit mode:** open a character and jump to any step from a left-hand step list, instead of walking Next from step 1. Creation and editing share the same step screens.
- **Data model:** a character file stores its choices plus a history, not just final numbers: creation choices, later changes, and the current state (Health, Stamina, Stress, injury, per F07.7 in PR #5). Each save stamps a version so GM Command can tell which copy is newer.
- **Locked versus free:** after play starts, some choices are no longer free. The rules for what can change and how (training and progression, point spending, correcting a mistake) must be defined and extracted. The progression notes exist in Blackbox-Protocol (`TRAINING-PROGRESSION-REVISION-2026-11-26.md` and related), but the engine in PR #5 only handles creation budgets and current state. Edit mode therefore needs new engine work in `packages/engines` for advancement, with tests, before the UI.
- **Two modes in the UI:** "Build" (budgets free, as now) and "Play edits" (advancement rules enforced, changes logged). A GM override can bypass enforcement with a logged note.
- **Merge with GM Command:** both apps can edit the same character, so import should compare versions and ask which to keep, never overwrite silently.
- Re-validation: every edit re-runs all budget and prerequisite checks and shows what no longer fits, as steps do now.

Open design input needed: which advancement rules apply (see Open questions).

## Dice tray

Reuse `packages/dice-tray` as is (single real D100 and D20, per the project's dice rules). It is available as a modal on the sheet and on the Review page for rolling checks against the character's own skill and competency values, with the existing Ctrl+D shortcut. Creation itself is point-based and has no required roll. Consequences for scope:

- Larger bundle (3D dice engine and assets). This is fine offline but adds to the installer and APK size, and the Android build must include the dice assets the dice tray APK already ships.
- Rolling from the sheet needs a small bridge from character values to the dice tray's check calculator in `packages/engines` (target and outcome bands, R01 to R06). Pure functions exist; the creator wires them in.
- Rolls are not saved into the character file in v1.

## Quick NPCs

Quick NPCs stay in GM Command. The creator makes full characters only, so there is no "quick" mode and no extra wizard path. A GM can still use the creator for an important NPC and import the file.

## Packaging and platforms

- Tauri 2 + Svelte 5, same stack as GM Command and the dice tray. Windows first: a plain portable exe plus NSIS/MSI, built by a new `blackbox-character-creator-windows.yml` workflow (same pattern as `gm-command-windows.yml`, published to private draft Releases).
- Fully offline (GUARDRAILS rule 8): no CDN, no web fonts, no network at runtime, with the existing offline test guard.
- Saves one file per character, autosave after every step, export/import.

### Android, now that players use it

Players are the likely phone users, so Android moves from "someday" to a planned second release (v1.1), and v1 is built so it can follow cheaply:

- Layout is single column and touch-sized from block 2, with Back/Next fixed at the bottom and the live summary as a collapsible bar. Tables (skills, competencies) become card lists on narrow screens.
- No Windows-only features in the wizard code: file open/save goes through one small adapter (desktop dialog, Android share sheet and file picker).
- The dice tray already has an Android APK build (Tauri 2 mobile, APK signed with a secret if set), so the CI pattern exists.
- Export on Android is a share-sheet file the player sends to the GM, who imports it on Windows.
- Large rules data (352 occupations, 550 competencies, 145 items) is bundled in the app, so it works with no signal, which suits Signal Lost and Dead Zone play anyway.

Unsigned builds will be flagged by browsers (Windows) and need sideloading (Android) until there is a signing certificate or store release.

## Proposed build blocks

1. Merge-ready base: PR #5 is merged. Extract `packages/sheet-ui`. No behaviour change, tests stay green.
2. App shell, wizard framework with a step list that also works for editing, sheet-style theme, steps 1 to 3, local save with version stamps.
3. Steps 4 and 5 (skills, competencies).
4. Equipment data extraction and step 6, background, Review in the printed-sheet layout, print.
5. Dice tray modal on the sheet, with the check bridge.
6. Edit mode and advancement engine (needs the rules decision below), import and version comparison with GM Command.
7. Windows workflow and release; polish.
8. Android build (v1.1) and phone polish.

Compared with the earlier plan, scope grows by: the sheet-faithful layout and print theme (block 2 and 4), the edit/advancement engine and version handling (block 6), and the dice tray (block 5). Edit mode is the largest and carries the most rules risk.

## Open questions for Jason

1. **Printed sheet:** is `sheets/character-sheet.pdf` the final layout, or will it change? The on-screen sheet and print output follow it.
2. **Advancement rules for edit mode:** which rules apply to editing a character in play (training progression, spending, corrections), and are they final? The engine only has creation rules so far.
3. **Mistakes after play starts:** may a player freely correct a creation mistake, or only the GM (logged override)?
4. **Shared campaign file:** what does the GM share (resource tier only, or also setting, era and house rules)? Recommend a small campaign file with era, resource tier and optional rules.
5. **Dice from the sheet:** should rolls from the sheet apply the character's values automatically, or just open the free dice tray? Recommend automatic target values with a manual override.
