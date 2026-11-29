# Campaign tools (Tiers 1 and 2)

**Status 2026-11-29: built** (PR in review). Sections below describe what shipped; differences from the first proposal are in "As built".

Jason approved the scope as Tiers 1 and 2. Character sheets are separate (see
ROADMAP.md, "Digital character sheet").

## One record, one home, modals as windows into it
Everything lives in full in the main program's **Campaign** tab, which gets sections (Overview, Sessions, Party, NPCs, Locations, Clues, and for Tier 2 Threads, Factions, Calendar, Handouts, Encounters). The GM Screen has no copy of any of it. Its modals are compact windows onto the *same* record, so a GM can look something up or tick something off mid-session without leaving the screen. They can be pinned as columns like the reference modals and are found by Ctrl+K. An edit in either place shows in the other at once. Full editing, bulk entry and cross-linking happen in the Campaign tab; the modals favour quick view, quick add and quick toggles.

## Tiers
**Tier 1:** Overview and next-session prep (a checklist), Session log, Player characters at a glance (condition, stress, injury), NPC roster, Locations, Clues and evidence.
**Tier 2:** Open threads and secrets (GM-only vs player-known), Factions, Calendar and timeline, Handouts (revealable), Encounter builder.

## Data model (version 1 of the file, one JSON document)
- `overview`: name, era, dates, premise, optional rules, `prep[]` (text, done).
- `sessions[]`: number, title, date, summary, loose ends (links to threads).
- `pcs[]`: name, player, notes, plus a GM-entered snapshot: HP current/max, stress 0–100, injury severity. The injury and stress bands come from the verified GM-03/GM-04 tables through `packages/engines`. Later the snapshot is read from the character sheet.
- `npcs[]`: archetype (NPC-01 to NPC-12, from the verified GM-05 data), tier (Novice/Competent/Expert), derived stats **calculated** by the engines (never typed), attitude (Hostile, Wary, Neutral, Receptive, Supportive from GM-07), location, faction, notes, `gmOnly`.
- `locations[]`: name, parent, description, NPCs present.
- `clues[]`: the GM-06 evidence card (source, observed/discovered time, observation/inference/rumor/verified, reliability, links, visible to players or GM only) and `conclusions[]` with their routes. A conclusion with fewer than two independent routes is flagged, as GM-06 requires.
- `threads[]`: text, status, `visibility: gm | players`.
- `factions[]`: name, goal, attitude toward the party (the same five levels), optional clocks, notes.
- `calendar`: current in-world date, day counter, `events[]` (date, text, hidden or known).
- `handouts[]`: title, body, optional image, `revealed` and when.
- `encounters[]`: participants (PCs and NPCs), initiative and HP from the engines, damage logged from the D20 roll in the dice tray (F12), notes.

Each record has an id and a `visibility`. GM-only is a property of the record, filtered on the GM host when player views arrive later (F31, F33). It is never "hidden in the browser".

## Canon checks (what I will not invent)
- **Faction "standing meter":** F23 has no numeric standing scale (goals and attitudes in Standard, clocks in Advanced). I propose the five-level qualitative attitude from GM-07 plus optional clocks. Jason to confirm. A numeric meter would be a new rule to add to Blackbox-Protocol first.
- **Calendar:** F02/F11 own time and F24 owns scheduled events. The calendar only records the GM's date and events. It applies no era-change threshold.
- Encounter builder: reuses F12 and the encounter-scaling note, which is GM advice and not a challenge rating.

## Storage and offline
- Autosave to the device (localStorage for text now). Handout images and large data move to IndexedDB, or to a campaign folder through the Tauri desktop app.
- Export and import: one `.blackbox-campaign.json` file with images embedded. Import validates the file and asks before replacing.
- Before any import or version upgrade the current campaign is copied to a local backup (last 5 kept), per guardrail 9.
- No network. The existing offline tests cover the new code.

## How the GM Screen reaches it
A "Campaign" group in the Quick reference menu, and Ctrl+shortcuts (Ctrl is required for all of them). Browsers use Ctrl+1 to Ctrl+9 for tabs, but the desktop app does not, so those are free there. Proposed:

| Modal | Key |
|---|---|
| Session log | Ctrl+Shift+L |
| NPC roster | Ctrl+Shift+N |
| Clues | Ctrl+Shift+C |
| Threads and secrets | Ctrl+Shift+T |
| Factions | Ctrl+Shift+A |
| Handouts | Ctrl+Shift+H |
| Calendar | Ctrl+Shift+E |
| Encounter | Ctrl+Shift+B |
| Party at a glance | Ctrl+Shift+P |

(Ctrl+Shift keeps them clear of the Ctrl+2 to Ctrl+7 reference modals. Final keys are Jason's call.)
Pinning, Ctrl+K search and the era dropdown work as they do for the reference modals. "Party at a glance" and the encounter tracker are the two most useful pinned columns during play.

## Build order
1. Shared record, storage, backup, export/import (with tests).
2. Tier 1 screens and modals: overview and prep, sessions, party, NPCs, locations, clues.
3. Tier 2: threads, factions, calendar, handouts, encounter builder.

## As built
- **Campaign tab** sections: Overview (with Export and Import), Next session prep, Session log, Party at a glance, NPC roster, Locations, Clues and evidence, Threads and secrets, Factions and standing, Calendar and timeline, Handouts, Encounters.
- **GM Screen:** each section is a modal (Ctrl+Shift+ G, L, P, N, O, C, T, A, E, H, B), in the Quick reference menu, pinnable as a column, and findable with Ctrl+K. They edit the same record, with no second copy.
- **Factions:** numeric standing from the merged rules (Blackbox-Protocol PR #15: F16 "Standing (numeric)", F23 "Standing", GM-07). Integer −10 to +10 toward ONE named audience, starting at 0. It changes only through a recorded, evidenced event (minor ±1, significant ±2, major ±3), clamped, one event once. A completed F23 clock suggests the event tier (4 minor, 6 significant, 8 and 12 major), and standing never advances a clock. Values come through `packages/engines/src/standing.ts`, which reads the verified data and throws if the rules text changes shape. Tests include the rules repo's own S-01 to S-05 cases.
- **NPCs** carry a standing toward one audience too, with a warning when it has no audience.
- **Encounters:** initiative tracker per F11 §4.1 to 4.4 and the GM-02 encounter record (rules PR #16): each participant rolls one D20 + IM once (IM from the Initiative stat), highest score first, ties to the Initiative stat then PER then simultaneous; surprise (round 1 only, none if all or none are surprised); delay (act directly after any turn, score unchanged, lose the round if never acting) and ready (main action, reaction on trigger, expires at their next turn); joiners roll on joining and act this round only if placed later than the current turn; unable participants skip. Quick option uses the stat as the score. Values are provisional pending playtest (F36). IM table and formula come from `packages/engines/src/initiative.ts`, which throws if the formula and the verified table disagree; the GM-02 record columns are drift-tested against `apps/gm-command/src/lib/encounterRecord.ts`. D20 damage from the F12 engine.
- **Storage:** autosave to the device; Import backs up the current campaign first (last five kept). Handout images are not built yet (text handouts only).
- **Not built (Tier 3 or later):** handout images, a per-player view, campaign folders on disk through Tauri.
