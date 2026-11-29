# 0001 — Stack for Block 01

**Status:** accepted for Block 01 (2026-11-29). F31 left the stack open
pending audit; this records the choice made when building started.

**Decision:** TypeScript, Svelte 5 and Vite in an npm workspaces monorepo,
tested with Vitest. GM Command runs in the browser now and gets a Tauri 2
desktop shell in a later block.

**Why:** the dice tray we must reuse (dice-tray-standalone, originally from
Catalyst) is Svelte 5 + Vite + Tauri 2, so the same stack lets GM Command and
Blackbox OS embed it unchanged, and lets Blackbox OS ship as a web app and an
Android app from one codebase.

**Consequences:** shared code is consumed as TypeScript source by Vite (no
package build step). `legacy-peer-deps` is set in `.npmrc` to work around an npm
resolver crash on jsdom's optional canvas peer.
