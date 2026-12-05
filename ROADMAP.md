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
  calculator, search modal (Ctrl+K), notes modal with a rich text editor and
  Save notes to file (Ctrl+M), dice tray modal (Ctrl+D), fullscreen and back,
  status bar with a session timer, settings for accent, text size, shortcuts
  and column layout. All shortcuts need Ctrl.
- Rules coverage report (`docs/RULES-COVERAGE.md`, generated).

## Block 02 — Full GM reference: panels plus ready modals
Design rule (Jason, 2026-11-29): easy to use, but holding what a GM needs for
nearly any situation. What a GM needs **all the time** stays on screen as
panels. **Everything else** sits in modals that are always one click or one key
away, like the dice tray. Every value is still extracted from Blackbox-Protocol
and verified; sections the rules mark provisional carry a "Provisional" tag, and
sections marked not approved are left out.

**App structure (Jason, 2026-11-29)**
- GM Command opens on a normal app view with a **left navigation bar**:
  Campaign, GM Screen, Settings (later: NPCs, Encounters, Library).
- **GM Screen** on the nav opens the GM Screen as its own full-window mode:
  the app nav disappears so the reference columns get the whole width (the
  reference index becomes optional and starts hidden). A clear **Exit GM
  Screen** button in its toolbar returns to the app view. Monitor fullscreen
  (F / Esc) and the dice tray work as before.
- The GM Screen shows the active campaign's name in its toolbar.
- **Era dropdown at the top** (Core, Signal Lost, Dead Zone), in the app view
  and in the GM Screen toolbar. The era drives what every panel, modal and
  search result shows. A campaign sets its default era, and the dropdown can
  change it at any time.
- Each reference section in `packages/rules/src/sources.mjs` is tagged with
  the eras it applies to (shared by default). Where an era has no content of
  its own yet, the screen says so plainly ("Not written for Dead Zone yet,
  showing the shared rules") instead of guessing.

**Era status in the rules today (Blackbox-Protocol @ df580f0)**
- Shared across all eras: D100 checks, combat, damage, injury and recovery
  rates, stress (GM-03 says "same rates across all eras").
- Era-sensitive but not yet split by era in the rules: starting funds (GM-10 is
  a contemporary 2026 US baseline, so Core only), care availability (GM-03),
  travel access and infrastructure (GM-08), SL/DZ unfamiliar methods for NPCs
  (GM-05), market scarcity and accepted tender (GM-10), equipment availability (F17).
- Signal Lost and Dead Zone are approved publication outlines, not rulebooks
  yet, so they have no era-specific GM tables to show. They will appear as the
  rules are written.

**Look of the app view vs the GM Screen**
- The grunge background image (`images/backgrounds`) is used on the main app
  views only (Campaign, home). The GM Screen keeps a plain flat background,
  including behind the top bar, for readability.

**Short campaign builder** (first nav entry; keep it to one screen)
- Campaign name, default era (sets the top-bar dropdown), in-world start date,
  home location, and a one-paragraph premise.
- Optional rules switched on for this campaign, from the F28 optional rules
  list in Blackbox-Protocol (for example F25 anomalies and horror), shown as
  checkboxes with their source.
- Player characters: name, player, occupation and a notes line (full
  character sheets come later with the character builder).
- Sessions: a list with number, real date, title and a short recap; the
  current session's notes are the GM Screen's Notes tab.
- Several campaigns, one active. Saved on the device, with export and import
  of a campaign file for backup.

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
| Combat extras | Ctrl+1 | F12 | Grappling and restraint, chases, reloading and ammunition, rapid fire |
| NPCs | Ctrl+2 | GM-05 | Fast NPC preparation, tier reference, archetype index, derived stats, NPC card |
| Investigation | Ctrl+3 | GM-06, F15 | Running an investigation, clue routing, evidence card |
| Social | Ctrl+4 | GM-07, F16 | Adjudicating social scenes, qualitative attitude, what to keep distinct |
| Travel & exertion | Ctrl+5 | GM-08, F19 | Travel resolution, route worksheet |
| Survival & resources | Ctrl+6 | GM-09, F20 | Approved daily baseline and resource ledger (provisional deprivation worksheet left out) |
| Economy | Ctrl+7 | GM-10, F18 | Starting funds, monthly accounting, scarcity and access, Means alternative |
| Dice tray | Ctrl+D | dice-tray | Unchanged |
| Search | Ctrl+K | all references | Search everything, jump to the result |

**Finding things fast**
- **Search modal** (Ctrl+K, plus a toolbar button; built in Block 01, it will
  also reach the new modals and the full rules text): opens over the screen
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


## Settings, status bar (Block 01 follow-up)
- Settings is one global dialog in tabs (Appearance, GM Screen, Keyboard, About) using one stored set of values; the main program will mount the same dialog.
- Jump highlight lasts 3 s by default, with 5, 8 and 10 s options.
- Status bar (session timer, clock) shows below the GM Screen when not fullscreen.


## Block 02 status (built 2026-11-29)
- Done: left nav (Campaign, GM Screen, Settings), GM Screen as a full-window mode with an Exit button, global era dropdown, one-screen campaign builder (local save, JSON export/import), background texture on main views only.
- Done: reference modals GM-05 to GM-10 (Ctrl+2 to Ctrl+7, "Quick reference" menu), pin as column / unpin, Ctrl+K search across all of them. Blank printable forms inside those aids stay for Block 03.
- Not yet: Combat extras (Ctrl+1; needs a source GM aid), saved layouts, light "paper" theme, full-rules browser, Tauri-specific file dialogs for export/import and notes.
- Offline: enforced by tests (see GUARDRAILS.md rule 8).
- Catalyst was reviewed for the shell and nav. Its sidebar is a manuscript outline tree, so nothing was copied; only the idea of a persistent left nav was used.


## Digital character sheet (first slice built)
**Built:** a Characters item in the left nav with a list and a sheet: name, player, occupation, concept; the seven attributes (start 30, 15–80, total exactly 350); derived stats with the published formulas; the 30 skills with base, occupational and personal points and the creation caps; live legality checks; notes; print view. Creation limits and the skill-to-attribute table are extracted from Blackbox-Protocol (F07 reconciliation and DESIGN-NOTES) through the `data` group in `packages/rules/src/sources.mjs`; derived formulas are cross-checked against GM-05 and the F07 fixtures.
**Second slice built:** occupation picker over all 352 entries (extracted from notes/OCCUPATION-PACKAGES.md: setting, family and the suggested primary allocation, checked against the F07 budgets BP 100, SL 80, DZ 60); current Health, Stamina, Stress (with its GM-04 band) and worst injury, clamped and never restored on recalculation (F07.7); "Add to Party at a glance" and a link so the encounter tracker uses the sheet's DEX, PER and Initiative.
**Third slice built:** the 550-competency catalogue (extracted from notes/SKILL-NOTES.md) and each occupation's qualified baseline grants; a competency picker with levels I to V, personal cost c × [M(L) − M(O)] against the setting budget (BP 10, SL 15, DZ 20), CDR, the level bonus B(L), duplicate grants merged to the highest level, and grants you can omit when there is no documented history.
**Fourth slice built:** equipment and resources from the written rules. The 145-item catalogue (notes/EQUIPMENT-CATALOGUE.md) and a proposed kit for each of the 352 occupations (notes/STARTING-INVENTORIES.json) are extracted and cross-checked (the weight and price totals recomputed from the catalogue equal the totals in the kits file for all 352 kits). The sheet shows the resource tier (constrained: leave out exactly two items; ordinary; well-supported: plus extras), per-item mass, price band and availability in the character's setting, GM-approval ticks for restricted or rare gear, shared-access candidates, extra catalogue items, the F17 load check against STR (a warning, never a limit), $2,500 starting funds split between cash and bank (Blackbox Protocol only), a contact, an access record and personal effects. The kits file was approved by Jason on 2026-11-29 (rules PR 17); the sheet shows the status line from the rules.
**Fifth slice built:** weapons and armor. The catalogue's harm profiles (generic weapons, tools usable as improvised weapons) and armor values are parsed from the item notes, and the 16 knives come from the Blackgate tables with the owner-approved Close Combat profiles (15 Moderate and 3 High counting EQ-049 and EQ-050, checked against the source's own validation record). The sheet shows each carried weapon's profile and the HP lost per standard hit (one D20, profile adjustment, armor once), weapons need GM approval, and armor pieces and the single 0 to 3 armor value are recorded. **Armor stacking:** Jason ruled (rules PR 18, provisional) that worn pieces add together, capped at 3, subtracted once per hit; the sheet shows the stacked range of the worn pieces and warns when the armor value is outside it, and a test fails if the rules sentence changes. The 24 firearm models (FW-001 to FW-024) have no approved combat statistics, so firearms use the generic handgun and long gun categories.
**Not yet:** secondary background pickers, prerequisite closure checks (the prerequisite text is shown, not enforced), specializations, era-transition deficits, ammunition tracking, and a mockup-styled screen layout. The skill-to-attribute mapping is marked a working recommendation in the rules.

Original proposal:
Mockups: `images/mockups/Blackbox Protocol Character Sheet.png` (printable) and `BLACKBOX OS Character Dashboard.png` (screen).
- **Canon conflict to resolve first.** Both mockups show five attributes (PHY, AGI, INT, PER, WIL), plus Defense, Resistance, Stability Threshold and an "Experience (CDR)" advancement bar. Blackbox-Protocol F07 has **seven** attributes (STR, CON, DEX, INT, PER, WIL, PRE, total 350, each 15–80) and derived Health, Stamina, Resilience, Initiative, Movement index, Carry and Recovery. The sheet must follow the rules repo, so I'd use the mockups for **layout and look only** and take every field and formula from F07 to F10 through the same extract pipeline. Please confirm whether the mockup's five-attribute model is an older idea or a rules change to make in Blackbox-Protocol.
- **Where it lives:** a "Characters" item in the left nav (list, then the sheet), kept separate from the campaign screens. A campaign's PCs link to sheets by id.
- **Build:** screen view like the dashboard (editable, auto-calculated derived values from `packages/engines`, skills from F09, equipment and carry weight) and a print view matching the printable sheet (PDF through the print dialog, offline).
- **Reuse:** Catalyst-Character-Builder for creation steps, once audited for licence, offline behaviour and rules match (guardrail 16). Nothing is copied before that audit.
- **Then:** the GM Screen's "Party at a glance" reads HP, stress and injury from the sheets.

## Campaign tools status (2026-11-29)
Tier 1 and 2 are built (see docs/design/CAMPAIGN-PLAN.md): the Campaign tab holds everything, the GM Screen reaches it through modals (Ctrl+Shift keys), pinned columns and Ctrl+K. Faction standing follows the merged numeric rule. The Encounter tracker follows F11 4.1 to 4.4 (D20 initiative, surprise, delay and ready, joiners). Not yet: character sheets (build from the 7-attribute rules, mockups for look only), handout images, player views.

## Blackbox Character Creator

**Block 1 built (2026-11-30):** the character sheet view and its local store moved from GM Command into the new `packages/sheet-ui` package (`CharacterSheet`, `createCharacterStore`, `PartyLink`), so the creator app can use them without importing from `apps/gm-command`. GM Command keeps a thin `CharactersView` that supplies its storage key and its campaign as the party link. No behaviour change: all existing tests pass unchanged, and the offline guard now scans the package too. See `docs/design/CHARACTER-CREATOR-PLAN.md` for the remaining blocks.

**Block 2 built (2026-11-30):** the `apps/blackbox-character-creator` app: paper-style theme (same token names as the shared tokens, light values, red logo), a wizard framework with a step list that can open any step, Back and Next with Next locked until the step is valid, a live summary laid out like the printed sheet, steps 1 to 3 (setting, occupation with search and family filter, the seven attributes with live derived Health, Stamina and Initiative), autosave to local storage, and a version counter plus save time on every character (`version`, `updatedAt` in `packages/sheet-ui`) so copies can be compared later. Steps 4 to 8 show "not built yet" and never block. Rules data re-synced to Blackbox-Protocol fe82737. Not yet: skills and competencies steps (block 3), equipment, background, review and print (block 4), dice tray (block 5), edit mode (block 6), Windows workflow (block 7), Android (block 8).

**Block 3 built (2026-11-30):** the creator's skills step (occupational and personal points against the pools, the occupation's suggested allocation filled in, per-skill totals) and competencies step (occupation grants with omit and restore, add from the 550 by search, levels I to V, cost against the setting budget, CDR and slots), with Next locked on errors only (unspent points are warnings) and the live summary extended with skill and competency totals.

**Block 4 built (2026-11-30):** the equipment step (resource tier, the occupation's kit with leave-out for constrained, GM-approval ticks, extras, load warning, funds, contact, weapons and armor with stacked armor), the background step, and the review step: a checklist of everything incomplete or over budget across all steps, an export file (`*.blackbox-character.json`, format and version stamped), and Print or save as PDF of the on-screen sheet in printed-sheet order. All eight wizard steps are now built. Not yet: the GM campaign file that sets the resource tier, GM Command's import of the exported file, the dice tray (block 5), edit mode (block 6), Windows workflow (block 7), Android (block 8).

**Block 5 built (2026-11-30):** the dice tray in the creator. The unchanged standalone tray floats beside the wizard (no scrim, nothing dims; it remembers where it was left; Ctrl+D toggles, a bare D does nothing). A roll-context layer lets the active step declare what one D100 may fill: random occupation (from the listed occupations) and random competency (one the character can afford at level I); attributes, skills and equipment offer no roll because the rules are point-based. The player must click "Use for <field>", and can undo. The review step has a check panel that rolls a D100 against the character's own skill (plus the highest competency bonus, difficulty and situational modifiers) and reports the R06 outcome. Rolls are not saved in the character file. Phone bottom-sheet behaviour waits for the Android block.

**Block 6 built (2026-11-30):** edit mode and the training ledger.
- **Rules:** the training hours table (7 complexities × levels I to V) and the credit modes (1.00, 1.25, 1.50, 1.75, 2.00×) are extracted from SKILL-NOTES.md through the checked pipeline; `packages/engines/src/training.ts` cross-checks the table against the approved formula and throws on load if it changes. Supporting prerequisites in the catalogue are parsed, and the engine refuses to load if one is not understood.
- **Training ledger:** entries record date, source, competency, actual hours, mode, evidence and approver; effective hours = actual × mode, no stacking; 2.00× needs advance GM approval; one day never holds more than 24 actual hours across projects. Progress is per target level and makes a character eligible to attempt assessment, never proficient.
- **Assessment (GM mode):** a pass needs a note and raises the level only when the level is next in order, the hours are met and prerequisites are at I/I/II/III/IV by target level, or the GM overrides with a logged note. A failure keeps all hours. Earned levels sit on top of creation levels (`advanced`), so the creation budget check is not disturbed; CDR comes from the level reached.
- **Play and fixes:** Start play (confirmed on Review) locks creation choices; the Play edits tab holds the ledger, projects and history. Only the GM (a toggle, no accounts) can open a fix, which needs a note and records what changed; Cancel restores the character.
- **Import and versions:** both apps import the character file; if the character is already there, the person chooses to keep this device's copy, use the imported one, or keep both (never replaced silently). GM Command's Characters tab now has the import button.
- **Not built (rules still pending):** skill checkpoint rolls and attribute advancement rates; everything else after play starts is a GM hand edit with a logged note.

**Block 7 built (2026-11-30):** the Windows build for the Blackbox Character Creator. `apps/blackbox-character-creator/src-tauri` (Tauri 2, same stack as GM Command, offline content security policy, a window that works down to phone-like widths) and `.github/workflows/character-creator-windows.yml` (same pattern as GM Command: check, test, `tauri build`, upload the portable exe and the NSIS and MSI installers as artifacts, and a plain exe plus SHA-256 on a private draft release). CI also builds the creator in the web build. Unsigned, so Windows and browsers may warn until there is a signing certificate. The Linux sandbox here cannot compile Tauri (no GTK), so the first Windows run on GitHub is the real check. Not yet: Android (block 8).

**Block 8 built (2026-11-30):** the Android side of the Character Creator.
- **Phone layout:** at 700 px and narrower, controls are at least 44 px high, wide tables (skills, competencies, kit, weapons, training ledger) stack as labelled cards (the labels come from the header row, so the content is the same), the step list scrolls sideways, Back and Next stay fixed at the bottom, the live summary collapses, and the dice tray becomes a fixed bottom sheet instead of a floating window (the roll offer sits above it).
- **Sharing:** Export uses the system share sheet where the webview offers it (so a player can send the file to the GM), and falls back to a download.
- **Build:** `.github/workflows/character-creator-android.yml` builds an arm64 APK with Tauri 2 mobile, signs it with the release keystore when the ANDROID_KEYSTORE_BASE64, ANDROID_KEYSTORE_PASSWORD and ANDROID_KEY_ALIAS secrets exist, otherwise with a throwaway key so it installs by sideloading (an older build must be uninstalled first), and puts it on a private draft release with its SHA-256.
- **Unverified here:** the sandbox cannot build Tauri or run an emulator, so the first GitHub run of the Android workflow is the real test of the build, and the share sheet inside the Android webview needs a check on a real phone (it falls back to a download if the webview does not offer sharing). Expect to iterate on the workflow after its first run.

**Block 9 built (2026-11-30):** the Character Creator as a tab in GM Command, as Jason ruled, with the standalone Windows and Android apps kept unchanged in behaviour. The wizard, steps, training ledger, GM fixes, import and paper theme moved from `apps/blackbox-character-creator` into the new `packages/creator-ui` package (`Creator` component); both the standalone app and the GM Command tab render it. The tab saves into GM Command's own character store, so a character made there appears in the Characters tab. It starts in GM mode (can be turned off), uses GM Command's dice tray and Ctrl+D (the creator adds only its "Use for <field>" roll offer, so there is one tray), and the paper theme is scoped to the creator so GM Command's calm palette is untouched. Print: Print on the Review step prints only the character sheet, in the tab and in the standalone apps (`lib/print.ts` marks everything off the path to the sheet as hidden for the print, frees the path from scrolling and fixed heights, and restores the page after). The creator now imports its own paper theme, so the tab looks right without the host importing it. Not yet: the GM campaign file that sets the resource tier is still unbuilt.

**Faction standing meter built (2026-11-30):** `StandingMeter` shows each standing on the full −10 to +10 scale as five band segments (widths and labels from the verified F16 band table through the engines), a mid-line at 0 and a marker at the current value, with `role="meter"` and a spoken value such as "+3, Receptive". It sits beside each audience's number in the Factions section (Campaign tab and GM Screen modal) and as a small copy in each faction's summary line. The meter only displays: the value still moves only through a recorded, evidenced, GM-adjudicated event (±1/±2/±3, clamped), as before. Not yet: no faction-to-faction view (the rules allow it, GM-only unless observable; today it is a free-text audience).

**Faction-to-faction standing built (2026-11-30):** a standing's audience can now be another faction (F23 "Faction-to-faction standing"): same −10 to +10 scale, bands and event rules; it points one way (A toward B), is GM-only by default (the rules say GM-only unless observable) and a faction cannot hold one toward itself. The audience name follows the other faction's name when it is renamed; removing that faction keeps the name but unlinks it, and the value and event log are untouched. The Factions section gets a "Faction relations" table (row toward column, GM marker, a dash for none recorded). Older saved campaigns load unchanged. Not yet: no player-facing view exists yet, so public vs GM-only only matters once player views are built.

**Handout images built (2026-11-30):** a handout can hold up to 12 images (PNG, JPEG, WebP or GIF, up to 8 MB each; no SVG, which can carry script). Add with a file picker or by dropping files on the handout; thumbnails show in the Campaign tab and the GM Screen handouts modal, a click opens the image large, and each can be removed. Images are too big for the campaign's local-storage record, so they are kept as blobs in the browser's IndexedDB on this device (memory only if the browser blocks it) and the handout lists their ids; removing a handout removes its images. A campaign export now embeds the images it uses (base64), and Import restores them and says how many, so the campaign file stays the whole campaign (it gets larger with images). Older files with no images load as before. Not yet: no player view or second-screen "show this image" exists, so "Revealed to players" is still only a record; images are not resized on import; an import does not delete images left from the campaign it replaced.

**GM campaign file built (2026-11-30):** the small file the GM shares with players, carrying only what the rules define: the era, the resource tier (F07.8: constrained, ordinary, well-supported; ordinary is the occupation's kit) and the campaign's optional rules as text. GM Command: the Campaign Overview gets a Resource tier selector and "Save campaign file for players"; each campaign now has a stable id (older campaigns get one and ordinary tier on load). The file is versioned (`blackbox-campaign-file`, version 1), refuses other files and newer versions with a readable reason, and refuses an older file from the same campaign than the one already imported. Creator: players import it once ("Campaign file" in the header, remembered on the device, removable). New characters take its era (setting pre-set) and tier and record which campaign they were built under (`tierSource`, `campaignId`, `campaignName`, saved in the character file). Equipment step: the tier is locked for players when the campaign set it and the GM can change it in GM mode (the step says who set it and notes a GM change); a character made without the file is offered the campaign's tier, never changed silently; with no file the player picks and the step says so. Optional rules are shown as notes on the Setting and Review steps and never applied. In GM Command's Character Creator tab the GM's own campaign is the file, with no import and live edits. Not built (not defined by the rules): the plan's "GM build" flag for gear beyond the tier, and anything else beyond era, tier and optional rules.

**Skill checkpoint rolls and attribute advancement built (2026-12-01, F10B, Proposed):** the Play panel of the creator gets a Checkpoints section. Skill marks come from a scenario (with stakes or feedback) or from logged practice (every completed 40 active hours of nonroutine practice is a mark, the remainder carries). Marks resolve oldest first against the value the previous one left: D100 strictly above the skill's current value succeeds, then a D20 gives +1 to +4 (1-5, 6-10, 11-15, 16-20), cap 99, no modifiers; a failure spends the mark. Dice can be typed from the table or rolled for you; a missing D20 leaves the mark pending and nothing is invented. The attribute checkpoint is one per character per in-world month (30 days apart), needs 20 active hours, an evidence note and a GM approval (the field is only open in GM mode); D100 strictly above the attribute gives +1 (ceiling 100) and a failure uses the month. Gains appear on the sheet, the printed sheet (a Play column), the summary and the check panel; skill bases and derived statistics follow the raised attribute. Both logs keep every roll. The rules text is extracted from F10B with the other rules, and the engine tests enumerate the F10 expected gains and the F10B pace table. Jason ruled on 2026-12-01 (rules PR 32): the order is skills first, then attribute, then recalculation, with no table option to reverse it; the 20-hour floor stays; and there is no bar on the same attribute in consecutive months. The app already behaves that way, so there is nothing left to build for these. GM Command's Characters tab sheet still shows creation attributes. Not playtested.

**Creator gaps from the D&D Beyond comparison built (2026-12-01):** (1) Roll buttons on the Play edits tab: one button per skill, competency (its skill plus the competency bonus, highest only) and attribute (raw capacity), using the character's current numbers including checkpoint gains, with difficulty and situational modifiers, the R06 outcome, the last ten results, and a D20 damage roll for a weapon after a successful attack (profile, degree and target armor, F12). (2) Quick start from an occupation on the Occupation step: every attribute to 50 (an even spread of the 350, only if still untouched), then Review; personal skill points and competency points stay unspent for the player. Update, same day (Jason: yes, place them): quick start now also places the unspent personal skill points (the occupation's skills first, up to 10 each, then breadth in skills its competencies use, per-skill maximum and creation cap respected) and the whole competency budget on general competencies that fit the occupation, level I, prerequisites met, found by a small search that hits the budget exactly (`packages/engines/src/quickstart.ts`; a test runs every occupation in every setting). It fills only what is unspent and never changes what the player set. For Signal Lost and Dead Zone the occupational points left for secondary backgrounds are not placed. (3) Competency prerequisites are enforced at creation: raising a competency beyond its occupation grant needs each prerequisite at level I, I, II, III, IV for targets I to V (grants count, omitted grants do not); an error that locks Next, or a warning on a GM build. (4) Conditions show their rule text, and Unwell (-10) and Ill (-20) are offered as ticks on the roll buttons (read from the rule text; never applied automatically, along with an injury penalty tick). (5) Test checklist, creator plan and optional-rules plan refreshed. Not playtested. Not done: roll buttons in GM Command's own Characters tab sheet; automatic stamina and stress effects from conditions.

## v1 additions (2026-12-02)
- Reference modals for GM-11 to GM-18 (Random tables Ctrl+9, Rewards, Handouts & props with the full Zero Day handout texts and blank templates, First session, Resolution desk, Session zero, Optional circumstances, Campaign creation) and the new GM-02 sections in the Combat column. All extracted word for word from Blackbox-Protocol.
- Live stress tracking on Party at a glance (GM-04 section 6): WIL and CON give P, the three thresholds and the current band; "Apply stress event" turns intensity plus WIL outcome into Stress (F14, never above 100) and writes a log line. Recovery buttons (quiet hour, eight-hour sleep, supportive interaction) read their amounts from the verified GM-04 recovery table.
- Market tracker (GM-10 local market card): a Campaign section (Ctrl+Shift+X on the GM Screen) with one record per market listing and the verified scarcity guidance.

## Inventory engine — approved continuation (2026-12-05)
See [Inventory stock and alerts](docs/INVENTORY-STOCK-AND-ALERTS.md) for the approved Blocks 6A–6D (initial stock, GM overrides, weekly restocking, shortage/outage reporting), Block 7 platform integration and Block 8 acceptance gates. Finish Block 5 before these implementation blocks. This is a planned scope update, not completed implementation.
