# Optional rules: catalogue and plan

Status: proposal, 2026-12-01. Jason approved tracking the campaign's optional rules (items 1 to 4 below). Refreshed 2026-12-01 from the merged pull requests: the campaign-file switches, the Campaign rules card and sheet/print display went in with PR #31, and the Resolve box and long-campaign aging review with PR #32. This file below is the original plan, so read it with those in mind and check ROADMAP.md and the code for what each switch actually does.

Today the campaign file carries `optionalRules` as free text. Optional rules the app does not know are shown as notes and never applied (CHARACTER-CREATOR-PLAN). This plan keeps that text and adds real on/off switches for the rules that exist in Blackbox-Protocol.

## 1. Every optional rule in the rules repo

Found by reading F28, F28A, F28B and searching all of `docs/rules` for "optional". Status is as the rules say it.

| # | Optional rule | Source | Choice | Status in the rules | Touches creation or the sheet? |
|---|---|---|---|---|---|
| 1 | Complexity preset | F28 | Quick Start, Casual, **Standard (default)**, Advanced, Simulation, Custom | Reference verified; module manifests not written | No. Presentation and detail only, never core arithmetic. |
| 2 | Tone dial | F28B | Grounded, **Tense (default)**, Harrowing | Approved 2026-11-30; numbers need playtest | No number. Shown on the sheet as campaign context only. |
| 3 | Lethality dial | F28B | Forgiving, **Standard (default)**, Unforgiving | Approved 2026-11-30; numbers need playtest | Sets deterioration boxes (4/3/2) and bundles rules 4 and 5. Play state, not creation. |
| 4 | Resolve module | F28A | **Off (default)**, individual pool, Team Resolve | Decision approved; numbers Proposed | **Yes.** Individual pool: 0 to 3, starts at 2 each session; sheet needs a Resolve box. Team Resolve is one party pool, so no per-character box. |
| 5 | Lingering injuries | F13A | **Off (default)**, on (also on at Unforgiving) | Proposed, optional, playtest required | Sheet could list lingering effects; no creation effect. |
| 6 | Less-lethal / no-death variant | F13, F07A 3.1 | Standard, Gentle, No death (table agreement) | Cross-reference only; Gentle and No death still need Jason's approval | No. Shown as campaign context. |
| 7 | Group conflict at scale (forces) | F12C 4 | **Off (default)**, on | Optional, Block 4 decisions approved | No. GM tool only. |
| 8 | Anomalies and optional horror | F25 | **Off (default)**, on | Optional module, reference verified | No. Shown as campaign context. |
| 9 | Long-campaign aging review | F07A 2.3 | **Off (default)**, on | Proposed | **Yes, for older characters.** Every 10 in-world years at age 50+, move up to 5 points between STR/CON/DEX and INT/PER/WIL/PRE, total stays 350. Not a creation rule; it is an edit-mode action. |
| 10 | Personal identity prompts | F07A 1 | Optional, no mechanical effect | Approved as optional prompts | **Yes.** The Background step can offer the seven prompts (Manner, Principles, Bonds, History, Complication, Wants, Relationship to the group). |
| 11 | Circumstance D20 (R04) | R04, F28B tone | **Off (default)**, on | Optional independent die | No. GM tool only. |
| 12 | Quality-risk crafting roll | F21 | Guaranteed Standard (default), optional quality-risk roll | Approved choice | No. |
| 13 | Map-based exploration | F19D | Optional | Optional detail | No. |

Defaults are the approved canon, so a campaign that sets nothing plays the standard game.

Rules 1 to 3 are the Session Zero dials. Rules 4 and 5 are bundled into the lethality dial (Forgiving turns Resolve on, Unforgiving turns lingering injuries on), so the file should store the dial and let the individual switches override it, with the override shown.

## 2. Plan

1. **Catalogue** (this file). Done; Jason picks which rows the app tracks.
2. **Campaign file switches.** Add `optionalRuleSwitches` to the campaign file: a list of `{ id, value }` using stable ids such as `complexity`, `tone`, `lethality`, `resolve`, `lingering-injuries`, `less-lethal`, `group-conflict`, `anomalies`, `aging-review`, `identity-prompts`, `circumstance-d20`, `crafting-quality-risk`, `map-exploration`. Unknown ids are kept as text notes, never applied. The free-text `optionalRules` stays. The file version stays 1 because the field is optional. Rule names and choice labels are extracted from the rules repo through the existing checked pipeline, not typed in.
3. **Show active rules** on the creator's Review sheet, the printed sheet and the Characters tab sheet, as a short "Campaign rules" line listing only what differs from the default.
4. **Apply what changes creation or the sheet:** Resolve box on the sheet (individual pool only), identity prompts on the Background step, and the aging review as an edit-mode action. Everything else stays as display only, because the rules say it has no creation effect.

## 3. Conflict risk with the Campaign tab

Jason is editing the Campaign tab. Step 2 needs a place for the GM to flip the switches. The least risky option is a new self-contained component (a "Campaign rules" card) that the Overview imports in one line, plus `shareFile()` in `apps/gm-command/src/lib/campaign.svelte.ts` (already touched by the starting-standing PR). Jason's Overview edits could conflict in those two spots only. Everything else (file format, creator, sheet, print) is outside the Campaign tab.

## 4. Decisions for Jason

- Which of the 13 rows should have switches? Suggested: rows 1 to 5, 8, 9 and 10 (the Session Zero dials plus the rules that touch the sheet); the rest are GM-table choices that need no switch.
- OK to add one "Campaign rules" card to the Campaign Overview (one-line import), or should the switches live only in a creator-side GM screen until the Campaign tab work is done?
- Gentle and No death mortality (row 6) still need Jason's approval in the rules before the app shows them as choices.
