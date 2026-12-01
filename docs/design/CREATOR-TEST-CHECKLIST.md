# Character Creator: manual test checklist (Windows)

One page. Tick each box; write down anything that looks wrong and what you clicked. Use the standalone **Blackbox Character Creator** exe first, then repeat the starred items (★) in the **Character Creator tab** of GM Command.

## 0. Setup
- [ ] Download the plain exe from the private draft Release (the browser may call it unsafe; it is unsigned). Run it.
- [ ] Window opens, red emblem, "Blackbox Character Creator", no internet needed (turn Wi-Fi off to be sure).

## 1. Make a character, start to finish
- [ ] **Start a new character.** Step list on the left shows 8 steps; Next is locked until a step is valid.
- [ ] **1 Setting:** pick Blackbox Protocol. Summary on the right follows.
- [ ] **2 Occupation:** search, pick one. Try the random pick (dice button, Use for occupation, then Undo).
- [ ] **3 Attributes:** seven attributes (STR CON DEX INT PER WIL PRE). Total must hit exactly 350, each 15 to 80. Check Health, Stamina and Initiative change live (Initiative = floor((DEX+PER)/2)).
- [ ] **4 Skills:** occupation points pre-filled; add personal points. Over a cap shows an error; unspent points only warn.
- [ ] **5 Competencies:** grants arrive free (omit one, restore it); add one by search; budget is 10 for BP; CDR shows.
- [ ] **6 Equipment:** (GM mode on: tick **GM build**; Next unlocks on a constrained kit without omissions, the sheet shows a GM build line, and it prints.)
- [ ] **6 Equipment:** kit shows; change tier to constrained (omit two items) and well-supported; add a catalogue item; armor stack caps at 3; carried weight vs STR shows a warning only.
- [ ] **7 Background:** name and notes. Faction standing is not set here (by design).
- [ ] **8 Review:** checklist says what is left; the sheet looks like the printed sheet; Roll a check (pick a skill, Roll D100) gives an outcome band.

## 2. Edit
- [ ] Click any step in the left list; change an attribute; later steps recalculate and flag anything that no longer fits.
- [ ] Close and reopen the app: the character is still there (autosaved), version number went up.

## 3. Advance (play)
- [ ] Review: **Start play with this character**. Creation steps lock; **Play edits** tab opens.
- [ ] Turn on **GM mode**. Training ledger: log hours for a competency, see progress; pass an assessment with a note.
- [ ] Checkpoints: add a skill mark, resolve it (type a D100 and D20, or roll). D100 must be strictly above the skill to succeed; skill never passes 99.
- [ ] Attribute checkpoint: needs 20 hours, evidence, GM approval; a second check in the same month is refused; the same attribute next month is allowed.
- [ ] GM fix: **Fix a creation choice**, change something, Save needs a note and appears in History.

## 4. Export, import, print
- [ ] **Export character file** saves a file. **New**, then **Import** that file: character returns; importing a newer/older copy asks which to keep.
- [ ] **Print or save as PDF** on Review: the preview shows only the sheet (no step list, buttons or summary) across pages.

## 5. Campaign file and GM Command
- [ ] In GM Command, export the campaign file; in the creator click **Campaign file** and load it. The bar shows campaign name, era and tier; era and tier are pre-set on the setting and equipment steps.
- [ ] ★ Open GM Command, **Character Creator** tab: make a character; it appears in the **Characters** tab and can be linked to the Party.
- [ ] ★ Export from the standalone creator, import in GM Command Characters.
- [ ] Dice: Ctrl+D opens the tray; D100 and D20 roll one die each; "Use for" fills the field only after you click it.

## 8. Pregens and Quick NPC
- [ ] **Pregens** button (header): ten characters listed. Load one: it opens the Review step with the full sheet; the checklist shows nothing to fix; **Print or save as PDF** shows the sheet only; **Export character file** then **Import** returns it.
- [ ] A loaded pregen has cash 0, and its contact and access text say the GM confirms them.
- [ ] **Quick NPC** button: search an occupation, click it: a name, one-line hook, attributes and best skills appear. **Reroll** gives a different NPC. **Open sheet** adds it to Characters; **Print** opens the print preview of its sheet.
- [ ] ★ In GM Command, **Add to campaign** puts the NPC on the Campaign NPC roster (name and notes). In the standalone creator that button is absent.

## Known not-built (do not report as bugs)
Android-specific work beyond the existing APK workflow, faction standing at creation, Sleepless/condition tracking, shopping with funds.
