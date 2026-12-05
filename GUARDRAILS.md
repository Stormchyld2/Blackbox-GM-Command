# Guardrails

These hold for every block. They come from the Blackbox Protocol foundation
documents (F31 Digital Architecture, F32 GM Command, F33 BlackBox OS, F37
Guardrails and Governance) and from Jason's design decisions.

## Rules integrity
1. The tabletop rules in Blackbox-Protocol are authoritative. The apps never
   add, change or "simplify" a rule.
2. Every rules value shown in an app is extracted from the source documents
   and verified (`packages/rules`). Illustrative mockup values are never shipped.
3. Provisional numbers in the rules stay marked provisional in the apps.
4. Physical dice are always allowed: any roll can be typed in by hand.
5. Rules functions propose; the GM decides. Nothing consequential changes
   campaign state without GM approval, and every override records who, why,
   and before/after (F31, F32).

## Privacy and data
6. Private by default. A preview is not a publication.
7. GM secrets are filtered on the GM host, never hidden in a player's browser.
8. Offline first: no mandatory cloud, accounts, external AI or internet. GM
   Command works completely offline: rules data, fonts, images and dice assets
   are all bundled, data stays in local storage and files, and the desktop
   app's content security policy allows local origins only. Tests enforce it
   (`src/test/setup.ts` fails any test that makes a network request, and
   `src/tests/offline.test.ts` rejects external URLs, CDN or web-font imports,
   fetch-style calls and a loosened policy). Clickable links to the rules repo
   are fine; nothing is fetched.
9. Campaign data is the GM's: exportable, backed up before migrations, and
   restorable with explicit confirmation.
10. This repo is private. Unpublished mechanics and art stay out of public
    places, and no restricted third-party content is added.

## Interface
11. Readability over decoration: the GM Screen is for 4–6 hour sessions. Calm
    palette, off-white text, no glowing borders, minimal texture.
12. Red is for the Blackbox logos and critical alerts. Logos stay red in every
    accent.
13. Every feature works with keyboard and pointer, has accessible labels, and
    never relies on colour alone.
14. There is always a visible way back: out of fullscreen, out of a modal.

## Engineering
15. One authoritative source per mechanic and per piece of shared code
    (one dice tray, one rules data set, one palette).
16. Reused code is audited for licence, security, dependencies and offline
    behaviour before it is adopted, and its origin is recorded.
17. Tests, type check and build pass on every push to main.

18. Inventory authority: only Blackbox-Protocol's `CORE-INVENTORY-CATALOGUE.json` (Core and Signal Lost) and `DEAD-ZONE-CATALOGUE.json` (Dead Zone) may supply inventory references. Offline bundles and compatibility projections are derived from these files, never independently edited. Select by campaign/character era; no fallback to historical catalogues. Preserve review and release restrictions, GM-controlled stock, and host-filtered private data.
