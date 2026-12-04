# Shared inventory and marketplace architecture

Status: Owner-approved architecture, December 4, 2026. Implementation deferred to software development. This document does not change code.

## Decision
Extend the existing shared inventory ledger (previously reported as merged in PR #68) into one complete marketplace engine through purchasing. Reuse one authoritative catalogue and business logic across GM Command and Blackbox OS. The public website is a read-only catalogue; it must not expose purchasing or transaction mutation functionality.

## Access layers
- Website: publish a read-only catalogue projection containing products, manufacturers, retailers, canonical prices and catalogue availability. No cart, checkout, character funds, or campaign-specific stock. Prefer a static/versioned export or dedicated read-only interface; no dependency on a running campaign.
- GM Command and Blackbox OS: full marketplace access, including shopping, purchase validation, funds, stock changes, inventory transfers and transaction history. Campaign state is local and isolated; the companion uses the campaign's authoritative transaction state when connected. Preserve offline operation without required remote services.

## Implementation sequence (proposed)
1. Verify existing ledger capabilities and canonical catalogue import against reorganized Core sources.
2. Integrate retailer assortments and era-specific availability.
3. Implement atomic purchasing, stock/funds validation, persistence and transaction history; prevent duplicate transaction application and partial updates.
4. Integrate GM Command and companion interfaces and local synchronization.
5. Publish the website read-only projection from the same canonical catalogue; exclude campaign/private data and mutation capabilities.
6. Test catalogue parity, purchases, insufficient funds/stock, rollback, persistence, campaign isolation, offline use and synchronization.

No software implementation is authorized by this documentation commit. Exact interfaces, storage format and conflict policy remain for the software development team to settle and verify.