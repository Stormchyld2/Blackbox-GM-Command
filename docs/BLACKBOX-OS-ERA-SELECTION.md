# Blackbox OS — Era selection

Status: approved design requirement, 2026-12-03. Implementation and verification pending.

Both Android and browser clients use the same sharing server and era-resolution behavior. Each character profile retains its own character-sheet era, campaign association and last confirmed campaign era.

| Context | Effective OS era |
|---|---|
| Standalone or never linked | Character sheet's assigned era |
| Connected to GM Command | Active campaign era supplied by GM Command |
| Linked but offline | Last confirmed campaign era; use character-sheet era if no campaign era has ever been confirmed |
| Profile switch | Resolve the selected profile independently using the same precedence |

GM Command publishes era changes through the sharing server. Clients update their presentation on receipt. A character/campaign era mismatch is flagged; changing presentation must not silently convert the character sheet or change statistics. No independent OS era selector is required.

## Storefront routing

- Core: Cindrix Marketplace and retailer storefronts.
- Signal Lost: shared marketplace and inventory engine with applicable era restrictions and GM-controlled availability.
- Dead Zone: existing Dead Zone Suppliers directory and settlement inventories.

Reuse the existing shared inventory, marketplace and financial engines and canonical supplier data; do not create parallel engines. Era-dependent modules (financial services, inventory, correspondence, missions and character rules) use the applicable canonical rules. Offline cached data is last-confirmed, and queued requests are validated against current authoritative campaign state on reconnect.

## Acceptance checks

- Standalone profiles for all three eras route to the correct storefront.
- Connected clients follow GM Command era changes consistently on Android and browser.
- Offline restart retains last confirmed era per profile.
- Switching profiles does not leak era, cache or queued requests between characters.
- Mismatch is visible without automatic character conversion.
- Reconnect reconciles the era and revalidates queued requests.

Adaptive storefront button wording is a proposed UI detail, not a requirement. This document defines software behavior, not new tabletop rules.
