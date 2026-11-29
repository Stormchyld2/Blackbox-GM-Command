# Catalyst Character Creator: design plan

Status: proposal for Jason to react to. Nothing is built.

## Goal

A standalone app that walks a player through making a Blackbox character one step at a time, like the D&D Beyond builder: one decision per screen, a live summary always visible, Back and Next, and a finished sheet at the end. It works fully offline, Windows first.

## What already exists (and where)

The character sheet engine is not on `main` yet. It lives in open PR #5 (branch `claude/project-thread-5ekrhg`):

- `packages/engines/src/character.ts`: attribute, skill, point-budget, competency cost/CDR and current-state logic.
- `packages/rules` (`occupations.mjs`, `competencies.mjs`, generated `reference.json`): 352 occupations with baseline grants, 550 competencies, setting budgets (BP 10, SL 15, DZ 20), all extracted from Blackbox-Protocol with checks that fail the build on drift.
- `apps/gm-command/src/components/CharactersView.svelte` and `lib/characters.svelte.ts`: the sheet UI and local storage.

PR #5 should merge before any creator work starts, because the creator depends on it.

## Recommendation: new app inside the existing monorepo

Add `apps/catalyst-character-creator` to Blackbox-GM-Command. It imports `packages/rules`, `packages/engines`, `packages/shared-ui` and (for a roll step, if wanted) `packages/dice-tray`.

Why not a copy: rules values are extracted, never hand-typed (GUARDRAILS). A copy would drift the first time the rules change. Why not a separate repo: the shared packages would need publishing or vendoring. The monorepo already builds Windows installers from CI, so a second app is a second workflow.

Small refactor needed first: the wizard must not import from `apps/gm-command`. Anything the sheet UI needs (the sheet view, character storage types, the print/summary layout) moves into a new `packages/sheet-ui` that both GM Command and the creator use. The engine rules stay in `packages/engines`.

GM Command keeps its own Characters tab. The creator exports a character file that GM Command imports, so a player builds in the creator and the GM drops the result into the Party.

## Wizard steps

Each step validates before Next unlocks, shows remaining budget, and can be revisited without losing later choices (later steps recalculate and flag anything that no longer fits).

1. **Setting**: Blackbox Protocol, Signal Lost or Dead Zone. Sets the competency budget (10/15/20) and which occupations appear. Fixed after step 2 unless the player confirms a reset.
2. **Occupation**: searchable, filterable list of the 352 entries. Shows suggested primary allocation and baseline competency grants. Signal Lost and Dead Zone show occupational points left over for secondary backgrounds.
3. **Attributes**: the 7 attributes (STR, CON, DEX, INT, PER, WIL, PRE) against the 350 total, with derived values (Health, Stamina, Initiative = floor((DEX+PER)/2)) updating live.
4. **Skills**: the 30 skills with occupational and personal points, occupation suggestion pre-filled, clear edit of both pools.
5. **Competencies**: pick from the 550, levels I to V, cost against the setting budget, CDR, prerequisites shown. Occupation baseline grants arrive free and can be omitted when there is no documented history.
6. **Equipment**: starting gear. Blocked on the rules: see open questions.
7. **Background**: name, age, appearance, history, connections, notes. Free text, plus faction/starting standing only if the rules define it.
8. **Review**: full sheet, a checklist of anything incomplete or over budget, then Save, Export (JSON for GM Command) and Print/PDF.

Not in v1: secondary background pickers, specializations, era-transition deficits, prerequisite enforcement (PR #5 shows prerequisite text but does not enforce it). Those need rules decisions or follow-on engine work.

## Packaging and platforms

- Tauri 2 + Svelte 5, same stack as GM Command and the dice tray. Windows first: a plain portable exe plus NSIS/MSI, built by a new `catalyst-character-creator-windows.yml` workflow (same pattern as `gm-command-windows.yml`, published to private draft Releases).
- Fully offline (GUARDRAILS rule 8): no CDN, no web fonts, no network at runtime, and the existing offline test guard applies.
- Saves characters locally, one file per character, with export/import. Autosave after every step.
- Android later: Tauri 2 can target it, and a step-by-step wizard suits a phone, so layouts should be single-column and touch-sized from the start. Not part of v1.
- Unsigned builds will be flagged by browsers until there is a signing certificate (same as GM Command).

## Proposed build blocks

1. Merge PR #5. Extract `packages/sheet-ui`. No behaviour change, tests stay green.
2. App shell, wizard framework, steps 1 to 3, local save.
3. Steps 4 and 5 (skills, competencies).
4. Equipment, background, review, export/import with GM Command, print.
5. Windows workflow and release; polish.

## Open questions for Jason

1. **Branding:** "Catalyst" is your manuscript project, and Blackbox is a separate game. Should this really be named "Catalyst Character Creator" while building Blackbox characters? Options: (a) Blackbox Character Creator, (b) Catalyst Character Creator as a deliberate umbrella name, (c) generic engine now, with Catalyst as a later second ruleset. The name affects the window title, installer, logo and any rules-text we show, so it is best decided before block 2. I have assumed (a) in the folder name only as a placeholder.
2. **Which game is it for?** Is this creating Blackbox characters only, or is the wizard meant to become a general engine that Catalyst can use with its own rules?
3. **Equipment:** are starting equipment rules written in Blackbox-Protocol yet? If not, step 6 is a free-form list in v1.
4. **Who uses it:** players making their own characters (offline, on their own PCs and phones), or the GM building them for the party? That affects whether Android is v1.
5. **Look:** use the GM Command calm palette, or a distinct look (red Blackbox logos stay red either way)?
6. **Leveling and advancement:** creator only, or also edit existing characters later?
7. **Dice:** any rolled step, or is creation fully point-based (as the current rules suggest)? That decides whether the dice tray ships inside the creator.
