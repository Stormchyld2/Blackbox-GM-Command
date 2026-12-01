# Character Creator: manual test checklist (Windows)

Tick each box; write down anything that looks wrong and what you clicked. Use the standalone **Blackbox Character Creator** exe first, then repeat the starred items (★) in the **Character Creator tab** of GM Command.

## 0. Setup
- [ ] Download the plain exe from the private draft Release (the browser may call it unsafe; it is unsigned). Run it.
- [ ] Window opens, red emblem, "Blackbox Character Creator", no internet needed (turn Wi-Fi off to be sure).

## 1. Make a character, start to finish
- [ ] **Start a new character.** Step list on the left shows 8 steps; Next is locked until a step is valid.
- [ ] **1 Setting:** pick Blackbox Protocol. Summary on the right follows.
- [ ] **2 Occupation:** search, pick one. Try the random pick (dice button, Use for occupation, then Undo).
- [ ] **3 Attributes:** seven attributes (STR CON DEX INT PER WIL PRE). Total must hit exactly 350, each 15 to 80. Health, Stamina and Initiative change live. The summary also shows the D20 initiative modifier, e.g. "(D20 +1)".
- [ ] **4 Skills:** occupation points pre-filled; add personal points. Over a cap shows an error; unspent points only warn.
- [ ] **5 Competencies:** grants arrive free (omit one, restore it); add one by search; budget is 10 for BP; CDR shows.
- [ ] **6 Equipment:** kit shows; change tier to constrained (omit two items) and well-supported; add a catalogue item; armor stack caps at 3; carried weight vs STR shows a warning only.
- [ ] **6 GM build:** with **GM mode** off the **GM build** box is greyed out. Turn GM mode on, tick it: a constrained kit no longer needs two omissions and restricted or rare items stop warning. The per-item **GM OK** boxes still work.
- [ ] **7 Background:** name and notes. With no campaign file, the faction standing line says standings start at 0.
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

## 4. Export, import, print
- [ ] **Export character file** saves a file. **New**, then **Import** that file: character returns (conditions and everything else included); importing a newer/older copy asks which to keep.
- [ ] **Print or save as PDF** on Review: the preview shows only the sheet (no step list, buttons or summary) across pages.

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

## Known not-built (do not report as bugs)
Android-specific work beyond the existing APK workflow, shopping with funds, pregens (waiting on your approval of the six), team Resolve tracking (the GM keeps that pool), applying tone, lethality, anomalies, group conflict and the other display-only optional rules (they show on the sheet as campaign context only).
