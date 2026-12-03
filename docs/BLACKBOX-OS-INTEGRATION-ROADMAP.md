# Blackbox OS — integration roadmap

Roadmap date: 2026-12-03. Built from [BLACKBOX-OS-CAPABILITY-AUDIT.md](BLACKBOX-OS-CAPABILITY-AUDIT.md) (read that first; its section numbers, decision IDs D1 to D9 and row classes are used here). Nothing in this roadmap is approved work until Jason says so. No new tabletop mechanics appear anywhere in it: every block reuses an existing engine, a canonical rule, or is pure plumbing.

## 0. Approved decisions applied (2026-12-03)

This roadmap is reconciled with `docs/BLACKBOX-OS-APPROVED-DECISIONS.md` (D1 to D11 approved). Approvals fix direction, not implementation status. The audit's section 8 holds the evidence and the unresolved items. Changes to the plan:

- **Mandatory offline gate on every block.** A block is not done until its features have been tested with no network: actual offline launch (Android app), restart, reconnect, replay, and operation on an Android phone, plus a repository test that the built bundle (player UI, simulated storefront browser, world map, catalogue, images, dice assets) contains no external URL or runtime fetch. B0 extends the existing offline guard to the player page, the Android shell and the Vite build.
- **D5:** the shared player UI is a Svelte/Vite build for both Android and browser. B2 builds it and moves the existing finance and shop page into it unchanged in behaviour; the Android `build.mjs` copy step is replaced by the Vite output.
- **D1:** B4 makes F17 the only inventory engine and migrates finance `Holding`s and sheet equipment into it without data loss (migration test required).
- **D2:** B6 adds a native retailer directory for Core and Signal Lost (era restrictions enforced) whose cards open storefronts in a lightweight simulated in-universe browser rendered inside the app; Dead Zone gets regional and settlement supplier directories with no browser chrome. Blocked on locating the existing Dead Zone Suppliers interface.
- **D10:** B6 starts with a release-status re-check of the Protocol catalogue; no checkout against unreleased data; bundle catalogue and product images offline; GM Command controls campaign price, stock and availability.
- **D3:** J1 stores GM-specified compensation per job (currency, goods, services, barter by era) and settles through finance and F17; no economic rule is added. Generated jobs use canonical era and location economy only.
- **D4:** B2 embeds the existing creator and sheet as-is (shared components and rules); standalone creation and import, multiple profiles.
- **D6/D7:** B1 builds the shared asset store and changed-assets-only transfer (hash or revision); B10 adds a bundled local world map after its source and licence are verified, no external map dependency, campaign maps and overlays transferred and cached offline. B12 covers Android phones and tablets as well as Windows.
- **D9:** B11 is one engine for all eras.
- **D11:** the home Condition Rating widget stays; its content waits on the canonical mechanic.
- **Home screen:** native Android notifications in foreground and background, no internal notification center, standard branded wallpaper, fixed icon layout. B1 must therefore decide how a backgrounded app learns about changes without a WAN (periodic poll through a native background worker on the local network is the simplest candidate; verify on devices).
- **Input from the Cindrix Financial thread (CF-05, PR #73), via the coordinator:** its held items live in the finance ledger apart from character equipment, so B4 migrates them into F17 lots with custody still tracked; a port of the player page to the shared Svelte/Vite build (B2) must keep the profile, offline-queue and acknowledgment contract unchanged; resale/barter and job pay (B11, J1) settle through the same ledger, idempotent, GM-confirmed and queued offline, and that thread will not build them without canonical rules; its `MARKET-PRODUCTS.json` matches Protocol main (945 products, 7 sellers) and it has verified neither a release nor an expanded catalogue (consistent with audit D10). It has not touched the inventory files. B4, B2 and B6 coordinate with it through the coordinator and do not edit its files.
- **Prerequisites:** PR #71 is merged. #67 then #68 are reconciled with main and re-run CI before merging (B0).

- **Mockups (`apps/blackbox-os-android/images/mockups/`):** layout and look only. Their conflicts with approved rules are listed in audit section 9 (M1 to M14); none is resolved by this roadmap, and no block builds a mockup element that conflicts with canon until the owner rules. The first block that touches a conflicting screen (B2 home and Settings, B4 inventory, B5 financial, B6 shop, J2 jobs) re-checks the list.
- **D11 until ruled:** the Condition widget routes to the existing conditions data and shows no numeric rating or track (Protocol: "do not substitute or invent").

- **Owner rulings of 2026-12-03 (audit section 10):** canonical rules and mechanics only; creator reused from this repository with UI-only changes; Financial and Inventory use established rules only; **B4 waits for the owner's inventory engine**; only the GM creates missions and jobs, including Dead Zone; the look follows GUARDRAILS (calm palette, no glow, red logos), not the mockup glow; otherwise follow the mockups as closely as the docs allow.

## 1. Ground rules for every block

- One authority per thing. GM Command holds campaign state; Blackbox OS displays confirmed views and submits requests with stable IDs. The OS never keeps a ledger, inventory, calendar or rules table of its own.
- Every new player-visible dataset is an **allow-list projection** built on the GM host from the same engine that owns the data, delivered per token (pattern: `playerView` in `packages/engines/src/mailbox.ts`). Each projection ships with a two-character leak test.
- Every new request kind uses the existing envelope (`id`, `campaignId`, `characterId`, `kind`, `payload`, optional `baseVersion`), is attributed to the token, is recorded in an ack so replay answers `duplicate`, and stays on the player until acknowledged.
- Rules values come through `packages/rules/src/sources.mjs` and `npm run verify:rules`; no typed-in numbers.
- Each block is one reviewable PR (or two), keeps `npm run check`, `npm test` and `npm run build` green, and does not touch the Campaign tab code that Jason owns.
- A block is not **done** until its native verification line (section 4) has actually been performed on a device and the result written into the PR. Until then it is "implemented, unverified".

## 2. Distinguishing real gaps from "only needs testing"

| Needs implementation (gap) | Implemented, only needs verification |
|---|---|
| Android sharing host; QR join; era/calendar/revision in the shared view; attachment transport; binary store on the player side | Windows sharing server on a real LAN with a phone and with the APK (`companion.rs`) |
| Every player section except Financial and basic Shop (Characters, Inventory, Mailbox, Evidence, Notes, Contacts, Missions & Jobs, Maps, Dice, Settings pages) | Android APK install, launch, offline launch, storage survives process kill (PR #71) |
| Inventory authority decision and F17 integration (D1) | Finance ledger behaviour on disk after crash or power loss, with real Windows file I/O |
| Persistent cart, price-changed confirmation, retailer/category browse, product images | Player page in Android WebView and in Chrome, Safari and Firefox on a phone |
| Dead Zone Suppliers, Wallet, settlement directory (D2) | Cast Wi-Fi page and DLNA on a real TV (already on Jason's v1 punch list) |
| Statements; resale/trade board | Dice tray WebGL and WASM under the Android WebView (the standalone Android tray builds in Blackbox-Protocol CI; the combination with the OS shell is untested) |
| Missions & Jobs: record, publication, applications, weekly generator with calendar watermark, recurring work | Companion Rust suite in CI (exists and passes locally, simply not run by any workflow) |
| Camera capture, annotations, personal map layers, live map sync | Offline test coverage of `player.html` (the GM-side offline test does not scan it) |

## 3. Recommended sequence and blocks

```
B0 Baseline ─┬─ B1 Sync core ─┬─ B2 Shell, Settings, Characters ─┬─ B3 Dice tray
             │                │                                  ├─ B4 Inventory (needs D1)
             │                │                                  ├─ B5 Financial completion
             │                │                                  └─ B6 Shop completion (needs B4 for fulfilment)
             │                ├─ B7 Mailbox ─┬─ B8 Evidence + camera ─┬─ B9 Notes + Contacts
             │                │              └─ B11 Resale/trade (needs B4, B5, D9)
             │                └─ B10 Maps (needs B8 store; D6)
             └─ J1 Jobs, GM side (parallel track, no OS needed)  ─ J2 Jobs, player board (needs B1, B2, B7)
B12 Android host (after GM Command Windows is complete)      B13 Native verification gate (closes every block)
```

Blocks are ordered by dependency first, then by how much each unlocks. Financial and Shop already work, so they sit after the shell, not before it. Jobs J1 can start any time after B0 because it needs only GM Command.

---

### B0 — Baseline and decisions (docs and CI only)

- **Purpose:** make the foundation safe to build on and settle the decisions that otherwise cause rework.
- **Work:** #71 is merged. Reconcile #67 (conflict in `packages/rules/src/generated/reference.json`, resolved by regenerating at Blackbox-Protocol `f0f2bf2`) and #68 (conflict in `packages/engines/src/index.ts`, resolved by keeping both export sets) against main `89c13ab`: both branches were updated on 2026-12-03 and re-tested locally (check, tests, build pass); merge each, #67 first, only after fresh CI on the pushed heads (D8). Add `cargo test` for `companion.rs` (and `cast_server.rs`) to a workflow, so the five Rust tests run on every push. Extend the offline guard to scan `apps/blackbox-os-web/player.html` and the Android shell for external URLs. The decisions D1 to D11 are recorded in `BLACKBOX-OS-APPROVED-DECISIONS.md`.
- **GM Command:** none. **Blackbox OS:** none. **Shared engines:** none.
- **Preserve:** `companion.rs` behaviour and its tests; `player.html` contract; #70 marketplace and custody layer; CF-05 branch of the other thread.
- **Acceptance:** CI runs the Rust tests and the extended offline scan and passes; decisions recorded; no code behaviour changes.
- **Automated:** the new workflow steps. **Native:** none.

### B1 — Sync core (sharing protocol v2)

- **Purpose:** turn the finance-only channel into a general, revision-aware, attachment-capable protocol without breaking finance.
- **Gap rows closed:** era/calendar/revision in the shared view, stale marking, attachment transport, QR join, catalogue refresh, per-section projections, binary store (D7).
- **GM Command:** projections registry (a section name maps to a function that returns that character's allow-list JSON); view envelope adds `era`, `calendar` (`day`), `revision`, `epoch`, and per-section revisions; request-kind registry replacing the hard-coded `applyRequest` switch while keeping finance kinds byte-compatible; asset endpoints (`GET /api/asset/<id>`, `POST /api/upload`) with a documented size cap and chunking; QR for the per-character link (client-side QR generation, no network); show companion on/off state persistently with a warning when sharing is off.
- **Blackbox OS:** IndexedDB store keyed by profile for queue, cache, drafts, assets (migrating the existing `localStorage` keys without losing a queued request); quota and write-failure reporting instead of silent catch; stale marking; catalogue refresh by revision.
- **Shared engines:** `packages/synchronization` (currently "Planned") becomes the home of the envelope, ack, revision and replay helpers extracted from `mailbox.ts`; the finance functions keep working through it.
- **Preserve:** every companion test in `companion.test.ts`; the token-attribution rule; "player keeps request until ack".
- **Acceptance:** all existing finance and shop tests pass unchanged; a second section can be added with one projection plus one request kind and no server code changes; an upload over the old 64 KB limit succeeds and a replayed upload does not duplicate; a restart mid-upload resumes or restarts cleanly; stale cache is visibly marked; two-character leak test harness exists.
- **Automated:** extend Rust tests (asset auth, size caps, preflight), jsdom tests for the store migration and replay, a reusable two-profile isolation test. **Native:** Windows host plus Android APK plus one phone browser: join by QR, airplane-mode queue, reconnect, kill the app mid-sync.

### B2 — Player shell, Settings and Characters

- **Purpose:** the actual Blackbox OS home: twelve-section navigation, one Settings page, profiles, era resolution, character sheet.
- **Gap rows closed:** the player UI shell, era resolution and mismatch flag, Settings groups, Characters projection, standalone path (D4, D5).
- **GM Command:** `characters` projection (sheet allow-list: sheet, derived stats, equipment summary, conditions; never GM notes) published per token; campaign era broadcast; era changes republish immediately.
- **Blackbox OS:** Vite and Svelte shell (D5) reusing `packages/shared-ui` tokens and `packages/sheet-ui` for the read-only sheet; navigation with era-appropriate section naming (data-driven); Settings page with profiles, connection/sync (status, last sync, pending, reconnect, errors), preferences (theme, text size, reduced motion), storage (usage, backup/restore that cannot double-apply because replay is ack-safe), information; era rule: standalone uses the sheet's era, connected uses GM era, offline uses last confirmed, mismatch flagged and never converts the sheet. The current finance and shop page becomes the first section module unchanged in behaviour. Standalone creation follows D4: either embed `creator-ui` or import a character file from the creator app; do not build a third creator.
- **Opens to the home screen, never a connect screen (owner ruling 2026-12-03, from the first phone test):** a player who installs between sessions can explore with no profile and no GM Command. Adding a profile (link, or key plus address) is an action inside the app: an "Add profile" button on home, in the profile switcher and in Settings, with plain-words steps. With no profile the OS uses the standalone era rule. Sections that need GM data show a clear "not connected yet" empty state. Which sections work standalone is not spelled out per section in the approved docs; the working proposal is Characters (create/import), Dice Tray, Notes, Settings and the shop catalogue browsing work standalone, and Financial, Mailbox, Missions & Jobs, Evidence, Contacts, Maps and Inventory show data once linked. To be confirmed by the owner.
- **Standalone character creation and handoff (owner ruling 2026-12-03):** the creator embedded in the OS works with no GM Command; the character is stored on the phone under its profile. On first link, the phone sends it as a queued, idempotent request (stable id = sheet id plus version) over the existing request envelope. GM Command stays authoritative: it shows the submission as pending, accepts or rejects it through the existing confirmation flow (the campaign file approval in D4 still applies), and acknowledges by id, so a replay never creates a duplicate; a repeat of an already-accepted version is acknowledged as done. A rejected character stays on the phone with the GM's reason and can be edited and resubmitted as a new version. Until accepted, the phone's copy is the player's own and no GM data attaches to it. Needs a new `character-submit` request kind in the engines and a GM-side pending list; not yet built.
- **Home screen (approved `BLACKBOX-OS-HOME-SCREEN.md`):** nine-icon grid plus Mailbox/Contacts/Settings dock, profile and campaign-clock widgets, per-character notification counts (zero until their sections exist), native Back/Home/Recents behaviour, insets and in-app home shortcut. Needs from GM Command: occupation, era, carried weight and a time-aware clock in the view; the "Condition Rating" label needs a canonical definition first (D11). Android Back handling and native notifications need Tauri plugin work and device testing.
- **Shared engines:** `character`, `equipment`, `encumbrance` (read only); rules package for era data.
- **Preserve:** the five-page sheet and creator (Jason's and another thread's recent work), companion tests, GM Settings dialog.
- **Acceptance:** profile isolation across era, cache and queue; era follows GM changes online; last confirmed era survives restart offline; mismatch visible; clearing cache keeps personal records and pending requests; removing a profile asks first; keyboard and screen-reader labels on navigation.
- **Automated:** component tests, Settings behaviour tests, era matrix test for the table in `BLACKBOX-OS-ERA-SELECTION.md`, accessibility checks. **Native:** Android WebView and one desktop and one mobile browser: era change on the GM side, offline restart, profile switch, storage clear.

### B3 — Dice tray integration (as-is)

- **Purpose:** put the existing tray in the OS with no redesign.
- **GM Command:** none (optionally accepts roll history, only if an approved contract exists; none is required).
- **Blackbox OS:** mount `packages/dice-tray` unchanged inside the shell; the sharing server serves the dice assets (`static/assets/dice-box`, ammo WASM) so the browser version works offline once loaded; Android bundles them. Verify against the original `dice-tray-standalone` (needs access to that repo) that the in-repo copy is still identical.
- **Preserve:** single real D100, the D100 ray patch, D20 and quick-roll behaviour.
- **Acceptance:** all 134 dice tests pass; tray appears, rolls and animates in the shell; no new roll modes; bundle works with no network.
- **Automated:** existing tests, an asset-presence test for the bundled build, offline scan includes the tray. **Native:** Android WebView WebGL and WASM, mid-range phone performance, browser on LAN.

### B4 — Inventory on the shared F17 engine

- **Purpose:** one inventory authority, projected to the player, changed only by authoritative requests. **Requires D1.**
- **Gap rows closed:** shared engine completion, marketplace/finance/character reconciliation, player inventory, request kinds.
- **GM Command:** finish PR #68's ledger only as far as existing F17 rules require (equip, use, reload, drop, condition change as commands that reuse its idempotence and revision checks); persist it in the campaign with schema migration and backup; **migrate marketplace delivery** (`advanceOrder` to delivered, `Holding`) to create F17 lots so purchases land in the same ledger; map sheet equipment to lots; show the character's holdings in the GM character modal from the single source. Authenticate actors: command `ownerId` must come from the token, not the payload.
- **Blackbox OS:** inventory section (equipped, weapons and ammunition, supplies, storage by `locationId`, inspect, weight and condition) with offline queued actions and confirmed vs pending quantities.
- **Shared engines:** `inventory.ts` (F17), `equipment.ts`, `encumbrance.ts` for carry weight (reuse `carriedWeightOz` rather than a second calculation; reconcile with `encumbrance.ts` first).
- **Preserve:** `market.test` delivery and cancel cases and `mailbox.test`; sheet encumbrance tests; PR #68's five tests.
- **Acceptance:** one purchase creates exactly one lot once, replayed delivery does not duplicate; reserve/release/consume/transfer conserve quantity and mass; a character can never act on another character's lot; the three old models are reduced to one with a migration test for existing finance holdings; offline equip then reconnect applies once or reports why not.
- **Automated:** engine conservation and replay tests (extend #68's), migration test, leak test, jsdom flow. **Native:** two phones, same item contested, one offline.

### B5 — Financial completion

- **GM Command:** statement projection built from the existing journal (`historyOf`), Dead Zone Wallet projection (currency holdings and history from `JournalEntry.currency`, banking hidden by `eraServices`); era shown to the page.
- **Blackbox OS:** statements view; Wallet presentation for Dead Zone; Signal Lost restrictions shown through the era service flags, not hard-coded text.
- **Shared engines:** `financeLedger.ts`, `financing.ts` unchanged except what the Wallet needs, which must be raised as a rules question first if `JournalEntry.currency` is insufficient.
- **Preserve:** every `finance.test` and `financeLedger.test`; CF-05 work in the other thread.
- **Acceptance:** per-era service matrix correct; statements match the journal exactly; confirmed vs pending stays separate offline; restore does not duplicate a transaction.
- **Automated:** projection and era tests. **Native:** one run per era on a phone.

### B6 — Shop Online completion

- **Seller-offer layer (new, from the audit correction):** separate canonical product (SKU) from seller offers (retailer, price, stock, availability) so one SKU can be sold by several retailers; carts name an offer; stock stays per offer. Do this before importing the expanded catalogue (2,274 products, 2,360 listings, not yet verified as released).
- **GM Command:** product projection with image reference, description, last confirmed availability and revision; era routing (Core store, Signal Lost placeholder, Dead Zone suppliers when D2 resolves); checkout response carries "action required: total changed" instead of silent acceptance.
- **Blackbox OS:** retailer and category browsing, filters, saved items, persistent cart (stored per profile), refreshed catalogue, order tracking, placeholder pages for Signal Lost, pending/processing/confirmed/awaiting fulfilment/action required/declined statuses mapped from the existing acks and order states. Dead Zone Suppliers is **blocked on D2**; when resolved, bring the interface and data in as-is through `packages/rules` extraction of `data/dead-zone/*` (proposed files stay marked proposed).
- **Shared engines:** `marketplace.ts`, canonical SKUs, `storefrontOpen`.
- **Preserve:** `market.test`, one SKU across retailers, GM approval flow.
- **Acceptance:** offline browse, cart, queue and restart; changed price handled with a visible confirmation; era routing for all three eras; no duplicate product records; fulfilment writes into the B4 inventory.
- **Automated:** extended `market.test` and companion tests. **Native:** offline order on a phone then reconnect with a price change.

### B7 — Mailbox (correspondence)

- **GM Command:** message store (campaign data, backed up), routing rules: PC to PC delivered without GM approval, GM and NPC/organization senders, era delivery restrictions controlled by the GM, system notifications generated from existing events (orders, statements); inbox projection per token containing only that character's mail; attachment references to assets.
- **Blackbox OS:** Inbox, Sent, Outbox, Drafts, compose, reply, forward, archive, delete, search; offline drafts and outbox; attachment viewing and download; technical envelopes hidden from the correspondence UI.
- **Shared engines:** reuse the envelope and ack layer from B1; the correspondence model is new data but no new mechanics. Rename or document clearly to avoid confusion with the existing `mailbox.ts` envelope module.
- **Acceptance:** private recipient isolation (a third character never receives it), offline compose then automatic delivery once, duplicate-safe retry, attachment access control, NPC and era restrictions honoured, profile isolation.
- **Automated:** engine tests, leak test with three characters, replay test. **Native:** two phones plus an offline sender.

### B8 — Evidence and in-app camera

- **GM Command:** per-character distribution on the existing handouts and clues (target set rather than the global `revealed` flag), folders/cases, attachment types beyond images, a projection that excludes undiscovered and GM-only evidence; keep `HandoutImages` store.
- **Blackbox OS:** repository with folders, viewing images, documents, audio, annotations, personal records, import, camera capture (capture, preview, retake, title, folder, save locally), explicit sharing through Mailbox attachments; personal records private and never treated as canonical discovery.
- **Shared engines:** B1 asset store, B7 attachment transport.
- **Acceptance:** undiscovered evidence never leaves the GM host (adversarial test); offline copies survive restart; capture and import both work; sharing is explicit; profile isolation.
- **Automated:** projection and leak tests, store tests. **Native:** Android camera permission and capture; phone browser file-capture fallback on plain HTTP (secure-context camera is expected to be unavailable there).

### B9 — Notes and Contacts

- **Notes (Blackbox OS only):** notebook with folders, pinned notes, Markdown subset (headings, lists, tables, checklists), search, duplicate/delete, Session Journal as a default folder of the same store, attachments, links, explicit sharing through Mailbox, autosave and offline editing per profile. Sanitise Markdown rendering. Reuse GM notes ideas only; the data model is a small new one.
- **Contacts:** GM projection from the `npcs` collection using an explicit allow-list of GM-authorised fields (never derive by hiding fields from the record, because `notes`, `standing` and `factionId` are GM-only); personal contacts and notes kept separate from GM fields; links to evidence, missions and notes; start-mail action. Dead Zone settlement directory waits for D2.
- **Acceptance:** private-by-default, search, links resolve, share exports only what the author picked; no hidden affiliation or undiscovered NPC detail ever transmitted.
- **Automated:** unit tests, leak test on contacts. **Native:** Android keyboard, large note, attachment, restart.

### B10 — Maps

- **GM Command:** per-character and party distribution of map records (clean image plus only revealed, non-GM-only pins if pins are shared at all); updates and reveal; hidden maps and GM-only pins excluded in the projection, not in the client; Live Map transport per D6 (reuse the cast server or add a map view); Maps items 3 and 4 (layers, note search) and item 5 (zoom/pan sync) only if Jason un-pauses them.
- **Blackbox OS:** library with folders, import and camera capture, pan, zoom, rotate, personal markers and freehand annotations kept in a layer separate from the source image, routes, links, explicit sharing, offline retention, Live Map view.
- **Shared engines:** `maps.svelte.ts` data, `handoutImages.ts` store, `castProblem`-style gating.
- **Acceptance:** unrevealed areas, hidden markers and GM-only annotations are never in transmitted bytes (test inspects the payload); personal annotations never alter the source; live view follows the GM within the polling window; offline retention.
- **Automated:** payload inspection tests, store tests. **Native:** phone and tablet browser, Android app, live session with a second device.

### J1 — Jobs, GM side (parallel track, starts after B0)

- **Purpose:** the audit found nothing here, so this is real implementation, but small and GM-side only.
- **Work:** a `jobs` collection (title, kind mission or employment, era, location/settlement, requirements from existing occupations and competencies, duration in days, compensation expressed through existing finance entries, status draft/published/withdrawn/filled/active/complete/expired, recurrence, source manual or generated); publication and targeted distribution; applications, acceptance and assignments; completion that pays through `adjustBalance` or `deposit` with a deterministic request ID so completion cannot pay twice; GM can edit, withdraw or disable generated listings.
- **Generator:** template-based, no external AI. Templates come from the canonical mission boards (`notes/MISSION-BOARDS.md`: ten approved Core and ten approved Signal Lost entries, occupation-neutral, rewards in kind; Dead Zone entries are proposed only) and from canonical occupations and economy data, extracted through `packages/rules/src/sources.mjs`, with the GM-11 random tables (merged with #67) as optional flavour. Compensation is GM-specified; the generator never invents fixed amounts. Mission boards are optional and paper play needs none (F26). Default two per in-game week, configurable. It runs when the campaign `calendar.day` advances: for each week boundary crossed it creates that week's jobs once, using a persisted "generated through week N" watermark and a deterministic seed per (campaign, week), so save, load, reconnect, calendar replay and moving the date backward never duplicate, and multi-week jumps generate every missed week in order. Weeks derive from the existing integer `day`; the free-text date is not parsed. The existing `advanceTo` pattern in `financeLedger.ts` is the model.
- **Integration:** campaign time management and split-party activities and chain of command must be audited again when this block starts, because none of the three has code today (audit 4.10). Where a concept does not exist, the block records it in the decisions file rather than inventing mechanics.
- **Blocked:** compensation outside Core (D3). Core pay uses the F18A income bands already extracted; Signal Lost and Dead Zone jobs publish with GM-entered compensation until canon says more.
- **Preserve:** Campaign tab code (Jason's), finance ledger, existing calendar fields (additive only, schema bump with migration and pre-migration backup per guardrail 9).
- **Acceptance:** weekly generation exactly once per week across save/load/restart/reconnect/replay and a three-week advance; manual publish; era and settlement appropriateness; apply, accept, assign, complete, pay once; edit/withdraw/disable generated jobs.
- **Automated:** pure generator and watermark tests (property-style replay), engine tests for payment idempotence, GM UI tests. **Native:** one Windows session advancing days with a restart in the middle.

### J2 — Jobs, player board

- **Needs B1, B2, B7.** Projection of published and targeted jobs and the character's own assignments, history and notifications; Blackbox OS board, active/completed/archived, applications and acceptance as queued requests, offline reads; era presentation (Core contracts, Signal Lost emergency work, Dead Zone settlement boards and caravan contracts) driven by data, not hard-coded.
- **Acceptance:** targeted jobs invisible to others; duplicate-safe application; offline queue; confirmation arrives as a mailbox notification.
- **Native:** two phones, offline apply.

### B11 — Resale and trade board

- **Needs B4, B5, B7, and D9.** Core resale page in Cindrix Marketplace, Signal Lost provisional presentation, Dead Zone local trade board, all on one listing and transaction engine. Listing from owned inventory with reservation (F17 `reserve`), asking price or desired trade, offers and counteroffers, accept/decline/counter, atomic exchange across inventory and finance in one host transaction, mailbox notifications, GM authority and validation, no auction.
- **Acceptance:** no double sale, no duplicate settlement on retry or reconnect, atomic inventory and money movement (a failed save changes nothing, as `runFinance` already guarantees), reservation released on cancel, profile isolation. Open points from `BLACKBOX-OS-SHOP-TRADE.md` are raised only when the block starts.

### B12 — GM Command hosting on Android (deferred)

- Starts only after GM Command on Windows is fully done (Jason's recorded priority). Port the host (`companion.rs`, `cast_server.rs` are std-only and should cross-compile; the question is Android lifecycle, background networking, firewall-free LAN access, hotspot detection and storage of the campaign), then run the same B1 protocol tests against it. Verify Windows host to Android client, Android host to Android client, and Android host to browser. macOS stays future.

### B13 — Native verification gate (closes every block)

Run on real devices and record results in each PR; until then each block stays "implemented, unverified". Minimum matrix:

| Scenario | Windows host | Android app | Phone browser |
|---|---|---|---|
| Join by QR and by typed link | x | x | x |
| Airplane mode: browse, cart, queue, compose, then reconnect | | x | x |
| Kill and relaunch offline (Android must launch; browser launch is not guaranteed) | | x | |
| Two characters on one device: era, cache and queue never leak | | x | x |
| Duplicate replay after reconnect applies once | x | x | x |
| Camera capture and file import | | x | x (file fallback) |
| Dice tray renders and rolls (WebGL, WASM) | | x | x |
| GM closes and reopens the app mid-sync, then recovers | x | | |
| Hotspot-only network (no router, no internet) | x | x | x |

## 4. Required verification per block (summary)

| Block | Automated | Native runtime (not yet performed) |
|---|---|---|
| B0 | CI runs Rust tests and extended offline scan | none |
| B1 | Rust server tests, store migration, replay, isolation harness | QR join, airplane-mode queue, kill mid-sync on all three clients |
| B2 | Era matrix, Settings, accessibility | Android WebView, desktop and mobile browser |
| B3 | 134 existing dice tests, bundle and offline scan | WebGL and WASM on Android WebView |
| B4 | Conservation, replay, migration, leak | Contested item across two phones |
| B5 | Era matrix, statement equality | One run per era |
| B6 | Extended shop tests | Offline order with price change |
| B7 | Three-character leak, replay | Two phones, offline sender |
| B8 | Projection leak, store | Android camera, browser fallback |
| B9 | Share-only-what-is-picked, contacts leak | Android keyboard and attachments |
| B10 | Payload inspection | Live session with a second device |
| J1 | Generator watermark and replay, payment once | Windows session with restart |
| J2 | Visibility and offline queue | Two phones |
| B11 | Atomic settlement, no double sale | Contested listing |
| B12 | Same protocol suite against the Android host | All host and client pairs |

## 5. Existing work that must be preserved

- `packages/engines`: `financeLedger`, `financing`, `marketplace`, `mailbox` (envelope layer), their test suites, and the persist-first `runFinance` path.
- `apps/gm-command/src-tauri/src/companion.rs` token model, request attribution, inbox semantics and its five tests; `companion.svelte.ts` apply loop.
- `apps/blackbox-os-web/player.html` behaviour until B2 replaces it with a module that passes the same `companion.test.ts`.
- PR #71's Android shell and its CI workflow (`blackbox-os-android.yml`), including the cleartext LAN patch and preflight handling.
- `packages/dice-tray` (single real D100) and the Character Creator and five-page sheet (`creator-ui`, `sheet-ui`).
- `packages/rules` extraction and verification discipline; canonical data in Blackbox-Protocol stays the source.
- Campaign tab code and Jason's own fixes; the campaign persistence hardening branches; the `chatgpt/` branches.
- The other thread's CF-05 integration and privacy tests: B5 and B6 begin only after it merges, and add to its tests rather than replace them.
- Guardrails: GM-only data filtered on the host, offline-first, one authoritative source per mechanic, rules never typed into code, backups before migration.

## 6. Decisions and remaining blockers (superseded by section 0)

D1 to D11 are approved. Remaining items to report rather than assume: location of the existing Dead Zone Suppliers interface; CindrixOps map source, stack and licence (repository not readable from this session); canonical definition of Condition Rating; release of the expanded catalogue; a background-notification delivery mechanism. The original questions are kept below for traceability.

### Original questions

1. D1: which inventory model is the single authority (recommended: the F17 ledger, with marketplace delivery moved onto it).
2. D2: where the existing Dead Zone Suppliers interface lives, or approval to build it from `data/dead-zone/*`.
3. D3: how jobs are paid outside Core.
4. D5: keep the single hand-written page or move the player UI to a Svelte/Vite build (recommended: Svelte/Vite, required for dice and sheet reuse; the Android shell today only copies the page with `build.mjs`, so a Vite build would be new in that shell and workflow).
5. D8: merge order for #71, #67 and #68.

D10 (release of the 16-retailer, 2,274-product catalogue; GM Command still extracts the older 945-product file) gates B6's catalogue refresh, and D11 ("Condition Rating") gates the home widget. D4, D6, D7 and D9 can wait until the block that needs them.

## Character is the profile (Jason, 2026-12-03)

The character sheet acts as the login on the phone. Creating or importing a sheet creates the profile; every change, request, note and contact is tied to that character, and the phone holds several characters and switches between them. Linking to GM Command attaches the link to a character; it is not a separate sign-in. This matches the Master Spec ("character is the sign-in identity").

Implementation (`apps/blackbox-os/src/lib/identity.ts`): `bb-os-links` maps character id to link token, `bb-os-active-char` is the active character. The link records stay in the shared keys the finance page reads (`bb-os-profiles`, `bb-os-queue:<token>`, `bb-os-state:<token>`, `bb-os-active`), and `bb-os-active` follows the active character's link, so the page needs no change. Notes and contacts live under the character id.

Migration, with nothing deleted: a link-only profile from before keeps working. If the phone holds the sheet the link's cached view names (same character id), the link attaches to it automatically; otherwise the player attaches it with one tap. Notes made before a character existed (or under an old link's key) are copied to the first character that opens them, or to the character the link is attached to; originals stay. Deleting a character drops only its link record, never the link's queue or cache. Disconnect removes the link, queue and cache after confirmation and keeps the character, notes and contacts.

Open: a character has one GM link at a time (a replaced link stays listed as unattached until removed).

## Status and owner rulings (2026-12-03, end of day)
Built and tested on PR #74: Notes, Contacts, Evidence (personal and GM-shared, with backup), Missions & Jobs, Mailbox (text), Maps (GM distribution, personal library, first-slice Live Map). Owner answers to every open question are recorded in `BLACKBOX-OS-APPROVED-DECISIONS.md` (rulings R1 to R12) and close the questions listed in the Mailbox and Maps documents. Next, in small blocks: Mailbox attachments (view or save), system notifications, fog-of-war reveal, players sharing their own maps, a player-facing clue type, and the Dead Zone Suppliers switch driven by the selected character's era. Inventory waits on the owner's inventory engine.

