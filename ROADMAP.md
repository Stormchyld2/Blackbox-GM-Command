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
  calculator, session notes, dice tray modal (button and D), fullscreen and
  back, settings for accent, text size, shortcuts and column layout.

## Block 02 — More reference and desktop shell
- Add GM-05 to GM-10 panels (NPCs, investigation, social, travel, survival,
  economy) through `sources.mjs`, and let the GM pick which panels are on the screen.
- Saved layouts (named sets of columns), quick search across all tables.
- Light "paper" theme matching the printed handbook, for bright rooms.
- Tauri desktop shell for GM Command (Windows first), with native fullscreen.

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
