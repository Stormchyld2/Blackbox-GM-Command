# ChatGPT handoff: guardrails and coding guide

Written 2026-12-03 so ChatGPT can continue development of Blackbox GM Command and Blackbox OS if Claude is out of usage. Paste this whole file at the start of a session, then ask it to read `AGENTS.md`, `GUARDRAILS.md`, `ROADMAP.md` and `docs/BLACKBOX-OS-INTEGRATION-ROADMAP.md`. If this file and a repo document disagree, the repo document wins and you should tell Jason.

## 1. Who decides what
- **Jason** owns the game and every decision. Approvals only come from him, in his own words.
- **Rules and canon** live only in `Stormchyld2/Blackbox-Protocol`. This repo implements them and never adds or "simplifies" a rule.
- Jason owns the **Campaign tab** code and is finishing it himself. Do not edit it unless he asks.
- Another thread (Cindrix Financial, CF-xx) owns the finance ledger files and `MARKET-PRODUCTS.json`. Do not edit them in an unrelated PR.

## 2. Project layout
npm workspaces monorepo: Svelte 5, Vite 7, TypeScript, Vitest, Tauri (Windows shell, `apps/gm-command/src-tauri`, Rust).
- `apps/gm-command`: GM Command (Windows first, Android later).
- `apps/blackbox-character-creator`: standalone creator (Windows and Android builds).
- `apps/blackbox-os-android`: Android shell bundling the player page. `apps/blackbox-os-web`: the player page (`player.html`).
- `packages/rules`: rules tables extracted from Blackbox-Protocol (`src/sources.mjs`, generated JSON). Never hand-type a value.
- `packages/engines`: pure rules and ledger logic (checks, combat, conditions, encumbrance, initiative, advancement, inventory F17, financeLedger, financing, marketplace, mailbox, stress, quickstart and more).
- `packages/dice-tray`: the one dice tray (a single real D100 die, never tens plus ones). Reuse it; do not write another roller.
- `packages/shared-ui`, `creator-ui`, `sheet-ui`: shared components and the calm palette (`shared-ui/src/tokens.css`).
- `packages/sharing-server`, `synchronization`, `mailbox`: GM host to player sync.
- `docs/`: design plans, `BLACKBOX-OS-*` specs, capability audit, integration roadmap, `v1/PUNCH-LIST.md`.

## 3. Authoritative things you must reuse (one source each)
- Rules values: `packages/rules`. Add to `sources.mjs`, run `npm run extract -w @blackbox/rules` against a Blackbox-Protocol checkout, then `npm run verify:rules` must pass.
- Rules logic: `packages/engines` pure functions. They return results and proposed effects and never change campaign state.
- Inventory: the F17 engine is the only inventory authority (decision D1). Finance, shop and sheet equipment migrate into it, not beside it.
- Money: the finance ledger engine (`financeLedger.ts`, `financing.ts`). No second ledger, no duplicated calculations, in GM Command or Blackbox OS.
- Marketplace, resale and barter: one shared transaction engine for all eras (D9).
- Dice, palette, creator, sheet and maps: reuse what exists.
Before writing anything new, search the repo for an existing engine or component. Duplicating one is a defect.

## 4. Mandatory guardrails
1. **Offline first, always.** No internet, cloud, accounts, external AI, CDN, web fonts or external map service needed to run. Everything is bundled. Tests enforce it: `src/test/setup.ts` fails any test that makes a network request, `offline.test.ts` and `playerOffline.test.ts` reject external URLs, fetch-style calls and loosened security policy. Never weaken these tests. Local Wi-Fi or hotspot sharing must work with no WAN.
2. **GM Command is authoritative for campaign state.** Blackbox OS displays confirmed views and submits requests; it keeps no ledger, inventory, calendar or rules table of its own.
3. **GM-only data is filtered on the GM host before sending**, as an allow-list projection per token (pattern: `playerView` in `packages/engines/src/mailbox.ts`). Never hide it in the browser. Every new projection ships with a two-character leak test.
4. **Requests use the existing envelope** (`id`, `campaignId`, `characterId`, `kind`, `payload`, optional `baseVersion`), are attributed to the token, are recorded in an ack so replay answers `duplicate`, and stay queued on the player until acknowledged.
5. **Money and idempotency.** Stable IDs on every request. Retries and replays must never double-charge, double-sell or double-settle. Show last confirmed balances separately from pending ones. Inventory and money updates for one exchange are atomic. Validate ownership, quantity and funds on the GM host.
6. **Campaign and profile isolation.** Every ledger or inventory load checks the campaign id (the CF-05 campaign guard). Offline queues and caches are per profile and per campaign. Never let one character, profile or campaign read or write another's data.
7. **No new game mechanics and no invented canonical rules.** If a rule, price, barter value, condition effect or era restriction is not in Blackbox-Protocol or an approved doc, stop and flag it as an open question. Keep provisional values marked provisional.
8. Rules functions propose, the GM decides. Overrides record who, why and before/after. Physical dice are always allowed (any roll can be typed in).
9. Private repo. No restricted third-party content. Audit reused code for licence, security and offline behaviour, and record its origin. Pin exact dependency versions.
10. Look and feel: calm palette, readable for 4 to 6 hour sessions, no glow, red only for logos and critical alerts, keyboard and pointer both work, never colour alone, always a visible way back. Lore stays in Blackbox-Protocol.
11. Campaign data belongs to the GM: exportable, backed up before migrations, restore needs explicit confirmation. No silent save or backup failures.

## 5. Coding conventions
- TypeScript strict; follow nearby patterns, naming and file layout. Engines are pure and get a test next to them (`*.test.ts`) that cross-checks the verified rules tables.
- Add a test for every behaviour change, and a regression test for every bug fix.
- Svelte 5 (runes) in the apps. Keep components small; shared UI goes in `packages/*-ui`.
- No new dependency without a reason; pin the exact version; check it works offline.
- Keep reused code (dice tray) unchanged where possible; if you must change it, say so in the commit message.
- Docs-only changes must stay docs-only.

## 6. Checks to run locally (before every push)
```
npm ci
npm run check
npm test
npm run build
npm run build -w @blackbox/blackbox-character-creator
npm run verify:rules      # needs BLACKBOX_PROTOCOL_DIR pointing at a Blackbox-Protocol checkout
```
If you touched `apps/gm-command/src-tauri`, also run `cargo test --lib` there (sharing server, cast server and DLNA tests; PR 74 adds it to CI). Windows and Android builds run only in GitHub Actions (`gm-command-windows.yml`, `character-creator-*.yml`, `blackbox-os-android.yml`). CI (`ci.yml`) runs check, test and both builds on every PR.

## 7. Workflow
- One block at a time, from `docs/BLACKBOX-OS-INTEGRATION-ROADMAP.md` (B0, B1, ...) or the punch list. One small, reviewable PR per block (two at most). Do not start the next block until the current PR is merged.
- Before you start: `git fetch`, check open PRs and branches, branch from current `main`, and avoid files another open PR touches. Main can move under you, so merge `main` into your branch before pushing.
- Branch names: use a clear prefix such as `chatgpt/<topic>` (Claude uses `claude/<topic>`). Commit small and often.
- PR body: Summary, then Verification stating exactly what was run and what was not.
- **Never merge with failing or missing checks.** Never skip or delete a test to get green. Do not merge unless Jason asked for it.
- **Never claim native runtime verification you did not do.** Android install, offline launch, real LAN, TV casting, print preview and Windows file dialogs count as verified only when actually performed on a device. Otherwise write "implemented, unverified".
- Approvals fix direction, not implementation status. Do not treat a design doc as proof something is built.

## 8. Current state (2026-12-03)
**Done and merged:** GM Command shell, GM Screen, dice tray, reference modals, notes, search, campaign tab (Jason finishing), encounter tracker, factions, maps, casting (never tested on a real TV), creator and ten pregens, GM aids GM-11 to GM-18 and stress tracker (#67), F17 inventory engine (#68), Cindrix Financial CF-01 to CF-05 (#69, #70, #73), Blackbox OS Android shell (#71), capability audit and integration roadmap (#72). Decisions D1 to D11 are approved in `docs/BLACKBOX-OS-APPROVED-DECISIONS.md`.

**In progress:** PR 74 (B0): offline guard for the player page and Android shell, plus Rust tests in CI. Check its CI result before anything builds on it.

**Paused:** Blackbox OS phone interface work, waiting for Jason's mockups. Do not start it or invent a layout. The approved home screen is in `docs/BLACKBOX-OS-HOME-SCREEN.md` (native Android navigation and notifications, two widgets, nine home icons, three dock icons, no simulated system chrome).

**Blocked or open questions (flag, do not guess):**
- Catalogue release status must be verified before expanded catalogue or checkout work (D10).
- Canonical Condition Rating mechanic must be located before the widget shows effects (D11).
- World map source and redistribution licence must be verified before bundling (D6).
- Existing Dead Zone Suppliers interface must be located before D2 work.
- Resale and barter: listing visibility, GM/NPC participation, whether Core allows item counteroffers, and any barter valuation are unconfirmed. No canonical economic rules exist yet.
- How a backgrounded Android app learns of changes without WAN needs device verification.
- GM Command on Android waits until Windows is completely done. Jason does one full test run only after all v1 coding is finished.
- Several rules are Proposed or Provisional (F10B, F12A/B, armor stacking) and unplaytested.

## 9. Handing work back to Claude
When Claude is available again, or when you stop, leave a handoff note in the PR or in `docs/` (not in code comments) with: what you finished, what is half done and on which branch, exact commands you ran and their results, which checks failed, what you did not verify, and every open question you flagged. Leave the repo building and tested, push the branch, and tell Jason the PR number. Claude reads `AGENTS.md`, `GUARDRAILS.md`, this file and the open PRs first, so keep them current if you change a convention.
