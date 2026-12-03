# Blackbox OS — GM Command capability audit

Audit date: 2026-12-03. Audit only: no code was changed, nothing was rebuilt. Companion document: [BLACKBOX-OS-INTEGRATION-ROADMAP.md](BLACKBOX-OS-INTEGRATION-ROADMAP.md).

> **Reconciled 2026-12-03 with `docs/BLACKBOX-OS-APPROVED-DECISIONS.md` (owner approved D1 to D11).** Findings below are unchanged evidence from the audit baseline (`f3b7c7d`); where a statement about PR status or an open decision is now out of date, section 8 gives the current position. Approvals are decisions, not proof of implementation: no row's classification changed because of them.

## 1. Executive summary

GM Command already has a strong, tested foundation for **two of the twelve sections** (Financial and the Core half of Shop Online) and a working **player companion slice** (sharing server, per-character links, offline request queue, Android shell) that carries only those two. Everything else the player is supposed to see in Blackbox OS is either GM-side only, or does not exist yet.

| Result | Count of requirement rows (section 4) |
|---|---|
| VERIFIED (automated only, qualified in each row) | 26 |
| IMPLEMENTED — UNVERIFIED | 4 |
| PARTIAL | 18 |
| MISSING | 45 |
| BLOCKED | 2 |

The most important findings:

1. **The player page is a finance and shop page, not Blackbox OS.** `apps/blackbox-os-web/player.html` (262 lines, hand-written vanilla JS, titled "Cindrix Financial") shows banking, financing, orders and a shop. It has no character sheet, inventory, mailbox, evidence, notes, contacts, missions, maps, dice or settings page. The Android app (PR #71) bundles that same page unchanged.
2. **The sharing channel carries one filtered JSON view per character and one request endpoint.** `GET /api/state` returns `playerView()` (finance only), `GET /api/catalogue` returns a slim product list, `POST /api/request` takes a ≤64 KB envelope. There is no era, no calendar, no attachments or images, no push, and no revision/epoch. Photos, maps, evidence and mail attachments cannot travel on it as built.
3. **Two inventory models are about to exist.** Main has finance-ledger `Holding`s (`commerce.inventory`, written by marketplace delivery). Draft PR #68 adds an F17 `InventoryLedger` (lots, reservations, transfers, command IDs) that is **not merged and not connected to marketplace, finance or the character sheet**. Merging #68 as-is would create exactly the duplicate engine the guardrails forbid. This needs a decision before any inventory work (section 5, D1).
4. **Persistence on the player side is `localStorage` only.** That is fine for the finance queue and cached view. It is not suitable for photos, attachments, maps or evidence (about 5 MB per origin, strings only). An IndexedDB/file store is a prerequisite for Evidence, Maps, Mailbox attachments and Notes attachments.
5. **GM Command hosts the sharing server on Windows only** (`apps/gm-command/src-tauri/src/companion.rs`, desktop Tauri). There is no Android host, which matches the recorded decision that GM Command on Android waits until Windows is done. The requirement that GM Command "must support hosting the sharing server on Windows and Android" is therefore MISSING for Android.
6. **Missions & Jobs does not exist at all.** There is no job or mission record, no weekly generator, no application/assignment flow, no split-party or chain-of-command code. The calendar is a free-text date plus an integer day counter. Compensation rules for Signal Lost and Dead Zone are a canon question, not a coding question (BLOCKED, D3).
7. **The "existing Dead Zone Suppliers interface" could not be found** in either repository this audit can read. Blackbox-Protocol has the data (`data/dead-zone/supplier-branches.json`, `supplier-master-inventories.json`, plus `*.proposed.json` pricing, payments and operations). GM Command has no supplier UI and its extracted catalogue (`packages/rules/src/generated/market.json`) holds 945 Core products from 7 retailers and no Dead Zone supplier stock. Where the interface lives needs to be confirmed (D2).
8. **No native or browser-in-the-field runtime verification exists for anything.** All "VERIFIED" rows mean automated tests pass (Vitest in jsdom, one Rust loopback suite) and CI builds succeed. No APK has been installed, no Windows exe has been run against a phone, no real browser has joined over Wi-Fi.

## 2. How to read the classifications

- **VERIFIED**: implemented and covered by relevant automated tests that passed in this audit (section 3). It does **not** mean run on a device. A separate "Native runtime" note appears wherever device behaviour matters, and it is always **not performed** in this audit.
- **IMPLEMENTED — UNVERIFIED**: code exists, but its tests are missing, do not exercise the behaviour, or CI only proves it compiles.
- **PARTIAL**: part of the requirement exists. The row says what.
- **MISSING**: nothing implements it. Design documents, mockups and placeholder READMEs do not count (`packages/sharing-server`, `packages/synchronization`, `packages/mailbox`, `apps/blackbox-os-web/README.md` and `apps/blackbox-os-android/README.md` are "Planned" stubs).
- **BLOCKED**: cannot proceed until a named dependency or decision is resolved.

## 3. Repository, branch and test status

### 3.1 Repository

| Item | State |
|---|---|
| `main` | `f3b7c7d` "Consolidate Blackbox OS design and GM Command audit handoff". Last code merge is `f237cb6` PR #70 (marketplace checkout, custody, mailbox layer). PR #69 (finance foundation, dashboard, banking) merged earlier. The two newest docs-only commits on main had CI still running when checked; the last completed CI on a code commit, `f237cb6`, succeeded. |
| Open PR #71 `claude/project-thread-b87dzf` @ `665016f` | "Blackbox OS for Android: app shell bundling the player page". Ready for review, not draft. CI, Blackbox OS Android build, GM Command Windows build and both Character Creator builds all succeeded. Awaiting Jason's OK. |
| Open PR #68 `shared-inventory-engine` @ `d89b992` | Draft. "Shared inventory engine — F17 ledger foundation". Adds `packages/engines/src/inventory.ts` (92 lines) and `inventory.test.ts` (5 cases). CI success. Not merged, not wired to anything. |
| Open PR #67 `claude/project-thread-57mkla` @ `c5f0fba` | "v1 GM aids (GM-11 to GM-18), stress tracking and market tracker". CI success. Awaiting Jason's OK. Adds the GM-11 random tables (which include job-flavoured tables usable as template input, see Missions & Jobs). |
| Other remote branches | `chatgpt/campaign-accessibility`, `chatgpt/campaign-recoverable-deletion`, `chatgpt/campaign-versioned-persistence` (campaign hardening, Jason's area), `claude/creator-dashboard`, `claude/creator-save-flow`, `claude/creator-settings-dice`, `claude/initiative-modifier` (creator work, already merged or superseded by merged PRs). None touches Blackbox OS. |
| Another thread | Finishing Cindrix Financial CF-05 integration and privacy tests. This audit does not touch code, so it cannot conflict with that branch. |
| Branch for this audit | `claude/project-thread-sfetx8`, docs only. |
| Other repos | `Stormchyld2/dice-tray-standalone` is **not readable** from this session (GitHub access not enabled for it). The in-repo `packages/dice-tray` is documented as a copy of it at `f89ecc9` (ADR 0002); that was not diffed against the original. Blackbox-Protocol (`c4f74dd` checked out) is readable and is the rules source; its own `dice-tray/` app and `dice-tray-android.yml` / `dice-tray-windows.yml` workflows exist. |

### 3.2 Tests and checks run in this audit

All run on `origin/main` @ `f3b7c7d` after `npm ci` (Node 22):

| Check | Result |
|---|---|
| `npm run check` (svelte-check / tsc, all workspaces) | Passed. gm-command: 4130 files, 0 errors, 0 warnings. |
| `npm test`, `@blackbox/gm-command` | 240 passed (18 files) |
| `npm test`, `@blackbox/blackbox-character-creator` | 5 passed |
| `npm test`, `@blackbox/creator-ui` | 158 passed (24 files) |
| `npm test`, `@blackbox/dice-tray` | 134 passed (12 files) |
| `npm test`, `@blackbox/engines` | 267 passed (16 files) |
| `npm test`, `@blackbox/rules` | 10 passed, 4 skipped (the skipped ones need a Blackbox-Protocol checkout) |
| `npm test`, `@blackbox/shared-ui` | 3 passed |
| `BLACKBOX_PROTOCOL_DIR=<Blackbox-Protocol c4f74dd> npm run verify:rules` | 2 passed (extracted rules data matches the canonical source) |
| `cargo test` on `companion.rs` (copied unchanged into a scratch crate, `include_str!` path adjusted, std + `serde_json` only) | 5 passed. **This suite is not run by any repository workflow**: CI runs `check`, `test`, `build` only, and the Windows workflow runs `tauri build`, not `cargo test`. |
| `npm run build` | Not re-run locally; covered by CI on `f237cb6`. |
| GitHub Actions | Read, not triggered. Latest CI and Windows builds on the latest code commit succeeded. The Android APK build on PR #71 succeeded (run 47141956018, includes "Initialise the Android project", cleartext-LAN patch, "Build the APK", unsigned or keystore signing, draft release). |

Total passing automated tests in this run: **817** (plus 5 Rust). Every one of them is headless. Nothing was executed on Android, in a mobile browser, or on a Windows desktop session.

**Environment limitations:** no Android SDK or emulator, no display, no second device on a LAN; `dice-tray-standalone` unreadable; Windows exe not runnable on this Linux container.

## 4. Capability matrix

Format per row: requirement → class → evidence. Evidence uses `path` (symbol) and test names. SHAs: main `f3b7c7d`, #71 `665016f`, #68 `d89b992`, #67 `c5f0fba`.

### 4.0 Cross-cutting platform and sharing

| Requirement | Class | Evidence |
|---|---|---|
| Local sharing server hosted by GM Command on Windows | IMPLEMENTED — UNVERIFIED | `apps/gm-command/src-tauri/src/companion.rs` (`Server::start/publish/take`, std `TcpListener`, `0.0.0.0`, port 8788 preferred then OS pick); Rust loopback tests pass (5), but are not in CI and no Windows runtime test with a phone. Commands `companion_start/stop/publish/catalogue/take` in `src-tauri/src/lib.rs`. Off until the GM turns it on (`companion.svelte.ts`). |
| Sharing server hosted on Android | MISSING | `companion.rs` is desktop Tauri code; GM Command on Android is deferred by decision (2026-11-30). Nothing builds GM Command for Android. |
| Android app bundles the shared player interface and launches offline | IMPLEMENTED — UNVERIFIED | PR #71: `apps/blackbox-os-android` (Tauri 2, `frontendDist`) bundles `player.html`; CSP allows `connect-src http:`. APK builds in CI. Never installed or launched on a device; offline launch unverified. |
| Browser users reach the interface through the sharing server | IMPLEMENTED — UNVERIFIED | `GET /` serves `PAGE = include_str!("player.html")`; `page_is_public_but_data_needs_a_token` passes. No real browser on a real LAN; plain-HTTP offline relaunch not guaranteed (spec says so). |
| QR or manual join | PARTIAL | Manual: link or key plus address (`addProfile`, companion test "adding a pasted link signs in…", "a bundled copy … connects to a typed GM address and key"). QR: MISSING (no QR code anywhere in the repository). |
| Per-character authorization, server-side filtering | VERIFIED (finance only) | Token→character map in Rust; request attributed to the token, never the body (`requests_are_attributed_to_the_token_not_the_body`, companion test "a spoofed character id is rejected"); `playerView` tests "never includes GM-only notes…", "one character's view contains none of another character's…". Applies to finance and orders only because nothing else is projected yet. |
| Persistent per-profile cache and queue; confirmed state separate from pending | VERIFIED (headless) | `player.html` keys `bb-os-queue:<token>`, `bb-os-state:<token>` in `localStorage`; companion tests "keeps requests offline, survives a restart, sends once…", "several characters live side by side with their own queue and cached view", "removing a profile wipes its stored data". Pending list shown apart from balances. |
| Stable request IDs, duplicate-safe replay | VERIFIED | Client `rid()` IDs; `applyRequest` records acks in the ledger, so a replay answers `duplicate` even after a restore (`mailbox.test`: "a replayed request gets a duplicate answer… even after a restore", "a rejected request is remembered…"). |
| Reconnect behaviour | VERIFIED (headless) | Unacked requests are re-sent every sync; "a failed save leaves the ledger untouched and the player's request is retried until it lands once". `syncAll` every 3 s also flushes other profiles in the background. |
| Revision/epoch, stale snapshot marking | PARTIAL | Only `baseVersion` on early settlement (`stale` ack). Views carry `cycle`, no revision/epoch, and the page shows "Last confirmed … at" but does not mark a cached view stale beyond the offline notice. |
| Era resolution (character era, campaign era, last confirmed era, mismatch flag) | MISSING | `playerView` has no era; the page never shows or caches one; `storefrontOpen(l, era)` is checked on the GM side only. `docs/BLACKBOX-OS-ERA-SELECTION.md` is design only. |
| Campaign calendar in the shared view | MISSING | `Campaign.calendar` ({date: free text, day: int}) is not projected. |
| Push or live updates | MISSING | Client polls every 3 s, GM applies every 2 s (`setInterval`). Acceptable for finance; Live Map needs a decision (see Maps). |
| Attachment/image transport | MISSING | `MAX_BODY` is 64 KB; no binary endpoints; no asset endpoint. |
| No mandatory internet, cloud or account | VERIFIED | `offline.test.ts` (GM Command) rejects external URLs and network calls; the sharing server is std-only and binds the LAN. The player page makes only same-origin or typed-address requests. Offline test does not yet cover `player.html`. |
| macOS host, iOS browser | MISSING (future, per spec) | Not started; out of scope for the first blocks. |

### 4.1 Characters

| Requirement | Class | Evidence |
|---|---|---|
| Character creation, five-page sheet, pregens, Quick NPC, occupations, aging, equipment, encumbrance (shared rules) | VERIFIED | `packages/creator-ui` (24 test files, 158 tests), `packages/engines` (`character`, `equipment`, `encumbrance`, `training`, `age`, `advancement`, `conditions`), `packages/rules` (352 occupations, 550 competencies, verified against Blackbox-Protocol `c4f74dd`). Native: creator Windows and Android builds succeed in CI only. |
| Standalone creation in Blackbox OS (no GM link) | PARTIAL | The creator exists as its own Tauri app (`apps/blackbox-character-creator`, Android workflow `character-creator-android.yml` builds an APK, runtime not performed). Blackbox OS itself cannot create or hold a character: `player.html` refuses to do anything without a GM link ("Not synced with GM Command yet. Connect once first."). The master spec asks to verify the standalone workflow against the existing creator; the integration route (embed `creator-ui` in the OS shell vs hand off a character file) is undecided (D4). |
| Character as sign-in identity, multiple profiles, switch, remove with confirmation | VERIFIED (headless) | `profileBar`, `addProfile`, `removeProfile`; companion tests listed above. |
| GM-issued link, link revocation | VERIFIED | `Companion.regenerate`; test "a new link revokes the old one immediately". Tokens persist in GM Command `localStorage` (`blackbox-gm-command:companion-tokens`) and are not part of campaign export. |
| Character sheet visible to the player in Blackbox OS | MISSING | `playerView` carries finance only; `player.html` has no sheet view. `packages/sheet-ui` (`CharacterSheet.svelte`) is reusable but is Svelte, and the player page is not a Svelte build (see 4.6). |
| Connected profile receives its sheet and updates from GM Command | MISSING | No character projection exists. GM Command holds sheets in `characters.svelte.ts` / `sheet-ui` store; `pcRows()` links campaign PCs to finance profiles by id. |
| Character-sheet era vs campaign era mismatch shown | MISSING | See 4.0, era resolution. |

### 4.2 Inventory

| Requirement | Class | Evidence |
|---|---|---|
| Shared F17 inventory engine (lot/SKU identity, reserve/release/consume/transfer, idempotent command IDs, revision check) | PARTIAL | **Not on main.** PR #68 `inventory.ts`: `applyInventoryCommand`, `validateInventory`, `carriedWeightOz`; 5 tests pass in CI. Missing for the spec: equip, use, reload, drop, condition changes, named storage as a modelled concept (it has `locationId` only), weapon/ammunition link, persistence, authorization (`ownerId` is data, nothing authenticates an actor), campaign wiring. |
| Character equipment and carry rules | VERIFIED | `packages/engines/src/equipment.ts`, `encumbrance.ts` (`equipment.test`, `encumbrance.test`, `f17a.test`), sheet pages 3 and 5, `encumbranceSheet.test`. These operate on the sheet's own equipment list. |
| Marketplace purchase → inventory | PARTIAL (works for purchases; conflicts with #68) | `marketplace.ts` `confirmCheckout`, `advanceOrder`, `heldBy`; ledger type `Holding` (instance id, productId, qty, custody) in `commerce.inventory`. Tests: `market.test` "dispatch and delivery grant the item once; cancel refunds before dispatch". This is a second, finance-owned holdings list. |
| Marketplace holdings ↔ character sheet equipment ↔ F17 lots reconciled | MISSING | Three models (sheet equipment, `Holding`, #68 `InventoryLot`) with no mapping between them. |
| Player inventory UI (equipped, weapons, supplies, storage, inspect, weight, condition) | MISSING | The page lists "Orders and items" read-only (name, qty, custody). |
| Equip/use/reload/transfer/move/drop as authoritative requests | MISSING | `RequestKind` is `deposit | withdraw | transfer | settle-early | checkout` only. |
| Offline queue for inventory actions | MISSING | The queue mechanism exists and is generic; no inventory request kinds. |

### 4.3 Mailbox

| Requirement | Class | Evidence |
|---|---|---|
| Request/acknowledgement protocol (technical envelopes) | VERIFIED | `packages/engines/src/mailbox.ts` (`Envelope`, `applyRequest`, `resolvePending`, `playerView`), 14 cases in `mailbox.test.ts`. **Naming warning:** this is the *technical envelope* layer, not player correspondence. `packages/mailbox` is an empty "Planned" stub. |
| Inbox, Sent, Outbox, Drafts, compose, reply, forward, archive, delete, search | MISSING | No message model anywhere. |
| Private PC-to-PC delivery without GM approval | MISSING | The only player-to-player path is money transfer (`transfer`, requires consent, `recipients` lists names only). |
| GM and NPC/organization correspondence, system notifications, financial statements | MISSING | Order states and history rows exist but are not messages; no statement document. |
| Attachments (photos, maps, evidence, briefings) | MISSING | Transport limit and storage limit (4.0). |
| Offline drafts and outbox | MISSING | Generic queue only. |
| In-game delivery restrictions by era | MISSING | `eraServices` governs finance only. |

### 4.4 Shop Online

| Requirement | Class | Evidence |
|---|---|---|
| Canonical product records with stable SKU ids | VERIFIED | `market.json` 945 products, 7 retailers, `SKU-xxxx` ids, source commit `f0f2bf2` of `notes/MARKET-PRODUCTS.json`; `marketplace.test`, `market.test` "lists the canonical catalogue, searches it and filters by seller"; rules verification passed. |
| One SKU offered by several retailers (seller offers separate from canonical product) | PARTIAL | **Correction (2026-12-03):** an earlier version of this audit counted this as verified. It is not. `Product` (`marketplace.ts`) carries a single `retailer`, stock is keyed `retailer|id`, and a cart line names only a product id, so each of the 945 products belongs to exactly one seller. Blackbox-Protocol's expanded catalogue has 2,274 products and 2,360 listings, which needs a seller-offer layer (retailer, SKU, price, stock, availability) beside the canonical product. Protocol's own reconciliation note records the same gap. |
| Cart quote, tax, shipping, stock reservation, debit/cash payment | VERIFIED | `quoteCart`, `confirmCheckout` (`marketplace.test`; `market.test`: debit purchase, cash purchase, short cash refused). |
| Financing, GM approval for restricted goods, order lifecycle, cancel/return | VERIFIED | `market.test`: financed vehicle, approvals "waits on the dashboard until approved", dispatch/delivery once, cancel refunds. |
| Player shop page (search, cart, pay with, place order) | VERIFIED (headless), PARTIAL against spec | Companion test "orders from the phone: search, cart, confirm, then the GM loop debits the bank and records the order". Spec gaps: no retailer or category browsing, filters, saved items, product images or descriptions, availability or stock display (slim catalogue is `id, name, retailer, priceCents, department`), results cap 15. |
| Era routing: Core store, Signal Lost placeholder, Dead Zone suppliers | PARTIAL | Engine: `storefrontOpen` (core open by default, others closed unless GM opens; `market.test` "storefronts are offline outside Core unless the GM opens them"). Player side: no era known, always labelled "Cindrix Marketplace", no placeholder pages. |
| Offline catalogue, persistent cart, purchase queue | PARTIAL | Catalogue cached (`bb-os-cat`, shared across profiles, fetched once and never refreshed once non-empty). Queue persists. **The cart is in memory only** (`cart = []` on `activate`; reset on restart and profile switch). |
| Reconnect revalidation, changed-price handling, no silent acceptance | PARTIAL | GM-side revalidation exists (`confirmCheckout` recomputes). The player confirms an items-only total ("tax and shipping are added when GM Command confirms") and receives an accepted/rejected ack; there is no "price changed, confirm again" status and no `action required` state. |
| Core resale page (eBay/Amazon style), Signal Lost resale, Dead Zone trade/barter board | MISSING | No listing, offer, counteroffer, reservation or settlement code. Depends on the inventory decision (D1) and several unsettled rules points listed in `BLACKBOX-OS-SHOP-TRADE.md`. |
| Dead Zone Suppliers interface and catalogue brought in as-is | BLOCKED | Interface not found in either repository (D2). Data exists in Blackbox-Protocol (`data/dead-zone/*`, several `.proposed.json`). The extractor (`packages/rules/src/market.mjs`) reads Core `MARKET-PRODUCTS.json` only. Region/settlement navigation and settlement inventories have no GM Command code. |

### 4.5 Financial

| Requirement | Class | Evidence |
|---|---|---|
| Authoritative finance ledger and engines (cash, bank, journal, agreements, installments, repossession, residual) | VERIFIED | `financeLedger.ts` (591 lines), `financing.ts`; `financeLedger.test`, `financing.test`, GM `finance.test` (about 25 cases incl. restart, export/import, per-campaign isolation, failed-save rollback, legacy schema 2 migration). |
| GM dashboard, character finance modal, banking, repo flow | VERIFIED | `FinanceView/FinanceModal/RepoDialog`, `finance.test`. |
| Deposit, withdrawal, character transfer, early settlement, history from the player page | VERIFIED (headless) | Companion tests "changes nothing until GM Command confirms…", "sends money to another character by name…". |
| Account overview with confirmed vs pending | VERIFIED (headless) | Balances come from the last ack'd view; pending kinds listed separately (`data-testid="pending"`). |
| Statements | MISSING | History table only. |
| Eligible early repayment | VERIFIED (headless) | `settleEarly`, stale-version path in `mailbox.test`. |
| No savings accounts | VERIFIED | No savings code exists. |
| Era routing: Cindrix Financial / Signal Lost restrictions / Dead Zone Wallet | PARTIAL | `eraServices`: Core all on; Signal Lost no new financing; Dead Zone no banking, no financing, no collection. Wallet UI with currency holdings and history: MISSING. The player page shows banking regardless of era except an "unavailable" notice when funds are inaccessible. Currency holdings per era (`currency` exists on `JournalEntry`) are not surfaced. |
| No independent OS ledger | VERIFIED | The page only displays views and submits envelopes; the ledger is written only through `runFinance` (persist first). |

### 4.6 Dice Tray

| Requirement | Class | Evidence |
|---|---|---|
| Existing tray reused, not rewritten | VERIFIED | `packages/dice-tray` (ADR 0002), real single D100 (`d100Theme.test`, `d100Ray.test`, `quickRoll.test`), 134 tests; used by `DiceTrayModal` in GM Command. Original `dice-tray-standalone` unreadable here, so "identical to standalone" is not re-verified. |
| Present in Blackbox OS (Android shell and browser page) | MISSING | `player.html` has no dice. The tray is a Svelte, three.js and WASM package built by Vite; the player page is a single hand-written HTML file embedded with `include_str!`. Bundling the tray means the OS front end needs a real build. This is the main architecture decision for the OS UI (D5). |
| Android WebView compatibility, offline operation | IMPLEMENTED — UNVERIFIED | The standalone Android tray builds in Blackbox-Protocol CI (`dice-tray-android.yml`); the Blackbox OS WebView with the tray is untested. WebGL and WASM under the Tauri Android WebView with a custom CSP are unverified. |
| Roll history or sync (only if an approved contract exists) | PARTIAL | `integration/rollRequests.ts`, `sessionHistory`, `visibility` exist in the package; no transport to the GM. Not required by the spec. |

### 4.7 Evidence

| Requirement | Class | Evidence |
|---|---|---|
| GM evidence records with reveal flag, attachments | PARTIAL | `handouts` collection (`title`, `revealed`, `body`, `images`), `clues`; images in IndexedDB, 12 per handout, embedded in export (`handoutImages.ts`, `handoutImages.test`). No folder, case, audio or document types. |
| GM distribution to specific characters, undiscovered evidence filtered before transmission | MISSING | No evidence projection; no per-character targeting (`revealed` is global). The GM-only filter rule exists in `GUARDRAILS.md` but is only implemented for finance and for the campaign file player export (PR #44, `campaign.test`). |
| Player repository, folders, annotations, personal records | MISSING | |
| In-app camera capture and file import | MISSING | No camera code. Native route needs a Tauri camera/file plugin on Android; browser `getUserMedia` needs a secure context and will not work on plain-HTTP LAN, so `<input type="file" capture>` is the fallback the spec already allows. |
| Offline local copies, profile isolation, explicit sharing | MISSING | Needs the binary store (4.0). |

### 4.8 Notes

| Requirement | Class | Evidence |
|---|---|---|
| Rich-text GM notes with autosave | VERIFIED (GM only) | `notes.svelte.ts`, `NotesModal`; one note per GM device in `localStorage`. |
| Player notebook (folders, Markdown, pinned, search, attachments, links, Session Journal folder, share via Mailbox) | MISSING | The creator has a plain notes box (`NotesScreen.svelte`, character notes printed on page 1). Not a notebook and not in the OS. Reuse is limited to sanitising and searching ideas; the data model is new but small. |
| Offline editing and profile isolation | MISSING | Mechanism available (per-token storage keys). |

### 4.9 Contacts

| Requirement | Class | Evidence |
|---|---|---|
| GM NPC records with a who-knows flag | VERIFIED (GM only) | `npcs` collection: `visibility` (`gm` default / `players`), `faction`/`factionId`, `standing`. Player-export leak of GM-only faction data fixed (PR #44, CT-06). |
| GM-shared contacts to players, personal contacts, labels, mailbox hand-off, camera attach | MISSING | No contact projection or player model. `NPC` records have no portrait/contact-detail/occupation-known fields separate from GM-only fields (`notes` mixes motive, boundary, leverage), so a projection must be an explicit allow-list, never a field subtraction. |
| Dead Zone settlement directory | MISSING | Depends on supplier and settlement data (D2). |

### 4.10 Missions & Jobs

| Requirement | Class | Evidence |
|---|---|---|
| Job or mission record (create, edit, publish, withdraw, expire) | MISSING | `threads` is a free-form plot-thread collection (title/notes), not a job. No job type anywhere. |
| Public contracts, private/targeted distribution, group assignments, personal objectives | MISSING | |
| Applications, acceptance, assignments, progress, completion | MISSING | |
| Recurring employment without manual reposting | MISSING | |
| Automatic two random jobs per in-game week | MISSING | No generator, no template set, no week boundary logic. |
| Campaign calendar as the clock | PARTIAL | `Campaign.calendar` is `{date: string (free text), day: int}` with a "Next day" button (`CalendarSection.svelte`); it "applies no era change or clock rules (F11 owns elapsed time)". An integer day counter is enough to derive weeks, so no new calendar model is required, but the free-text date means in-game weekdays are not computable. Finance has its own monthly `cycle` (`advanceTo`), not linked to the calendar day. |
| Duplicate-safe generation on save/load/reconnect/replay, multi-week advance | MISSING | Needs a persisted "generated through week N" watermark. The finance ledger shows the pattern (`advanceTo` processes each elapsed cycle once, in order, and ignores backward moves; tested). |
| Era, region, settlement and economy-appropriate templates, grounded in canonical occupations | PARTIAL | 352 occupations with setting and family are extracted (`occupations.mjs`); GM-11 random tables with job-flavoured entries exist only on open PR #67. No settlement or region economy data in GM Command (`Campaign.location` is a string). |
| Split-party time, chain of command | MISSING | No code references either concept. |
| Compensation into the ledger (Core) | PARTIAL | Reusable primitive: `adjustBalance` (request id, cash or bank, delta, reason) and `deposit`. Core has net monthly income bands by occupation (`creator-ui/src/lib/income.ts`, F18A); the rules give Signal Lost and Dead Zone **no** dollar income. |
| Compensation outside Core (Signal Lost, Dead Zone) | BLOCKED | Canon decision D3; no code should guess it. |
| Player Missions & Jobs board, offline reads, queued applications | MISSING | |

### 4.11 Maps

| Requirement | Class | Evidence |
|---|---|---|
| GM map library: nesting, pins, categories, tags, era, search, GM-only pins, reveal flag | VERIFIED (GM only) | `maps.svelte.ts` (327 lines), `MapsView/MapsPanel/MapsModal`, `maps.test`; PRs #23, #24 merged. |
| Hidden maps and GM-only pins never transmitted | VERIFIED for casting | `castMap` sends the raw clean image only and refuses hidden maps (`castProblem`); `cast.test`. No other map transmission exists, so there is nothing else to leak yet. A baked-in image can still contain GM-only drawing; the spec's "hidden layers" would need layers (Maps item 3, not built). |
| Authorized distribution to individual characters or the party, updates, reveal | MISSING | Cast is one image to one screen (`cast_server.rs`, separate server with its own random key, raw image, no pins), not per-character. |
| Player library, import, camera capture, pan/zoom/rotate, personal annotations, routes, links, folders, offline | MISSING | Needs the binary store (4.0) and a map viewer. A viewer exists in GM Command (`MapsPanel`) but is GM-tooling. |
| Live Map synchronized to player devices | PARTIAL | The cast Wi-Fi page already shows the GM's currently shown image to LAN viewers behind a session key (built, never tested on a real TV or phone per `docs/v1/PUNCH-LIST.md`). Synchronised zoom/pan (Maps item 5) and fog (item 6) are not built. Whether Live Map rides the existing cast page, the companion server, or both is undecided (D6). |
| Layers/floors, map-note search | MISSING | Maps follow-up items 3 and 4, paused by Jason on 2026-12-01. |

### 4.12 Settings

| Requirement | Class | Evidence |
|---|---|---|
| Profile add/switch/remove with confirmation, per-profile cleanup | VERIFIED (headless) | Companion tests; `confirmDialog`. |
| Connection status, last sync, pending count, errors | PARTIAL | Single status line plus toasts (`#sync`). No manual reconnect/disconnect control, no error log. |
| QR connect | MISSING | |
| Preferences (light/dark, text size, notifications, sound, reduced motion) | MISSING | The page has one fixed dark theme. GM Command has its own Settings dialog (`SettingsDialog.svelte`, `settings.svelte.ts`), GM-side only. |
| Storage and data (usage, backup/restore without duplicating transactions, import/export) | MISSING | Replay-safety on the GM side is verified, so a restored queue cannot double-apply; the player-side backup and restore UI does not exist. Clear-cache-keeps-records is a design point that matters once personal records exist. |
| Information (version, guide, credits, licences) | MISSING | |

## 5. Findings

### 5.1 Existing engines and reusable components (reuse, do not duplicate)

| Asset | Where | Reuse for |
|---|---|---|
| Finance ledger, financing, banking, journal, repossession | `packages/engines/src/financeLedger.ts`, `financing.ts` | Financial, Shop settlement, job pay (`adjustBalance`), Dead Zone Wallet (era service flags already model it) |
| Marketplace and order lifecycle | `marketplace.ts` | Shop Online, resale settlement |
| Request/ack protocol, `playerView` projection pattern | `mailbox.ts` | Template for every other projection and request kind (idempotence, token attribution, filtered view) |
| Sharing server | `companion.rs`, `companion.svelte.ts` | Extend with more views and endpoints; do not fork |
| Per-profile queue and cache | `player.html` (`BBPlayer.start`) | Generalise to more request kinds |
| Rules data and extractor with verification | `packages/rules` | Occupations, competencies, equipment, market; anything new is added through `sources.mjs`, not typed in |
| Character sheet, creator, quick NPC, pregens | `packages/creator-ui`, `sheet-ui`, `engines` | Characters |
| Dice tray | `packages/dice-tray` | Dice Tray |
| Maps, handouts, image store, cast | `maps.svelte.ts`, `handoutImages.ts`, `cast_server.rs` | Maps, Evidence |
| Shared UI tokens and modal | `packages/shared-ui` | Any new Svelte front end |
| Android build workflow | `.github/workflows/blackbox-os-android.yml` (PR #71) | Android packaging |

### 5.2 Security, persistence and synchronisation findings

1. **Filtering is by construction and works where it exists.** The Rust server never sees a campaign; it stores only the view GM Command published. The finance projection is an allow-list. Every future projection (evidence, contacts, maps, missions) should copy this pattern and be tested with a second character present.
2. **Plain HTTP on the LAN with a bearer token.** Anyone on the same Wi-Fi who can observe traffic can read a token. This matches the approved local Wi-Fi/hotspot design; there is no TLS. Worth a line in the GM-facing help, not a redesign.
3. **Token in the URL query (`?t=`).** The page strips it with `history.replaceState` after adding the profile, but it still reaches server and browser history on first open. The header form is already supported; the QR/link should keep working but the page should prefer the header. Low severity, easy to leave.
4. **`Access-Control-Allow-Origin: *`** (PR #71) is needed because the bundled app is a different origin. It is safe only because tokens are headers, not cookies; the test `a_bundled_app_on_another_origin_can_preflight_and_still_needs_a_token` states exactly that. Keep it that way.
5. **Server limits:** 64 KB request body, 500-request inbox cap (503 when full; clients keep and retry), thread-per-connection with no cap, no rate limiting, 5 s read timeout. Fine for finance; the body limit blocks every attachment feature until an upload path exists.
6. **GM-side inbox is in memory.** If GM Command exits between `take` and the persisted apply, the player still holds the request (it is removed only when the ack arrives), so nothing is lost. This is a good property and must be preserved for new request kinds.
7. **GM applies requests only while the app is open and the companion is on** (2 s timer). The companion is not auto-started; `on` is not persisted. Players see "Offline" when GM Command is closed, which is correct, but a GM who forgets to start sharing looks the same as a network fault.
8. **Player storage is `localStorage`, one JSON string per key**, with every write wrapped in try/catch that silently ignores failure (`save()`), so a full quota loses a queue write without telling the player. Acceptable at current volume; unacceptable once drafts and notes exist.
9. **The cached catalogue is never refreshed** after the first successful load (`loadCatalogue` returns if `catalogue` is set), so price or stock changes never reach a cached copy. Related to the changed-price requirement.
10. **Stale views:** no revision or epoch. A reconnecting client replaces its cache with whatever the GM has, which is correct for finance, but the "last confirmed state vs pending" contract in `BLACKBOX-OS-MASTER-SPEC.md` asks for revision-aware replay across several domains.
11. **No runtime verification:** the Rust server tests are not in CI; the player page is tested only in jsdom with a fake fetch and a fake storage (`companion.test.ts`); Android WebView storage persistence across app restarts and OS process kills is unverified.

### 5.3 Android and browser limitations (known, not tested)

- Browser offline launch over plain HTTP is not guaranteed (spec); only the Android bundle must launch offline.
- Browser camera capture needs a secure context; LAN HTTP is not one. File-input capture is the fallback.
- Android WebView needs cleartext allowance for the GM host (done by a CI patch step, not committed source: the Android project is generated in CI). That patch and the generated manifest were not inspected on a device.
- Android background behaviour (queue flush while the app is suspended) is not designed; the page flushes only while open.
- `localStorage` quotas and WebView storage eviction policy differ between Android WebView, Chrome, Safari.
- GM Command hosting on Android is not built, and the std-only Rust server has never been compiled for Android.

### 5.4 Outstanding dependencies and decisions

| ID | Decision or dependency | Needed by |
|---|---|---|
| D1 | Which model is the inventory authority: finance `Holding`s, the F17 ledger (#68), or the sheet's equipment list? Recommendation in the roadmap: make the F17 ledger the single authority, migrate `Holding` delivery onto it, and project it to the sheet. Do not merge #68 into a state where both coexist unreferenced. | Inventory, Shop resale, order fulfilment |
| D2 | Where is the "existing Dead Zone Suppliers interface"? Not in GM Command or Blackbox-Protocol. Need a link or a decision to build it from `data/dead-zone/*` (several of which are marked proposed). | Dead Zone shop, Wallet, directory |
| D3 | Job compensation outside Core: the rules give Signal Lost and Dead Zone no dollar income. What is paid (supplies, barter, currency)? This is a canon decision; code must not invent it. | Missions & Jobs |
| D4 | Standalone creation: embed the creator UI in the OS or exchange character files with the existing creator app? | Characters |
| D5 | Player front-end architecture: keep the hand-written single `player.html` or move the OS to a Svelte/Vite build (needed for `dice-tray`, `sheet-ui` and `shared-ui` reuse; the Android shell today only copies the page with `build.mjs`, so a Vite build is new there and in the Android workflow). | Dice Tray, Characters, every new section |
| D6 | Live Map transport: reuse the cast page, or add a map view to the companion server (affects hidden-information handling and polling cost). | Maps |
| D7 | Binary store on the player side (IndexedDB wrapper) and an upload/download path on the server for images and attachments. | Evidence, Maps, Mailbox, Notes, Contacts |
| D8 | Merge status of PRs #67, #68, #71 (awaiting Jason). #71 is the packaging base for everything in the roadmap. | Blocks 1 onward |
| D9 | Core resale unsettled points listed in `BLACKBOX-OS-SHOP-TRADE.md` (item counteroffers, visibility, NPC participation, reservation semantics). Flag only when that block starts. | Resale |

## 6. Appendix: row counts

95 rows in section 4 (including the cross-cutting table). Rows with a split label are counted once: "VERIFIED (headless), PARTIAL against spec" counts as PARTIAL; "VERIFIED (GM only)", "VERIFIED (finance only)" and "VERIFIED for casting" count as VERIFIED because the qualifier states the limit; "MISSING (future, per spec)" counts as MISSING.

## 7. Review of recently committed documentation (ChatGPT, 2026-12-03)

Reviewed as documentation only, never as completed functionality. Read: all twelve `docs/BLACKBOX-OS-*.md` files and the master spec in GM Command (committed 10:41 to 11:01 EST), the later `docs/BLACKBOX-OS-HOME-SCREEN.md` (`79dc60f`, 11:11 EST, added after this audit began), and the Blackbox-Protocol commits of the same day: banking approval and reconciliation (`c24ee0f`, `f0f2bf2`, `notes/CINDRIX-FINANCIAL-SOFTWARE-HANDOFF.md`, F18/F18A/F18B edits) and retail expansion R6 to R10 (`c4f74dd`). No code behaviour changed in any of them. Every one of them says "implementation pending" or "unverified"; none claims otherwise.

**Consistent with the master spec and the code**
- The twelve section documents agree with the master spec on scope, privacy, offline, GM authority and "reuse, no new mechanics".
- The home screen lists nine icons plus a three-item dock (Mailbox, Contacts, Settings), which is exactly the twelve sections.
- The Protocol banking handoff (CF-01 to CF-05) matches what #69 and #70 built (deposit, withdraw, transfer, debit purchase, history, token-attributed requests). CF-05 tests are the other thread's work.

**Conflicts, stale statements and gaps found**
1. **The canon catalogue has moved ahead of GM Command.** Blackbox-Protocol `c4f74dd` adds `notes/RETAILER-REGISTRY.json` (16 approved retailers) and an integrated catalogue `MARKET-CATALOGUE-R6.json` (2,274 products, 2,360 listings: one product, several retailer listings, which matches the "one SKU across retailers" requirement) plus `MARKET-RETAIL-ACCESS-R10.json`. GM Command extracts the older `notes/MARKET-PRODUCTS.json` (945 products, 7 retailers, `market.json` source commit `f0f2bf2`). The new files are labelled "Integrated authoring catalogue; not released", `public_checkout: false`, 1,244 listings with unknown availability and 1,415 with unknown reference stock. So the shop must not switch yet; this is a dependency (D10) and a reason the Dead Zone data (`*.proposed.json`) is also not ready as-is. The extractor (`packages/rules/src/market.mjs`) hard-codes the old source and the 7-retailer shape.
2. **Home-screen widgets need data nothing projects.** Profile widget: occupation and era (not in the view), "Condition Rating" (I found **no definition of this term** in Blackbox-Protocol docs/rules or in code; needs a canonical definition or a different label, D11), available funds (exists: `accessible`), carried weight (engine exists, not projected), connection state (exists as the sync line). Campaign clock: the calendar holds a free-text date and a day number with **no time of day**, so "in-game date/time" is only partly possible (PARTIAL). Per-icon unread/action counts scoped to the character: MISSING, and depend on Mailbox, Evidence, Missions and order states.
3. **Native Back, Home and Recents, native notifications:** none exist; the Android shell has no notification plugin, no back-button handling and no insets handling (`lib.rs` is the default Tauri builder). All MISSING. The home screen document correctly claims nothing.
4. **Dead Zone currency model is not settled in the docs.** `BLACKBOX-OS-FINANCIAL.md` says Dead Zone "uses Wallet with applicable currency holdings"; the Protocol handoff (Block 5) says Dead Zone disables conventional loans and collection and lets the GM run "local credit/barter separately", and the engine sets Dead Zone banking off. Consistent in direction, but no document defines Wallet contents; this reinforces D2 and D3.
5. **Master spec wording to correct.** It lists "companion #70" as a historical reference; the companion server and player page are in code merged through #70 and the Android shell is #71 (not mentioned). Also it says "implementation status unverified", which this audit confirms.
6. **Repository documents that now mislead.** `ROADMAP.md` Blocks 04 and 05 and `docs/v1/PUNCH-LIST.md` say Blackbox OS, sync and the mailbox are "Not started"; the code has a working finance companion. `packages/sharing-server`, `packages/synchronization`, `packages/mailbox` and the two `apps/blackbox-os-*` READMEs are "Planned" stubs while the real sharing server lives in `apps/gm-command/src-tauri/src/companion.rs`. A later reader (or assistant) will look in the wrong place. Recommended: a one-line pointer in each stub and an updated Block 04/05 paragraph, as a docs-only change.
7. **Open design points the documents themselves flag** and the audit agrees are unresolved: Core item-based counteroffers, listing visibility and NPC participation, reservation semantics (`BLACKBOX-OS-SHOP-TRADE.md`); named storage locations "proposed, not approved" (master spec); Signal Lost resale presentation. None blocks an early block.
8. **Documentation that asks for things the transport cannot do yet:** camera and attachments over a 64 KB request cap; browser camera on plain HTTP; "browser offline launch" (the spec already concedes this). Covered in 4.0 and 4.7.
9. **The `chatgpt/` branches** (`campaign-accessibility`, `campaign-recoverable-deletion`, `campaign-versioned-persistence`) contain campaign-persistence code, not Blackbox OS documentation; not reviewed beyond confirming they do not touch the companion or engines. Campaign persistence versioning will interact with any new campaign fields (jobs, messages, evidence targets), so J1 and B7 must rebase on whatever lands there.

New decisions: **D10** when the 16-retailer catalogue is released and who triggers the re-extraction; **D11** the canonical meaning of "Condition Rating" for the home widget.

## 8. Reconciliation with the approved decisions (2026-12-03)

Current repository position: `main` is `89c13ab` (decision record), which includes **PR #71 merged** as `faa1277` (Android shell plus `blackbox-os-android.yml`) and the final home-screen scope (`a1c5522`). Test-merging the current main into the open branches shows that **#67 conflicts** in `packages/rules/src/generated/reference.json` and **#68 conflicts** in `packages/engines/src/index.ts`; both need reconciliation and fresh CI before merging, in the order #67 then #68 (D8).

| ID | Approved decision | Effect on this audit | Still unresolved or unverified |
|---|---|---|---|
| D1 | F17 is the single inventory engine; migrate existing holdings and equipment without loss | Resolves the three-model conflict in 4.2 in favour of #68's ledger. Row classes unchanged (still PARTIAL/MISSING). | Migration of finance `Holding`s and sheet equipment is not written; needs a lossless-migration test. |
| D2 | Reuse existing Dead Zone Suppliers interface and canonical data; Core and Signal Lost open a native retailer directory whose cards open storefronts in a simulated in-universe browser (no external browser); Dead Zone uses regional and settlement directories with no browser chrome | "As-is" is now approved, but the 4.4 BLOCKED row **still stands: the interface was not found** in GM Command or Blackbox-Protocol. Retailer directory and simulated browser are MISSING. | Owner must point to the interface's location, or confirm that the data in `data/dead-zone/*` (several `.proposed.json`) is the "existing" asset. |
| D3 | Core pays conventional currency; Signal Lost currency, goods, services or combinations; Dead Zone local currency, goods, services or barter; GM specifies compensation; settle through shared inventory and finance | The 4.10 row "Compensation outside Core" changes from BLOCKED to PARTIAL: the rule is decided (GM-specified), but non-currency settlement depends on F17 (B4) being the settlement path. | Goods and barter compensation needs the inventory engine; no economic rule is invented. |
| D4 | Integrate the existing Character Creator and sheet as-is, shared components, standalone creation and import, multiple profiles | Resolves the 4.1 standalone-creation route: embed `creator-ui`/`sheet-ui`, do not build a third creator. | Not built; Svelte shell required (D5). |
| D5 | Shared Svelte/Vite build for Android and browser | Resolves the front-end architecture question. The player page and the Android `build.mjs` copy step must be replaced by a Vite build; the existing finance and shop behaviour must keep passing `companion.test.ts`. | Not built. |
| D6 | Reuse GM map and cast functionality; bundle a local world map using the existing CindrixOps map approach, subject to verifying exact source, stack and redistribution licence; no external map dependency; transfer campaign maps and overlays; cache authorised assets offline; **GM Command must support Android phones as well as tablets and Windows**; macOS later | Maps rows unchanged. Adds a MISSING bundled world map row and widens the Android host requirement to phones. | **CindrixOps is not readable from this session** (GitHub access not enabled), so its map source, stack and licence could not be verified here. Android host and phone layout remain deferred behind Windows completion, per the earlier recorded priority. |
| D7 | Shared persistent local asset store for maps, portraits, evidence, marketplace images, attachments and handouts; transfer changed assets only; per-character permissions and GM secrecy | Confirms the binary-store and asset-transport rows are required and shared by all sections. | Not built (B1). Needs a content-hash or revision scheme for "changed only". |
| D8 | Merge #71, #67, #68 in order after conflict reconciliation and passing CI | #71 done. #67 and #68 conflict as above. | CI after reconciliation. |
| D9 | One shared resale/barter engine across eras; GM-authoritative settlement; offline queue | Confirms 4.4 resale rows as one engine. | Item-counteroffer, visibility and NPC points in `BLACKBOX-OS-SHOP-TRADE.md` were not listed as resolved by the record; raise them when B11 starts. |
| D10 | Verify catalogue release status before repeating work; integrate the expanded catalogue after release verification; bundle catalogue and images offline; GM controls price, stock and availability; no checkout against unreleased data | Verified in this audit at Blackbox-Protocol `c4f74dd`: `MARKET-CATALOGUE-R6.json` and `MARKET-RETAIL-ACCESS-R10.json` are labelled authoring-only, "not released", `public_checkout: false`, with 1,244 listings of unknown availability and 1,415 of unknown reference stock. GM Command still extracts the 945-product file. | Release status must be re-checked immediately before B6; until then no integration. Image sources for products were not found in either repository. |
| D11 | Keep the Condition Rating widget; locate and reconcile the canonical mechanic; show rating, effects, recovery on tap; no invented rules | A search of Blackbox-Protocol found **no definition of "Condition Rating"**, and Protocol's own `notes/SOFTWARE-RULES-RECONCILIATION-2026-12-03.md` and `GLOSSARY-AND-RULES-INDEX.md` (main `f7ec9d8`) confirm the numeric source is unresolved: "do not substitute or invent", "do not author a new track from a widget requirement". | Genuine canonical-rule blocker for the widget content. The widget may ship as a routed placeholder to the existing conditions data (`packages/engines/src/conditions.ts`) only if the owner confirms that is the intended mechanic. |

**Mandatory offline guardrail (new, applies to every row).** Both applications must run without internet, cloud services, external authentication or commercial infrastructure; local Wi-Fi/hotspot sharing must work with no WAN; standalone-supported functions must work without a host; consequential queued requests wait for GM authority. Current evidence: GM Command has a test-enforced offline guard (`offline.test.ts`, `src/test/setup.ts`) that does **not** scan `player.html`, the Android shell, or any future Vite build, and no actual offline launch, restart, reconnect, replay or Android-phone test has been performed on a device. The simulated storefront browser, bundled world map, bundled catalogue and images, and bundled dice assets must all load from local files. This is added to the roadmap as a gate on every block.

**Home screen (final scope, `a1c5522`).** Nine icons plus Mailbox, Contacts and Settings dock; two tappable widgets; native Android system bars, Back and Home; **native notifications in foreground and background** where supported; no internal notification center or pull-down shade, no icon rearrangement, no custom wallpaper (standard branded wallpaper), no simulated system chrome. Audit position: all MISSING. Native notification delivery needs a Tauri notification plugin and a way for the sharing server to tell a backgrounded app something changed; the current protocol is client polling while the page is open (4.0), so background notifications are a genuine design dependency (see roadmap B1).

**Unresolved implementation blockers to report** (not assumptions): (1) location of the existing Dead Zone Suppliers interface (D2); (2) CindrixOps map source, stack and licence unverifiable here (D6); (3) no canonical definition of Condition Rating (D11); (4) expanded catalogue not yet released (D10); (5) background native notifications need a delivery mechanism that the polling protocol lacks.

## 9. Mockup review (2026-12-03, `apps/blackbox-os-android/images/mockups/`, main `12bdb46`)

Fourteen PNGs (one is a byte-identical duplicate, `Character Roster (1).png`) plus `images/Blackbox OS Cube Logo.png`. They are AI-generated look-and-feel images. Per `AGENTS.md`, mockup values are never shipped and a mockup is never a rules source; the earlier five-attribute sheet mockups were superseded the same way. They show nothing built. Below, "matches" means consistent with approved docs; every "conflict" is for the owner to rule on, not an assumption either way.

**Matches the approved design:** home screen (nine icons, Mailbox, Contacts and Settings dock, profile and campaign-clock widgets, per-icon counts, native-looking bars); Shop Online retailer directory opening a storefront in a simulated browser; mailbox with attachments, reply/forward, and system messages from GM Command; notes with folders, pinning and attachments; evidence list and details with attachments; contacts list and details; maps library with layers, markers and notes tabs; missions list and details with accept/save; a Settings list with About and storage groups.

| # | Mockup | Conflict or gap | Reference |
|---|---|---|---|
| M1 | Character Creator UI | Five attributes (PHY, AGI, INT, PER, WIL), 250 points, 30 to 80, Ancestry step, 5-step flow, percentage skills | Canon is seven attributes (STR, CON, DEX, INT, PER, WIL, PRE), 350 total, 15 to 80, no ancestry; the existing creator has a different flow. D4: integrate the existing creator as-is. Use the mockup for look only. |
| M2 | Roster and Home | "Level 4", "XP 7,450 / 8,000", "Condition 2 / 20"; Active Party tab lists other characters with stats | No canonical level or XP; Condition Rating unresolved (D11); a profile list must contain only this device's own characters (other PCs belong in Contacts). |
| M3 | Financial | Accounts tab, account number, Pay Bill, transfer to Party/Group Fund, Retailer/Organization, External Account | Approved scope: character transfers, banking, financing, statements; no savings; no new mechanics. Group funds, external accounts and bill pay are not in the engine or rules. No Dead Zone Wallet screen. |
| M4 | Inventory | Add Item, Remove, Scan; attachment modifiers ("+10% Aim", "-3 dB / -Flash", "+Control / -Recoil"); "Good (92%)" condition | Inventory changes are authoritative requests (D1); direct add/remove by a player conflicts. F17 condition has three states in #68 (usable, degraded, unusable). Attachment modifiers are invented values. Move and Split map to transfer. |
| M5 | Shop retailer list | Vantrell Tech and Halden Press shown as retailers | Not in Protocol's 16-retailer registry (Vantrell Group and Halden are corporate groups in the lore). Mockup prices are not catalogue values. |
| M6 | Missions & Jobs | Fixed dollar rewards; "Reputation +15"; player "Post Job / Create Mission"; Rivergate setting | `MISSION-BOARDS.md`: rewards in kind, no fixed amounts approved; faction standing is -10 to +10; players posting jobs is not in the spec; Rivergate is not in the Protocol lore (canon settlements include Fenwick, Port Aldane, Alder Crossing, Hollis Gap, Kestrel Bay). |
| M7 | Contacts | Online/Offline presence; phone, message and video buttons | Not in the spec; canonical communication is the mailbox under F33/F35 outage rules. |
| M8 | Evidence | Analyzed/Unanalyzed/In Lab/Pending statuses; Chain of Custody and Analysis tabs; Edit and Delete | Statuses and custody are GM-authoritative and would need a data model; players may annotate and keep personal records but not edit or delete GM-issued evidence. |
| M9 | Settings | Nine groups including Gameplay Options (rules, era, campaign), Account & Profile, Security & Privacy (locks); language, units, date and time formats, accent colour, UI density | Approved: five groups (profiles, connection and sync, preferences, storage and data, information). Era is GM-authoritative or sheet-determined, with no player era selector; no accounts or PINs. Offline Mode toggle is acceptable as a manual choice. |
| M10 | Mailbox | Tabs Inbox, Sent, Drafts, Archive | Spec lists Inbox, Sent, Outbox, Drafts; Outbox (queued) is missing. |
| M11 | Notes | Folders Campaign, Character, Mission, Research | Spec requires a default Session Journal folder. |
| M12 | All | Glowing cyan borders, blue accent, blue cube logo | `GUARDRAILS.md` rules 11 and 12 (calm palette, no glow, logos stay red). Ruling needed on whether Blackbox OS is exempt as an in-universe phone skin. |
| M13 | Home clock | Time of day and weekday | The calendar stores a free-text date and a day number only; needs a small additive change, not a new mechanic (F11 owns elapsed time). |
| M14 | Maps | Real-world satellite imagery with latitude and longitude | D6 requires a bundled map with verified licence; satellite imagery of a real place needs the same check, and real coordinates sit oddly with a fictional setting. |

No mockup exists for Dice Tray, which is correct: it is integrated as-is.

**New facts from Blackbox-Protocol `f7ec9d8` (this review):**
- `notes/SOFTWARE-RULES-RECONCILIATION-2026-12-03.md` lists the same open items this audit found (holdings versus F17, product with one retailer, Condition Rating, expanded catalogue release packaging, Dead Zone missions proposed, Core counteroffer scope).
- F26 (section "Missions and ordinary employment") confirms the software default of two optional era- and location-appropriate jobs per in-game week plus GM postings, that GMs can edit, withdraw or disable them, that it is a software default and not a tabletop rule, and that Dead Zone interface approval does not approve individual proposed Dead Zone mission entries. `notes/MISSION-BOARDS.md` holds ten approved Core and ten approved Signal Lost sample missions, occupation-neutral and rewarded in kind; these are the canonical template source for the generator.
- Time and split-party procedure is F11 and GM-18; compensation is F17/F18; consequences F24.

## 10. Owner rulings on the mockup conflicts (Jason, 2026-12-03 18:24 UTC)

Recorded as relayed by the project coordinator, quoting the owner: use the correct rules and mechanics; the character creator may be pulled over from its repo with only the UI changed if needed; Financial uses only the established rules and mechanics, and so does Inventory (the inventory engine is to be built shortly); the GM alone makes missions, even for the Dead Zone board; make the look follow the guardrails; the owner likes the mockup look but they are only mockups, and they are to be followed as closely as possible without breaking the established docs.

| Mockup item | Resolution under the rulings | Still open |
|---|---|---|
| M1 creator | Canonical rules and flow (7 attributes, 350 total, existing steps); mockup is a UI reference only. "Its repo": the standalone Character Creator repository is empty and the working creator is `packages/creator-ui` and `apps/blackbox-character-creator` in this repository, so that is what is reused. | Confirm "its repo" means these packages. |
| M2 roster | Canonical stats only; no Level or XP; own profiles only. | Condition Rating (D11) unresolved in canon. |
| M3 financial | Only established finance rules: deposit, withdraw, character transfer, financing, history, statements. Group fund, external account, bill pay, account numbers and multiple accounts are not built. | Dead Zone Wallet layout. |
| M4 inventory | Only established inventory rules; no invented attachment modifiers or percent condition; no free add or remove by players. The inventory engine will be built by the owner shortly, so Blackbox OS inventory work waits for it. | When the engine lands, re-verify against D1 and #68. |
| M6 missions | **Only the GM creates missions and jobs, including the Dead Zone board.** No player-posted jobs. Players apply, accept, decline or negotiate where the GM permits. Fixed amounts only if the GM enters them; reputation uses the canonical -10 to +10 standing range. | Whether player "Save" bookmarks are allowed (not ruled; treated as a private personal bookmark). |
| M12 look | Follow GUARDRAILS: calm palette, no glow, red only for the Blackbox logos and critical alerts, logos stay red. Blackbox OS is **not** exempt. | The cube logo supplied is blue and white; a red version, or a ruling that it is an in-universe mark, is needed before it ships. |
| All others | Follow the mockups as closely as possible where they do not contradict a canonical doc: layouts, tabs, list and detail screens, mailbox, notes, contacts, evidence lists, maps library. Where a mockup element has no canonical basis (contact presence, call and video buttons, evidence analysis statuses, language/units/date options, M13 clock time, M14 satellite maps), it is left out or deferred until a rule or ruling exists. | Evidence status model, calendar time of day, world map source. |

**Effect on sequencing:** B1 (sync core) and B2 (shell, home screen, Settings with the five approved groups, styled to GUARDRAILS) proceed. B4 (inventory) is paused until the owner's inventory engine exists, and B5 and B6 use the existing finance and marketplace rules only.
