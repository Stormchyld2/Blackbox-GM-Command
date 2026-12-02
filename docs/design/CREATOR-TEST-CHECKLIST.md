# Character Creator: manual test checklist (Windows)

Tick each box; write down anything that looks wrong and what you clicked. Use the standalone **Blackbox Character Creator** exe first, then repeat the starred items (★) in the **Character Creator tab** of GM Command.

## 0. Setup
- [ ] Download the plain exe from the private draft Release (the browser may call it unsafe; it is unsigned). Run it.
- [ ] Window opens, red emblem, "Blackbox Character Creator", no internet needed (turn Wi-Fi off to be sure).

## 1. Make a character, start to finish
- [ ] **Start a new character.** Step list on the left shows 8 steps; Next is locked until a step is valid.
- [ ] **Dark theme:** the creator uses the same dark Blackbox palette as GM Command (standalone and inside GM Command). Text is readable everywhere, errors are a light red, and the printed sheets keep their own look.
- [ ] **Limits stop:** typing past the limit stops at it: attributes at 350 total and 15 to 80 each, occupational and personal skill points at 100 each (20 personal per skill, 85 total), competency points at the budget (greyed Add buttons and level choices), cash at the starting funds total. GM build is not limited on competencies.
- [ ] **Focus outline:** the field you are typing in has a neutral light outline, not red.
- [ ] **Load stops at 100%:** on Equipment, items that would take the load past 100% of capacity are greyed out (GM mode may go past it), and the line under the list shows the load as a percent with the band and its penalties.
- [ ] **Income and blanks:** page 4 Income starts from the occupation's pay band (Blackbox Protocol only) and is replaced by whatever you type. Empty fields print blank: no "none proposed" prerequisites, no "Conditions: none", no ticked "none" injury.
- [ ] **PDF name:** Print or save as PDF offers "<Character name> - Character Sheet" as the file name ("Character - Character Sheet" with no name).
- [ ] **Pickers list everything:** Occupation shows every occupation of the era (BP 145, SL 86, DZ 121 as in the rules), alphabetically, including Teacher; Competencies and Equipment pickers are no longer cut off after 40 and 30.
- [ ] **Build and Play edits tabs:** Build is the creation view (it is already selected when you open a character). Play edits is greyed out with a note until you press Start play on Review.
- [ ] **1 Setting:** pick Blackbox Protocol. Summary on the right follows.
- [ ] **2 Occupation:** search, pick one. Try the random pick (dice button, Use for occupation, then Undo).
- [ ] **2 Occupation, quick start:** with an occupation chosen, **Quick start with ...** sets all seven attributes to 50 (only if you had not touched them), keeps the occupation's skills, grants and kit, places the 100 personal skill points (occupation skills first up to 10 each, then breadth, never over 20 on a skill or 85 total) and all the competency points on general competencies that fit the occupation with prerequisites met, and opens Review. The Review checklist should show nothing to fix and nothing unspent. Anything you had already set stays. For Signal Lost and Dead Zone the occupational points left for secondary backgrounds are still yours to place.
- [ ] **3 Attributes:** seven attributes (STR CON DEX INT PER WIL PRE). Total must hit exactly 350, each 15 to 80. Health, Stamina and Initiative change live. The summary also shows the D20 initiative modifier, e.g. "(D20 +1)".
- [ ] **3 Attributes, starting age:** type a starting age. 18 to 29: the box says points move into STR, CON or DEX; take 5 from INT into STR: the attributes change by 5, the total stays 350, "Taken: ..." shows, and **Take it back** restores them. 30 to 49 says there is no trade. 50 and over: points move into INT, PER, WIL or PRE. Try the wrong direction, 6 points, or a trade with no age: each is refused and nothing moves. Change the age to another band after trading: an error appears here and on Review. Review and print show "Starting age ..., age trade ...".
- [ ] **4 Skills:** occupation points pre-filled; add personal points. Over a cap shows an error; unspent points only warn. With a starting age of 50 or more, one personal skill may reach 25 (a second one over 20 is refused).
- [ ] **5 Competencies:** grants arrive free (omit one, restore it); add one by search; budget is 10 for BP; CDR shows.
- [ ] **5 Competencies, prerequisites:** pick a competency whose add-list row says "Needs ... first", add it without the prerequisite: a red note names what is missing and Next is locked. Add the prerequisite (or tick GM build on Equipment, GM mode on): the note clears or becomes a warning. A prerequisite counts at level I for targets I and II, II for III, III for IV, IV for V.
- [ ] **6 Equipment:** kit shows; change tier to constrained (omit two items) and well-supported; add a catalogue item; armor stack caps at 3; carried weight vs STR shows a warning only.
- [ ] **6 GM build:** with **GM mode** off the **GM build** box is greyed out. Turn GM mode on, tick it: a constrained kit no longer needs two omissions and restricted or rare items stop warning. The per-item **GM OK** boxes still work.
- [ ] **7 Background:** name and notes. With no campaign file, the faction standing line says standings start at 0.
- [ ] **7 Background, portrait:** pick a silhouette: the frame preview fills. **Import a picture** (PNG, JPG or WebP): it is cropped to the frame and shown. A text file is refused with a message. **Remove** empties the frame. Export, then Import: the portrait returns. The Review and printed sheet show the banner with the logo and "CHARACTER SHEET" on its plate, and the portrait in the metal frame (an empty frame when there is none).
- [ ] **8 Review:** checklist says what is left; the sheet looks like the printed sheet; Initiative shows a "D20 +n" line; Roll a check (pick a skill, Roll D100) gives an outcome band.

## 2. Edit
- [ ] Click any step in the left list; change an attribute; later steps recalculate and flag anything that no longer fits.
- [ ] Close and reopen the app: the character is still there (autosaved), version number went up.

## 3. Advance (play)
- [ ] Review: **Start play with this character**. Creation steps lock; **Play edits** tab opens.
- [ ] Turn on **GM mode**. Training ledger: log hours for a competency, see progress; pass an assessment with a note.
- [ ] Checkpoints: add a skill mark, resolve it (type a D100 and D20, or roll). D100 must be strictly above the skill to succeed; skill never passes 99.
- [ ] Attribute checkpoint: needs 20 hours, evidence, GM approval; a second check in the same month is refused; the same attribute next month is allowed.
- [ ] **Conditions:** tick Sleepless, Unwell, Ill, Weakened (hover shows the rule text). It is a reminder only: no numbers change. Reopen the app: ticks stay. Review and print show "Conditions: ...".
- [ ] GM fix: **Fix a creation choice**, change something, Save needs a note and appears in History.

## 3b. Roll buttons and conditions (Play edits tab)
- [ ] Every skill, competency and attribute has a button showing its current number. One click rolls a D100 in the tray and shows "target N, rolled R: outcome" (R06). Raised attributes and checkpoint gains are in the numbers.
- [ ] Difficulty and Situational change the target. Last 10 results stay listed.
- [ ] Tick **Unwell** or **Ill** in Conditions: the rule text (-10 / -20 on affected tasks) shows under the ticks, and a tick appears among the roll penalties, unticked. Tick it and roll: the target drops by that amount. Set a worst injury of moderate or worse: an Injury penalty tick appears too. Nothing is ever applied without the tick.
- [ ] Weaponed characters: roll an attack, then **Roll damage (D20)** shows HP lost and injury size using the weapon's profile, the attack's degree and the target armor you enter. After a failed attack the damage button is off.
- [ ] Sleepless and Weakened show their rule text only (stamina and stress effects are applied at the table).

## 4. Export, import, print
- [ ] **Export character file** saves a file. **New**, then **Import** that file: character returns (conditions and everything else included); importing a newer/older copy asks which to keep.
- [ ] **Print or save as PDF** on Review: the preview shows only the sheet (no step list, buttons or summary) across pages.
- [ ] **Five-page sheet:** Review shows pages 1 to 5 (Character Sheet, Competencies & Advancement, Equipment & Combat, Finances & Resources, Character Dossier), each with the banner. The page picker on Review limits what shows and prints; pregens and Quick NPCs default to page 1 only. Print preview is Letter size, one page per sheet.
- [ ] **Sheet details (step 7):** the collapsed groups (dossier, languages/relationships/contacts/goals, ammunition/gear/vehicles, finances) fill pages 3 to 5 as you type. Export, then Import: they return.
- [ ] **Starting funds:** Equipment step shows $2,500 total; the total box is editable only in GM mode; page 4 shows total, cash and bank.
- [ ] **Carry and load (page 3):** Base capacity, Athletics bonus (+0/5/10/15/20% at Athletics 40/55/70/85), total capacity, current load, Load class (percent and band name), four band boxes and the penalties line all fill in. Raise STR or Athletics: capacity rises. Weight class is gone (replaced by Load class).
- [ ] **Training tables (page 2):** all five credit modes (1.00x to 2.00x, 2.00x marked GM approval), the effective-hours table for complexity 1 to 7, and Training modifier showing the highest level bonus.
- [ ] **Print fit:** Print preview of all five pages shows exactly five Letter pages, nothing cut off, and every banner title fits on its plate.

## 5. Campaign file, optional rules, standing
- [ ] In GM Command, **Campaign > Overview**: open the **Campaign rules** card. Set Tone to Harrowing, Resolve to Individual pool, Aging review On, Personal identity prompts On. Choosing Lethality Forgiving alone should flip Resolve to Individual pool until you set Resolve yourself.
- [ ] In the same campaign add a faction with a standing toward "The crew", set to **players** visibility and **Verified**, value +3; add a second one set to GM-only.
- [ ] **Save campaign file for players.** In the creator click **Campaign file** and load it. The bar shows campaign name, era and tier; era and tier are pre-set.
- [ ] Start a new character: Background step shows the seven **identity prompts** (answer two) and **Starting faction standing** with only the player-visible Verified one (+3). The GM-only one is absent.
- [ ] Review and print show a **Campaign rules** line listing only non-default switches (Tone, Resolve, Aging review, prompts), the standing line, and your prompt answers.
- [ ] Set every switch back to its default and save the file again: new characters show no Campaign rules line.
- [ ] ★ Open GM Command, **Character Creator** tab: make a character; it appears in the **Characters** tab (with the Campaign rules line) and can be linked to the Party.
- [ ] ★ Export from the standalone creator, import in GM Command Characters.

## 6. Resolve and aging review (needs the campaign file from section 5)
- [ ] Start play on a character built under the file. **Play edits** shows a **Resolve** box at 2 / 3. Earn 1 goes to 3 and stops. Spend 1 until 0, then Spend says there is none. Session start refresh brings 0 up to 2 but leaves 3 at 3. Review and print show "Resolve: n / 3".
- [ ] With the file's Resolve set to **Team Resolve**: no box, just a note.
- [ ] **Aging review** panel (Play edits): try without ticking "aged 50 or older" (refused). Try a note-less entry (refused). Move 5 points from STR to INT with date 2040-01-01 and a note: attributes change by 5, the total is still 350, and History shows an "Aging review" entry. Try a second review dated 2045-01-01 (refused, "10 full in-world years"); 2050-01-01 is accepted.

## 7. Dice
- [ ] Ctrl+D opens the tray; D100 and D20 roll one die each; "Use for" fills the field only after you click it.

## 8. Pregens and Quick NPC
- [ ] **Pregens** button (header): ten characters listed. Load one: it opens the Review step with the full sheet; the checklist shows nothing to fix; **Print or save as PDF** shows the sheet only; **Export character file** then **Import** returns it.
- [ ] A loaded pregen has cash 0, and its contact and access text say the GM confirms them.
- [ ] **Quick NPC** button: search an occupation, click it: a name, one-line hook, attributes and best skills appear. **Reroll** gives a different NPC. **Open sheet** adds it to Characters; **Print** opens the print preview of its sheet.
- [ ] ★ In GM Command, **Add to campaign** puts the NPC on the Campaign NPC roster (name and notes). In the standalone creator that button is absent.

## Known not-built (do not report as bugs)
Android-specific work beyond the existing APK workflow, automatic stamina or stress changes from conditions, shopping with funds, roll buttons inside GM Command's own Characters tab sheet (they are in the creator's Play edits tab and the Character Creator tab), team Resolve tracking (the GM keeps that pool), applying tone, lethality, anomalies, group conflict and the other display-only optional rules (they show on the sheet as campaign context only).
- [ ] Equipment: add gear and watch "left" drop from $2,500; items you cannot afford are disabled; cash cannot exceed what is left; page 4 shows "Spent on added gear".
- [ ] Click Build from Play edits (or while on Build): it opens the first step that still needs attention.
- [ ] Equipment: "Added gear" shows the spend at each item's lowest price against $2,500 (kit free); items you cannot afford are greyed out; the carry line reads like "19 lb 4 oz / 200 lb".
- [ ] Review: "View and edit sheets" opens a full-window viewer: All pages or pages 1-5, previous/next, zoom in/out, Fit width, Print or save all as PDF, Page n only, Close.
- [ ] Viewer, Edit sheets: highlighted boxes on pages 1, 3, 4 and 5 (names, player, concept, affiliation, dossier fields, identity prompts, goals, notes, wounds, net worth and every table cell) save to the character as you type and print after you click Done editing.
- [ ] Occupation step: "Quick start" opens a portrait window (placeholders and Import a picture); Continue goes to Review with the portrait on page 1 and page 5; Back stays on the step.
- [ ] App opens on the Dashboard: with no characters one large "Start a new character" button; with characters, cards (grid or list), All / Player characters / NPCs filters, search, sort, and the Selected character panel (Open, Edit, Duplicate, Export, Delete with a second click to confirm).
- [ ] Left nav: Dashboard, Library (pregens, Quick NPC), Builder, Character Sheet, Notes, Portrait Studio, Settings each open their screen.
- [ ] Last step of the builder: the grey Next is now Save; it opens the file dialog, writes the character file, and returns to the Dashboard. Save stays off while the Review list has items to fix.
- [ ] Portrait Studio (nav, and "Edit in Portrait Studio" in the portrait window): open a picture, zoom, drag, rotate, flip, straighten, brightness, contrast, colour, black and white, reset, "Use as portrait".
- [ ] Random info fill-in (Background step and the sheet viewer): fills only blank names, birth, look and identity prompts; press again to re-roll what it filled; nothing you typed changes; points, gear and money never change.
- [ ] Save (last builder step): the file dialog offers "<Character name>.blackbox-character.json"; after saving, the builder closes to the Start a new character screen with a "Saved" note.
- [ ] Dashboard Edit (and Open editor on the Character Sheet screen) opens the editor: tabs for Sheets (all five pages, boxes accept typing), Attributes, Skills, Competencies, Equipment and funds, Background and portrait. Limits still stop points, gear and funds. Save returns to the Character Sheet screen.
- [ ] Quick NPC, Pregens, portrait window, Portrait Studio and Library are readable in the dark theme (dark panels, light text).
- [ ] Top bar and left nav stay put while the screen beside them scrolls.
- [ ] No dice tray or Dice button in the creator and Ctrl+D does nothing. On Occupation and Competencies a "Roll D100 for ..." bar appears at the bottom left; Roll fills the field, Undo puts it back, Roll again re-rolls. The Review check roll and Play edits rolls still work.
- [ ] Settings: era for new characters, weights (pounds/kilograms) on Equipment and sheet page 3, dashboard cards or list, sheet viewer zoom, saved file name pattern, paper size (print preview shows A4), back up all, restore, delete all (asks twice), campaign remove, reset. Each change takes effect straight away and survives a restart.
