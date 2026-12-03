# Blackbox OS — Shop Online and Sell/Trade

2026-12-03. Approved product direction; implementation pending.

## Storefronts
Create Core and Signal Lost storefront placeholders pending shared inventory engine and player-facing marketplace development. Integrate existing Dead Zone Suppliers interface and catalogue as-is, retaining region/settlement navigation and canonical data. Route by effective era per BLACKBOX-OS-ERA-SELECTION.md. Reuse existing engines, product assets and one SKU per product across retailers. Support retailer/category browsing, search, filters, saved items, cart, orders, fulfillment and applicable financial integration. Offline shopping follows BLACKBOX-OS-OFFLINE-SHOPPING.md.

## Sell/Trade
Approved player-facing card-based listing board modeled on video game trading systems. Select items and quantities from existing character inventory; reuse canonical item details and images. Seller specifies asking price or desired trade/barter. Buyer may accept the asking price or counter with applicable currency, inventory items or a combination where canonical rules permit. Support offer negotiation and acceptance; no auction system required. GM Command remains authoritative and validates ownership, quantities, funds and applicable rules before completing exchange. Use shared inventory and financial engines; no new tabletop mechanics. Offline requests queue per profile and remain pending until confirmed.

Proposed implementation details: Browse/My Listings/Offers/Completed views; mailbox notifications; accept/decline/counter; reserve listed quantities on authoritative listing confirmation and release on cancellation, subject to existing inventory reservation semantics; atomic exchange and duplicate-safe retries. Confirm scope of listing visibility and GM/NPC participation before implementation. Do not silently invent barter valuations or new economic rules.

Acceptance: era routing, existing DZ catalogue reuse, listing from owned inventory, buy at asking price, item/currency counteroffer, acceptance/decline, offline queue/reconnect, no double sale or duplicate settlement, profile isolation, atomic inventory/financial updates, Android/browser parity. Coordinate with Claude's active companion development; this is documentation only.
