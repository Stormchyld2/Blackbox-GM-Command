# Blackbox OS — Offline shopping

Status: approved design, 2026-12-03; implementation pending.

Android and browser clients support browsing cached era-appropriate storefronts, building carts and submitting purchase requests while disconnected from GM Command. Reuse existing inventory, marketplace, financial and mailbox engines. Cache products, images, descriptions, prices and last confirmed availability. Each character has an isolated persistent outgoing queue surviving restart and profile switching. On reconnect, transmit requests through the shared sharing server using stable request IDs and duplicate-safe processing. GM Command validates current prices, stock, funds, financing eligibility and applicable era restrictions. Return confirmation or decline/action-required results; do not silently accept changed purchase conditions. Display last confirmed balances separately from pending purchase totals. Update authoritative inventory upon confirmed fulfillment according to canonical rules. Distinguish real-world connectivity from in-game service availability.

Proposed/accepted workflow statuses: pending connection, processing, confirmed, awaiting fulfillment, action required, declined. Use applicable canonical trade and payment rules for each era; no new tabletop mechanics.

Acceptance checks: offline browse/cart/order, restart persistence, profile isolation, reconnect validation, duplicate-safe retry, changed-price handling, confirmed balance and inventory updates, era-specific restrictions, Android/browser parity.

Browser offline caching requires a supported deployment context; verify on target devices before claiming parity.
