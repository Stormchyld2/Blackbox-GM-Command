# Blackbox OS — Maps

Status: approved design, 2026-12-03; GM distribution and the personal map library built 2026-12-03 (see "Implementation status"); Live Map pending.

Character map library: receive authorized GM maps, import supported images/documents, photograph physical maps, pan/zoom/rotate, personal markers/labels/notes/freehand annotations, planned routes, links to missions/evidence/contacts, explicit sharing, folders and offline retention. Preserve source map separately from personal annotations. Support world/regional/local/tactical maps across all eras without restricting imports. GM can distribute to individual characters or party, update shared maps and reveal information. Never transmit unrevealed areas, hidden markers or GM-only annotations. Live Map displays synchronized player-visible tactical map during sessions; reuse existing GM Command map engine rather than create a separate VTT. Audit existing host capabilities and implement only gaps. Android/browser parity where platform permits, profile isolation and offline persistence. Verify authorized distribution, redaction, updates, annotations, import/capture, sharing and live synchronization. No new tabletop mechanics.


## Implementation status (2026-12-03)

**Audit of the existing GM Command map engine** (`apps/gm-command/src/lib/maps.svelte.ts`, `MapsPanel`, casting): one imported image per map, numbered pins that link to NPCs, locations, factions, notes or child maps, tags, era, a reveal switch, and casting the clean image to a second display. Pins and notes were GM-window only and nothing went to player devices. So the engine covers authoring and the table display; the gaps were distribution to characters, player-visible pins and any phone-side viewer.

**Built, GM Command.** A revealed map is shared with the whole party, or with the characters named in a new "Shared with" field. Players receive the clean image as a content-hashed file (same granted-file path as Evidence) and only the pins the GM turns on with "Show this pin to players". A shared pin sends its number, place, label and category. Pin notes, links, GM-only pins and every other pin are never sent. Hiding a map removes it from the player's list; replacing its image or editing pins updates the copy on the next sync. Covered by an engine allow-list test and a two-character leak test in the companion tests.

**Built, phone.** Maps section (works with no GM link): "From your GM" and "My maps". The player can photograph a paper map or add any picture from the phone, with no era or map-size limits beyond a file-size cap, and organize into folders with search. The viewer pans, zooms (buttons, pinch, wheel) and rotates. The player's own markers (label and note), routes and renaming are stored apart from the image, keyed by map, so a GM update never erases them. Everything is private to the character and works offline; personal map files are included in backup and restore.

**Not built yet.**
- Live Map: the player-visible tactical map synchronized during a session. It needs the existing map engine to gain a "live view" state (current map, revealed areas, tokens) that is pushed in the player view; the casting path already sends only the clean image, so the live view should follow the same allow-list. Next block.
- Freehand drawing, links from markers to missions, evidence or contacts, and explicit sharing of a player's own map or annotations through Mailbox attachments (needs the attachment ruling).
- Revealing part of a map: today a map is revealed whole. Revealing regions needs a ruling on how the GM draws and removes them, and the image must then be cropped on the GM host so hidden areas are never transmitted.
