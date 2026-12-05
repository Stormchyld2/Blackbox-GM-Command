# Inventory stock and alerts — approved implementation requirements
Owner-approved 2026-12-05. Canonical source: [F17 at approved revision](https://github.com/Stormchyld2/Blackbox-Protocol/blob/58e6261bb4a29a844d19b81af2fbb4cb944d958a/Rules/World-Systems/F17-Equipment-and-Inventory.md). This document is a software implementation contract, not a second rules authority.

## Block 6A — Initialization
Initialize all three eras once per campaign using released catalogue definitions and seller offers; use separate Dead Zone branch inventories. Existing campaigns get an explicit one-time initialization preserving existing stock, reservations and overrides. Persist initialization markers with the authoritative F17 ledger. Never reset on load, restore, reconnect or purchase. Catalogue reference stock is not live stock; reconcile legacy commerce stock rather than maintaining competing balances.

## Block 6B — GM controls
Allow item/store quantity and target adjustments, price adjustments, product availability, closure/reopening, restock enablement, manual restock and confirmed store reset. Protect outstanding reservations and orders. Preserve overrides across weekly cycles. No automatic pricing or retailer finance simulation.

## Block 6C — Weekly restocking
Run on each seven-day boundary of the in-game campaign clock, once per campaign/week, with persistent idempotency across restore and retry. Core normally replenishes fully to configured targets. Signal Lost and Dead Zone can have shortages, out-of-stock products, partial or failed deliveries and service disruptions. Do not remove remaining stock on failed restock. Rare/unique stock can be finite by disabling restock. No player inventory refill. Exact numeric defaults and probabilities are not yet approved; keep configurable. Persist outcomes so repeated processing cannot reroll scarcity.

## Block 6D — Alerts
One consolidated GM supply report per weekly cycle, summarizing shortages, out-of-stock products, store outages and recovery. Derive passive item statuses from authoritative available quantities and service/access restrictions. Do not send player mailbox or native phone alerts for general stock conditions. Store-wide banners show service outages.

## Block 7 — Platform integration
GM Command is authoritative, Android Blackbox OS and GM-hosted browser share the same confirmed campaign state and access policy. Show item-level availability and store-wide outages in both storefronts. Public website remains read-only reference catalogue, no live campaign stock or private data. Android optional native notifications only for character-specific order dispatch, delivery, cancellation/disruption, new mailbox messages, direct GM announcements and financing/payment warnings. Provide per-category Settings toggles. Use local LAN synchronization; no external push servers, accounts or internet dependency. Offline devices cannot receive new campaign events until reconnecting. Deduplicate notification events per authorized profile; do not expose other characters' data. Browser-native notification support is not required.

## Block 8 — Acceptance
Test initialization/replay/restore/campaign isolation; seven-day clock advancement and multiple elapsed weeks; reserved stock preservation; GM overrides; finite goods; full/partial/failed restocks; no automatic repricing; atomic purchase/payment/fulfilment/cancellation/return/recovery; consolidated report idempotency; identical Android/browser availability; reference-only website; authorized local notification delivery, category preferences, offline reconnect and deduplication. CI must pass before merging implementation. No new mechanics beyond F17.

Status: approved requirements recorded; implementation and tests remain outstanding. Block 5 PR #84 remains separate and unmerged.
