# Blackbox Character Creator: design plan

Status: blocks 1 to 9 are built and merged (see ROADMAP.md); audited 2026-12-01 (see CREATOR-TEST-CHECKLIST.md). Added after the D&D Beyond comparison (CREATOR-VS-DND-BEYOND.md, 2026-12-01): roll buttons on the Play edits tab, quick start from an occupation, competency prerequisites enforced at creation (a warning for a GM build), and condition effects shown with penalties offered as ticks. Skill checkpoints and attribute advancement (F10B) are built too, so the edit-mode paragraph below that defers them is out of date. The "GM build" flag (Players and GM section) is built (2026-12-01): a GM-mode switch on the Equipment step, saved in the character file, shown on the sheet and in print; it lifts the tier omission count and the per-item approval warnings for that character, and the per-item "GM OK" boxes stay.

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
| Look | Like the **printed character sheet**, not GM Command's palette. The sheet design is final (confirmed 2026-11-29). |
| Scope | **Create and edit** existing characters in v1. |
| Dice | **Include the standalone dice tray build**, as a movable modal, tied to the wizard so a roll fills in the active step's field. |
| Edit mode v1 | **Training ledger only.** See Create and edit. |
| Creation | Point-based only. No rolled creation rules. |
| Flow | The guided creation wizard is the main flow. Edit mode is in addition to it. |
| Random picks | Offer random occupation and competency picks as a convenience. Creation stays point-based; no rolled creation rules. |
| Tray position | The dice tray remembers where the player last left it. |
| Shared campaign file | The GM's file carries **era, resource tier and optional rules**. |
| Mistakes after play starts | Only the GM can fix a character mistake once play has started, and every fix is logged with a note. |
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
- **Resource tier** (Equipment step) is set by the GM per campaign and shared as a small campaign file that the player imports. The file carries three things: the era (so the setting step is pre-set), the resource tier, and the campaign's optional rules. It is the same small file for every player in the campaign, versioned so the app can show which campaign a character was built under. Optional rules the app does not know are shown as text notes, never silently applied. If no file is imported, the player picks the tier themselves, and the character is marked "tier chosen by player" so the GM can see it. A GM can mark a character "GM build" to allow items the GM approves (restricted or rare gear, weapons by authority).
- No accounts, no network. Sharing is file based (export/import), same as GM Command.

## Wizard steps

The guided wizard is the main flow, and the one new players start in. Edit mode (below) is an addition for existing characters. Each step validates before Next unlocks, shows remaining budget, and can be revisited without losing later choices (later steps recalculate and flag anything that no longer fits).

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

Not in v1: secondary background pickers, specializations, era-transition deficits, shopping with funds (there is no starting cash).

## Look: like the printed character sheet

The wizard's live summary and the Review page are laid out like the printed sheet (`sheets/character-sheet.pdf` in the project files): same sections, same order, same field names, so a player can check the screen against paper. Consequences for scope:

- A new sheet-faithful layout in `packages/sheet-ui`, instead of reusing GM Command's calm dark palette and cards. GM Command's Characters tab can keep its own look or adopt the sheet layout later; they share the data and engine, not the styling.
- The creator needs its own light, paper-like theme and print stylesheet. The printed sheet becomes the print output, so Print/PDF is a direct rendering of the on-screen sheet, not a separate template.
- The pdf is a reference only. Field positions, fonts and any artwork must be rebuilt as HTML/CSS; dense sheet layouts are harder on a phone, so Android gets a stacked, section-by-section version of the same sheet (same content, not a scaled-down page).
- Logos stay red. Offline rule: fonts bundled, no web fonts.
- The earlier ChatGPT mockups are look-only and the 5-attribute mockup sheets are superseded: the sheet uses the 7 canonical attributes.

Jason confirmed on 2026-11-29 that the printed character sheet design is final, so the layout is no longer blocked and can be built from `sheets/character-sheet.pdf` as it stands. A later sheet change would be a normal layout update.

## Create and edit

v1 supports both creating a character and editing an existing one (a file made in the creator, or exported from GM Command). Consequences for scope:

- **Edit mode:** open a character and jump to any step from a left-hand step list, instead of walking Next from step 1. Creation and editing share the same step screens.
- **Data model:** a character file stores its choices plus a history, not just final numbers: creation choices, later changes, and the current state (Health, Stamina, Stress, injury, per F07.7 in PR #5). Each save stamps a version so GM Command can tell which copy is newer.
- **Locked versus free:** after play starts, some choices are no longer free. The rules for what can change and how (training and progression, point spending, correcting a mistake) must be defined and extracted. The progression notes exist in Blackbox-Protocol (`TRAINING-PROGRESSION-REVISION-2026-11-26.md` and related), but the engine in PR #5 only handles creation budgets and current state. Edit mode therefore needs new engine work in `packages/engines` for advancement, with tests, before the UI.
- **Fixing mistakes (decided):** once play has started, only the GM can fix a character mistake. Players can build and, within the advancement rules, advance their character, but not correct creation errors. Each GM fix is saved in the character's history with a required note (what changed, why, who, when) and shows on the sheet's history view. In the app this means a GM mode (a simple GM toggle or a GM-marked file, since there are no accounts), a required note before a fix saves, and a locked state for creation choices when a player opens a character that has started play.
- **Two modes in the UI:** "Build" (budgets free, as now) and "Play edits" (advancement rules enforced, changes logged). A GM override can bypass enforcement with a logged note.
- **Merge with GM Command:** both apps can edit the same character, so import should compare versions and ask which to keep, never overwrite silently.
- Re-validation: every edit re-runs all budget and prerequisite checks and shows what no longer fits, as steps do now.

### Edit mode v1: the training ledger (decided)

Edit mode in v1 implements only advancement that is already approved in Blackbox-Protocol (`TRAINING-PROGRESSION-REVISION-2026-11-26.md`, `OPEN-LEARNING-TRAINING-RULES-2026-11-26.md`, `SKILL-NOTES.md`):

- **Ledger entries per competency:** date, source, actual hours, credit mode (1.00, 1.25, 1.50, 1.75 or 2.00, no stacking, 2.00 only with a GM approval flag), effective hours, evidence and approver.
- **Progress view:** effective hours against the level's target from the catalogue (hours by complexity and level), cumulative progress, and whether the character is **eligible to attempt assessment**. Hours never raise a level on their own.
- **Assessment:** the GM marks an assessment passed (with a note) to raise the level, which applies the level bonus and CDR through the existing engine. A failed assessment keeps the credited hours. Paused projects keep their hours. The same hour is never counted twice.
- **Prerequisites:** shown, and the level-up is blocked until sequential level and prerequisites are met, or the GM overrides with a logged note.
- **Everything else is a GM hand edit with a logged note** (see Fixing mistakes): skill changes, attribute changes, injuries, equipment changes. The skill checkpoint roll ("D100 above skill earns +1 to +4") and any attribute advancement rates are not built in v1 because checkpoint frequency, high-skill progression and attribute rates are still marked pending in the rules.
- New engine code in `packages/engines`: effective-hours calculation, level-target lookup, eligibility and level-up, with tests against the catalogue numbers. No numbers are typed by hand; they come from the extracted catalogue.

When the rules add checkpoints or attribute advancement, they become new ledger entry types later.

Creation is point-based only: there are no rolled creation rules, so the tray rolls only fill the random-pick conveniences and sheet checks (see Dice tray).

## Dice tray, tied to the wizard

Decisions (Jason, 2026-11-29): use the **standalone dice tray build**, keep it a **modal the player can move around**, and tie it to the wizard so that on whichever step they are on, a roll **fills in that step's field**. The guided creation wizard stays the main flow; edit mode is in addition to it.

**Which build.** `packages/dice-tray` in this repo is the copy of the standalone dice tray (`dice-tray-standalone` @ f89ecc9, with the single real D100 and D20, and the D100/D20 quick-roll buttons that roll exactly one die). The creator uses that package unchanged, and any fix to the standalone tray is re-synced into the package, never forked.

**Movable modal.** The tray opens as a floating window the player can drag around the screen (and, on desktop, keep open beside the wizard) instead of a blocking dialog, with Ctrl+D to toggle. Decided: the tray remembers where the player last left it (stored locally on the device, with a reset-position option, and falling back to a default if the saved spot is off-screen after a window or screen size change). Work needed: a drag handle, remembered position, keep-on-screen limits, no dimming of the wizard behind it, and on phones a fixed bottom sheet instead of free drag. This is a wrapper around the existing tray, not a change to its dice code.

**Tie-in to the wizard.** A small "roll context" layer tells the tray which step and field is active. When the tray has a result, it offers "Use for <field>" (for example "Use for Age"), writes it into that field, and shows what it filled in so it can be undone. The tray never writes anything without a click. Each step declares what, if anything, a roll may fill, so rules are never invented in code.

What a roll can fill, step by step (the creation rules are point-based, so most steps have no rolled rule and I found no random-generation rule in the Blackbox-Protocol notes):

| Step | What the rules use | What a roll could fill without inventing rules |
|---|---|---|
| 1 Setting | Choice | Nothing needed. |
| 2 Occupation | Choice | **Yes (decided):** a "random occupation" button picks from the currently filtered list, using the tray's D100. It is a convenience for choosing among existing entries, not a rule. The player can accept or reroll, and the pick fills the choice but changes no points. |
| 3 Attributes | Point budget (350) | Nothing in the rules. Rolled attributes would be a new rule. |
| 4 Skills | Point pools | Nothing in the rules. |
| 5 Competencies | Setting budget | **Yes (decided):** a "random competency" button picks one among the competencies the character can afford and is eligible for, same convenience as occupation. Cost and budget still follow the normal rules. |
| 6 Equipment | Fixed kits, tier | Nothing. Kits are fixed by the rules. |
| 7 Background | Free text | Name, age and similar need tables the rules don't define. A roll can fill a number the player chose the range for (for example a D100 into an age range the player enters), but no tables exist. |
| 8 Review / sheet | D100 checks (R01 to R06) | Yes: skill and competency checks use the character's own target value, and damage uses the D20 rules. This is the main use of the tray. |

So only the sheet (checks and damage) uses real rules. Steps 2, 5 and 7 can take a roll as "random pick" convenience, and steps 3, 4 and 6 stay roll-free unless Jason adds rolled-creation rules. See open questions.

Other consequences for scope:

- Larger bundle (3D dice engine and assets). Fine offline, but it adds to the installer and APK size, and the Android build must include the dice assets the dice tray APK already ships.
- Rolling from the sheet needs a small bridge from character values to the check calculator in `packages/engines` (target and outcome bands, R01 to R06). The pure functions exist; the creator wires them in.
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
5. Movable dice tray modal, the roll-context layer for the wizard steps, and the check bridge for the sheet.
6. Edit mode: the training ledger engine and UI, GM fixes with logged notes, import and version comparison with GM Command.
7. Windows workflow and release; polish.
8. Android build (v1.1) and phone polish.

Compared with the earlier plan, scope grows by: the sheet-faithful layout and print theme (block 2 and 4), the edit/advancement engine and version handling (block 6), and the dice tray (block 5). Edit mode is the largest and carries the most rules risk.

## Open questions

None. All questions in this plan have been answered:

- Printed sheet is final (2026-11-29).
- Mistakes after play starts are fixed by the GM only, with a logged note.
- The shared campaign file carries era, resource tier and optional rules.
- The dice tray remembers where the player last left it.
- Random occupation and competency picks are offered as a convenience, and creation stays point-based, so there are no rolled creation rules.
- Edit mode v1 is the training ledger only.

Things to watch while building (not questions): the starting-inventories status is now approved (rules PR #17, to merge); PR #5 must be merged first; skill checkpoints and attribute advancement are deferred until the rules define them.
