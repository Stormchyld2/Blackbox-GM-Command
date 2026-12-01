# Character Creator vs the D&D Beyond character builder

Status: comparison, 2026-12-01. The comparison itself changed no code. The same day, the gaps it named were built on this branch (roll buttons on the Play edits tab, quick start from an occupation, prerequisites enforced at creation, condition effects, refreshed docs); the verdicts below are as written before that work, and the notes marked **Update** say what changed.

## How to read this

- **Our side** is read from the repo: `CHARACTER-CREATOR-PLAN.md`, `CREATOR-TEST-CHECKLIST.md`, `OPTIONAL-RULES-PLAN.md`, `ROADMAP.md`, and the code in `packages/creator-ui`, `packages/sheet-ui`, `packages/engines` and the Windows/Android workflows. None of the creator has been playtested or device-tested by Jason yet (the checklist is still unticked), so "built" means "built and unit-tested", not "proven at a table".
- **D&D Beyond side** comes only from pages I could read on 2026-12-01: the D&D Beyond support articles *Builder Sections*, *Can I customize my character in Quickbuilder*, *Miscellaneous Features*; the D&D Beyond posts *Behind the Screen: the new Quickbuilder* (24 Mar 2026), *What Is D&D Beyond?* (Aug 2024) and *How to Create Your First D&D Character* (Oct 2024); and the App Store listing (v2.93). I did not use the product itself (it needs an account and, for most content, purchases), so anything about how it *feels* is unverified. Where I could not find a statement, the table says **not verified**. The support article *Miscellaneous Features* says it is out of date, and the two build-order sources disagree (see below).
- D&D Beyond is a commercial, cloud, multi-book 5th Edition toolset with a large team behind it. We are one offline app for one game. The comparison is useful for UX and feature ideas, not as a like-for-like race.

## What each one is

| | Blackbox Character Creator | D&D Beyond builder |
|---|---|---|
| Form | Windows app (Tauri), also a tab in GM Command; Android APK workflow exists but is unverified on a device | Website plus iOS/iPadOS/macOS/visionOS app (App Store listing); an Android app is not covered by anything I read |
| Rules covered | One system, three eras (Blackbox Protocol, Signal Lost, Dead Zone); 352 occupations, 550 competencies, 145 catalogue items | 5th Edition (2014 and 2024 rules) with many sourcebooks sold separately |
| Model | Offline files, no accounts | Account, cloud, subscriptions and per-book purchases |

## Feature comparison

Verdict key: **Ahead**, **Equal**, **Behind**, **Different** (a deliberate design difference, not a gap), **?** (not verified).

### 1. Guided flow and UX
- **Ours:** 8-step wizard (Setting, Occupation, Attributes, Skills, Competencies, Equipment, Background, Review). Next stays locked until the step is valid, live summary laid out like the printed sheet, any step can be reopened from the step list, later steps recalculate and flag what no longer fits, autosave after every step, random occupation/competency picks.
- **D&D Beyond:** Standard builder with sections Home, Class, Background, Species, Abilities, Equipment, What's Next (support article; the 2024 how-to lists the same steps with Species and Background in the other order, so I do not know the current order). Also a Quick Build (pick species, class, name), a Randomize path and premade characters. A help toggle and a (!) marker flag items needing attention. A new "Quickbuilder" launched March 2026 is described by D&D Beyond itself as a first step, and the post says the older standard builder is the one people use.
- **Verdict: Behind on entry paths, Equal on the core flow.** They offer four ways in (premade, standard, quick, random); we offer one wizard with random picks inside it. Our lock-until-valid gating and visible budgets are at least as clear as what I could read, but I have not used theirs.

### 2. Rules enforcement and validation
- **Ours:** real enforcement from the extracted rules: 350-point attribute total with per-attribute bounds, skill point pools and caps (errors block Next, unspent points only warn), competency cost against the setting budget, CDR, equipment tier rules (constrained omits two, armor stack cap, era filtering, GM-approval flags). Numbers come from a checked extraction pipeline, so the app cannot drift from the rules repo. Prerequisites are shown but **not enforced at creation**.
- **D&D Beyond:** a Prerequisites setting that can be turned off ("best to leave enabled"), Sources and Partnered Content toggles that control which options appear, and a sheet that stays blocked until class, background, species and ability scores are set. I did not find a statement of how deep validation goes.
- **Verdict: Equal in kind, ahead on drift protection, behind on prerequisites.** Their source toggles are a content-management feature we do not need with one system.

### 3. Equipment and loadout
- **Ours:** per-occupation kits for all 352 occupations, resource tier (constrained, ordinary, well-supported), era availability, restricted/rare flags, extras, armor stacking, carried mass vs STR warning, funds and contacts, weapons and armor with GM approval.
- **D&D Beyond:** starting equipment auto-populates from the class (one button), can be skipped and filled by hand, stat-affecting gear such as armor updates the sheet, optional encumbrance and "ignore coin weight" preferences, attunement tracking. User reviews on the App Store report that some item bonuses did not apply; that is anecdotal.
- **Verdict: Ahead on rules-driven kits and era handling, Equal on stat effects, ? on their item database depth** (they sell a very large catalogue; I could not measure it).

### 4. Derived stats
- **Ours:** Health, Stamina, Initiative (floor((DEX+PER)/2)), skill bases, competency bonuses and CDR, load, update live; skill and attribute gains from checkpoints feed back into derived values.
- **D&D Beyond:** automatic totals for ability scores (including background and feats), and gear that changes stats updates the sheet. Quick Build auto-sets proficiencies and languages.
- **Verdict: Equal.**

### 5. In-play tools
- **Dice:** ours is the standalone D100/D20 tray, floating, remembers position, Ctrl+D, "Use for <field>" only after a click; the Review check panel rolls D100 against the character's own value and reports the outcome band. D&D Beyond has integrated 3D dice, roll buttons on the sheet for attacks, checks and saves, a shared Game Log with the party, and themed dice sets. **Behind** on sheet-wide roll buttons and shared roll history; roughly **Equal** on dice quality (ours is a real-physics tray). Ours rolls are not saved.
- **Conditions:** ours is a tick list of conditions on the sheet (a reminder only, nothing changes any number, per `ConditionsPanel`). I found no conditions feature on any D&D Beyond page I read, so **?**. The test checklist still lists conditions as not built, which is out of date: the panel exists.
- **Resolve and campaign rules in play:** Resolve box and optional-rule display exist (see section 8). D&D Beyond: not applicable.
- **Advancement:** ours is the training ledger (hours, credit modes, assessments by GM), skill checkpoint rolls and monthly attribute checkpoints (F10B, rules still marked Proposed), GM fixes with a required logged note, version stamps. D&D Beyond automates level-up (class features, hit point choice, milestone or XP setting, multiclassing). **Different**: their advancement is a button because 5e levels are discrete; ours models real-time training. We **cannot say who is ahead**, but ours has a much stronger audit trail (every fix and roll is logged).

### 6. Sharing, export, print
- **Ours:** `*.blackbox-character.json` export/import with format and version checks, "which copy is newer" prompt on import, print of only the sheet (Print/PDF) in printed-sheet order, hand-off to GM Command Characters.
- **D&D Beyond:** PDF export from the last builder page (one source says export was still coming "later in the beta", so ? on current state), character privacy (public or owner-only), copy and download blank sheet from My Characters. A public share link is **not verified**.
- **Verdict: Equal on print, Behind on share-by-link** (by design: we are offline), **Ahead on file versioning and merge prompts.**

### 7. Campaign integration
- **Ours:** the GM's campaign file carries era, resource tier, per-campaign optional-rule switches, and starting faction standing; players import it once; characters record which campaign built them; the tier is locked for players when the campaign set it. GM mode lets the GM change tier, lift the omission count and approval warnings ("GM build"), start play, run the ledger and make logged fixes. GM Command shows the party and a Characters tab.
- **D&D Beyond:** campaign manager compiles players' sheets, Master Tier DMs can share owned content with the party, and the design post lists "DM in control of which rules a campaign uses" as a goal rather than a finished feature (so ? on how much exists).
- **Verdict: Ahead on rules-level campaign control, Behind on live party view.** Their DM sees player sheets update as they play (cloud); ours is file hand-off.

### 8. Optional rules
- **Ours:** `optionalRuleSwitches` in the campaign file (PR #31) for the rules catalogued in `OPTIONAL-RULES-PLAN.md`, shown on the sheet and print; unknown rules stay text notes, never silently applied. Only rules that affect creation or the sheet change the creator (Resolve box, identity prompts, aging review).
- **D&D Beyond:** per-character preferences (advancement type, hit point type, encumbrance, optional class features, Customize Origin) and source toggles; no campaign-level optional-rule file that I could verify.
- **Verdict: Equal, with a more disciplined design on our side.**

### 9. Content breadth
- **Ours:** one game, all three eras, complete extracted data.
- **D&D Beyond:** the full 5e library (PHB 2014/2024, Tasha's, Xanathar's, Monsters of the Multiverse, DMG and more, each sold at about $30 on the App Store listing), partnered third-party content, a free tier limited to the Basic Rules and six characters.
- **Verdict: Different.** We are not trying to match a commercial library. Their custom/homebrew creation is described only in general terms on the pages I read (**?** for the builder); ours has no homebrew path at all.

### 10. Offline use
- **Ours:** fully offline by rule, enforced by a test that scans for network use; fonts and data bundled.
- **D&D Beyond:** the iOS app advertises offline access to characters and library; the website is online-only as far as I could find (**not verified**).
- **Verdict: Ahead.** This is our deliberate edge, and it fits Signal Lost and Dead Zone play.

### 11. Collaboration and cloud sync
- **Ours:** none (files only). Version stamps and the import comparison are the only sync tools.
- **D&D Beyond:** accounts, cloud characters on every device, shared rolls, party view; a user review from 2024 reports characters becoming inaccessible after a subscription lapsed (anecdotal, may be out of date).
- **Verdict: Behind, by design.** Not a goal.

### 12. Mobile
- **Ours:** single-column, touch-sized layout; APK workflow exists; the Android share sheet and phone behaviour have never been tested on a device, and Jason has said Android waits until Windows is finished.
- **D&D Beyond:** native app with 4.7 stars across about 93K ratings on the App Store listing; Android not verified.
- **Verdict: Behind.** Known and accepted for now.

### 13. Polish and trust
- **Ours:** paper-style look matching the final printed sheet, test suite across engines and UI, unsigned Windows exe (browser warnings), no device testing yet, F10B rules still "Proposed".
- **D&D Beyond:** mature, large user base, but its own newest post admits the builder is mid-rewrite and the Quickbuilder is a first step; I did not evaluate bugs or speed.
- **Verdict: Behind on maturity, not on design intent.** The real gap is simply that nobody has played with ours yet.

## Scorecard

| Area | Verdict |
|---|---|
| Guided flow, core | Equal |
| Entry paths (premade, quick, random) | Behind |
| Rules enforcement | Equal, ahead on drift protection, behind on prerequisites |
| Equipment and loadout | Ahead (rules-driven kits, eras) |
| Derived stats | Equal |
| Dice | Behind (sheet roll buttons, shared log) |
| Conditions | ? (theirs not found; ours is reminder-only) |
| Advancement | Different; ours has the better audit trail |
| Print and export | Equal; ahead on versioning, behind on share links |
| Campaign rules control | Ahead |
| Live party view | Behind |
| Content breadth | Different |
| Offline | Ahead |
| Cloud sync and collaboration | Behind, by design |
| Mobile | Behind, deferred |
| Polish and maturity | Behind |

Net: we are **ahead** where our constraints help (offline, rules fidelity, campaign rules, auditability), **equal** on the core build flow, and **behind** on in-play convenience, live party view, mobile and maturity.

## Update after building (2026-12-01)

- **Roll buttons:** built in the Play edits tab (skills, competencies, attributes, damage). Dice verdict moves from Behind to roughly Equal on sheet roll buttons; a shared roll log for the party is still absent, and GM Command's own Characters tab sheet has no buttons yet.
- **Quick start:** built (even attributes, then Review). It places attributes, personal skill points and the whole competency budget from the occupation's profile (Jason asked for this), so Review shows a complete legal character; SL/DZ secondary-background points are still left to the player.
- **Prerequisites:** now enforced at creation, a warning for a GM build. Rules verdict moves to Equal.
- **Conditions:** rule text shown and Unwell/Ill penalties offered as ticks on rolls; stamina and stress effects still applied at the table.
- **Docs:** checklist, plan and optional-rules status refreshed.

## Biggest gaps worth closing

1. **Real-table testing.** The checklist is unticked. Until a human completes it on Windows, "built" is unproven. This outweighs any new feature.
2. **Roll buttons on the sheet.** D&D Beyond's biggest play-time win is clicking a skill or attack and getting the result. We have a check panel on Review only. Wiring the existing check engine to buttons on the play sheet fits offline and Windows.
3. **Prerequisite enforcement.** Competency prerequisites are shown but not enforced at creation, while D&D Beyond at least offers a setting for it.
4. **Quick start path.** A "build me a ready character from an occupation" shortcut (occupation, suggested attributes and skills, default kit) would answer their Quick Build and premades and would help first-time players.
5. **Conditions that matter.** Conditions are tick boxes with no effect. Showing the F20A effect text beside active conditions, or flagging affected checks, would be a modest step.
6. **Stale docs.** `CREATOR-TEST-CHECKLIST.md` says conditions are not built, and `OPTIONAL-RULES-PLAN.md` says nothing is built, but the code has both. Worth refreshing so the checklist matches the app.

Not gaps worth chasing: cloud sync, accounts, a share link, a content marketplace, and a huge item catalogue. They conflict with our constraints.

## Suggestions for Jason, in priority order

1. Run the test checklist on the Windows exe and report what breaks, before more features.
2. Add roll buttons to the Play sheet for skills, competencies and damage, reusing `packages/engines` checks and the existing tray.
3. Add the "quick start from occupation" path (reuses the occupation suggestions that already exist).
4. Enforce competency prerequisites at creation, with the GM override already used elsewhere.
5. Show F20A condition effects on the sheet.
6. Update the checklist and optional-rules plan to match what is built.
7. Hold cloud/sharing ideas and Android until Windows is done, as already decided.

## Where I could not verify D&D Beyond

- Real build order (support article and how-to disagree).
- Whether the website works offline.
- A public share link for characters.
- Conditions tracking.
- Builder-level homebrew and how much DM rule control exists today.
- Whether PDF export is complete or still rolling out.
- Android availability.
- Anything about speed, bugs and day-to-day feel; I did not use the product.

Sources: D&D Beyond support articles *Builder Sections*, *Can I customize my character in Quickbuilder*, *Miscellaneous Features*; D&D Beyond posts *Behind the Screen: the new Quickbuilder and future* (2135), *What Is D&D Beyond?* (1793), *How to Create Your First D&D Character* (1059); App Store listing id1501810129.
