# Blackbox Character Creator: design plan

Status: proposal, updated 2026-11-29 after Jason's answers. Nothing is built.

Decisions from Jason (2026-11-29):
- It is **Blackbox branded**, not Catalyst. (Catalyst code, such as the dice tray, may still be reused as before.)
- **Players and the GM** both use it.
- **Starting equipment rules are written**, so equipment is a real wizard step.

## Name

Working name: **Blackbox Character Creator** (folder `apps/blackbox-character-creator`). Alternative: **Blackbox Protocol Character Builder**, which matches the "Blackbox Protocol Dice Tray" naming. The era is chosen inside the app, so the name stays the same for Blackbox Protocol, Signal Lost and Dead Zone. Uses the red Blackbox logos.

## Goal

A standalone app that walks a player or GM through making a Blackbox character one step at a time, like the D&D Beyond builder: one decision per screen, a live summary always visible, Back and Next, and a finished sheet at the end. Works fully offline.

## What already exists (and where)

The character sheet engine is not on `main` yet. It lives in open PR #5 (branch `claude/project-thread-5ekrhg`):

- `packages/engines/src/character.ts`: attribute, skill, point-budget, competency cost/CDR and current-state logic.
- `packages/rules` (`occupations.mjs`, `competencies.mjs`, generated `reference.json`): 352 occupations with baseline grants, 550 competencies, setting budgets (BP 10, SL 15, DZ 20), extracted from Blackbox-Protocol with checks that fail the build on drift.
- `apps/gm-command/src/components/CharactersView.svelte` and `lib/characters.svelte.ts`: the sheet UI and local storage.

Equipment data is not extracted yet; see the Equipment step.

## Recommendation: new app inside the existing monorepo

Add `apps/blackbox-character-creator` to Blackbox-GM-Command. It imports `packages/rules`, `packages/engines`, `packages/shared-ui` and, if wanted, `packages/dice-tray`.

Why not a copy: rules values are extracted, never hand-typed (GUARDRAILS). A copy would drift the first time the rules change. Why not a separate repo: the shared packages would need publishing or vendoring, and the monorepo already builds Windows installers from CI.

Small refactor first: the wizard must not import from `apps/gm-command`. What the sheet UI needs (sheet view, character storage types, print/summary layout) moves into a new `packages/sheet-ui` used by both apps. Engine rules stay in `packages/engines`.

GM Command keeps its Characters tab. The creator exports a character file that GM Command imports, so a player builds in the creator, sends the file, and the GM drops it into the Party.

## Players and GM

Both use the same wizard and the same rules. Differences are small and should stay small:

- **Player:** builds their own character, saves and exports it. Phone use is likely (at the table or away from a PC).
- **GM:** builds NPCs and party members, so needs quick duplicate, batch-friendly saves, and the GM-only options below. Per the earlier GM Command decision, campaign data lives in GM Command, so the GM's NPC roster stays there and the creator only produces character files.
- **Resource tier** (Equipment step) is a GM setting for the campaign. A player is asked for it, or imports it from a file the GM shares. A GM can mark a character "GM build" to allow items the GM approves (restricted or rare gear, weapons by authority).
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
8. **Review**: full sheet, a checklist of anything incomplete or over budget, then Save, Export (character file for GM Command) and Print/PDF.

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

1. Merge PR #5. Extract `packages/sheet-ui`. No behaviour change, tests stay green.
2. App shell (mobile-ready layout), wizard framework, steps 1 to 3, local save.
3. Steps 4 and 5 (skills, competencies).
4. Equipment data extraction and step 6, then background, review, export/import with GM Command, print.
5. Windows workflow and release; polish.
6. Android build (v1.1) and phone polish.

## Open questions for Jason

1. **Starting inventories approval:** are STARTING-INVENTORIES.md and its JSON now approved (the file still says Proposed)? The step builds on them either way.
2. **Name:** Blackbox Character Creator, or Blackbox Protocol Character Builder?
3. **Resource tier:** does the GM set it per campaign and share it by file, or should the player simply pick it in the app?
4. **Look:** the GM Command calm palette with red logos, or something closer to the printed character sheet?
5. **Leveling and advancement:** creator only, or also edit existing characters later?
6. **Dice:** creation is point-based under the current rules, so the dice tray need not ship in the creator. Correct, or is there a rolled step?
7. **NPCs:** should the GM be able to build quick NPCs (fewer steps) in the same app, or does that stay in GM Command?
