# 0002 — Reuse the standalone dice tray

**Status:** accepted (2026-11-29).

**Source:** `Stormchyld2/dice-tray-standalone`, `dice-tray/` at commit
`f89ecc9`, itself the Catalyst dice tray adapted for Blackbox Protocol.

**What was copied:** `src/lib/dice` (engine, store, components, tests),
`src/assets` (mat logo), `build/diceBoxD100Ray.ts`, `scripts/build_d100_theme.py`
and `static/assets/dice-box` (offline Dice Box assets and the single 100-faced
D100 theme), into `packages/dice-tray`.

**Changes:** two tests (`diceAssets`, `d100Ray`) also look for the hoisted
`node_modules` at the monorepo root. `build/vite.ts` is new: one call adds the
D100 ray patch and serves/copies the Dice Box assets. `DiceTray` takes an optional `matLogo` prop
(default: the original mat logo); GM Command passes a muted version of the main
Blackbox Protocol logo. GM Command shows the tray
as a modal (`apps/gm-command/src/components/DiceTrayModal.svelte`) without
changing the tray component.

**Audit notes:** Dice Box 1.1.4 is MIT; its bundled assets ship their MIT,
Apache-2.0 and zlib notices (`static/assets/dice-box/`). lucide-svelte is ISC.
Runs fully offline. The campaign-session integration (Tauri commands from
Catalyst) is carried but not wired up.
