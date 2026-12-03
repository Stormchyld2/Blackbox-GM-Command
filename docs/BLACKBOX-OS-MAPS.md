# Blackbox OS — Maps

Status: approved design, 2026-12-03; GM distribution and the personal map library built 2026-12-03 (see "Implementation status"); Live Map (first slice) built the same day.

Character map library: receive authorized GM maps, import supported images/documents, photograph physical maps, pan/zoom/rotate, personal markers/labels/notes/freehand annotations, planned routes, links to missions/evidence/contacts, explicit sharing, folders and offline retention. Preserve source map separately from personal annotations. Support world/regional/local/tactical maps across all eras without restricting imports. GM can distribute to individual characters or party, update shared maps and reveal information. Never transmit unrevealed areas, hidden markers or GM-only annotations. Live Map displays synchronized player-visible tactical map during sessions; reuse existing GM Command map engine rather than create a separate VTT. Audit existing host capabilities and implement only gaps. Android/browser parity where platform permits, profile isolation and offline persistence. Verify authorized distribution, redaction, updates, annotations, import/capture, sharing and live synchronization. No new tabletop mechanics.


## Implementation status (2026-12-03)

**Audit of the existing GM Command map engine** (`apps/gm-command/src/lib/maps.svelte.ts`, `MapsPanel`, casting): one imported image per map, numbered pins that link to NPCs, locations, factions, notes or child maps, tags, era, a reveal switch, and casting the clean image to a second display. Pins and notes were GM-window only and nothing went to player devices. So the engine covers authoring and the table display; the gaps were distribution to characters, player-visible pins and any phone-side viewer.

**Built, GM Command.** A revealed map is shared with the whole party, or with the characters named in a new "Shared with" field. Players receive the clean image as a content-hashed file (same granted-file path as Evidence) and only the pins the GM turns on with "Show this pin to players". A shared pin sends its number, place, label and category. Pin notes, links, GM-only pins and every other pin are never sent. Hiding a map removes it from the player's list; replacing its image or editing pins updates the copy on the next sync. Covered by an engine allow-list test and a two-character leak test in the companion tests.

**Built, phone.** Maps section (works with no GM link): "From your GM" and "My maps". The player can photograph a paper map or add any picture from the phone, with no era or map-size limits beyond a file-size cap, and organize into folders with search. The viewer pans, zooms (buttons, pinch, wheel) and rotates. The player's own markers (label and note), routes and renaming are stored apart from the image, keyed by map, so a GM update never erases them. Everything is private to the character and works offline; personal map files are included in backup and restore.

**Not built yet.**
- Freehand drawing, links from markers to missions, evidence or contacts, and explicit sharing of a player's own map or annotations through Mailbox attachments (needs the attachment ruling).
- Revealing part of a map: today a map is revealed whole. Revealing regions needs a ruling on how the GM draws and removes them, and the image must then be cropped on the GM host so hidden areas are never transmitted.

**Live Map, first slice (built).** The GM marks one revealed map as the live map ("Make live map" in the map toolbar; only a revealed map with an image can go live, only one at a time, and hiding it ends it). Players it is shared with see it pinned at the top of Maps as "Live map" with a Live badge, and it updates with the next sync, using the same clean image and player-visible pins as any shared map. Nothing extra is sent, so unrevealed areas, hidden pins and GM notes stay on the GM device.

**Live Map, not built.** Moving tokens or a tactical grid: ruled out for the companion app (see below). Updates travel with the normal sync interval; they are not instant.

### Owner rulings on the questions above (2026-12-03, owner-directed; see BLACKBOX-OS-APPROVED-DECISIONS.md)
- Partial reveal: a fog-of-war style reveal (built, see below).
- Tokens and a tactical grid: not in the companion app; they live in GM Command only. Not built here.
- Players can share their own map with the party or named characters, under the same sharing and filtering rules (built, see below).
- A player-facing clue type is wanted (tracked with Evidence; only player-safe fields).

### Fog of war (built 2026-12-03, owner ruling R5)
In GM Command, a map has a "Fog of war" switch. With it on, the GM drags rectangles on the map to uncover areas, and can cover any area again or everything at once. The GM sees covered ground dimmed. Players, and the cast display, get a picture drawn on the GM device that is black everywhere except the uncovered areas, so covered ground is not in the file a phone receives and cannot be recovered from it. The clean image is never prepared or offered while fog is on. Pins in covered ground are not sent, even if the GM turned them on for players. Each change of what is uncovered produces a new file that replaces the player's copy on the next sync. If the fogged picture cannot be drawn, the player gets no image rather than the clean one, and casting is refused. With fog off, the whole map is shared as before. With fog on and nothing uncovered, players see a black map. Covered by an engine allow-list test, a two-character test of the files granted, and GM Command screen tests. Not built: soft edges, polygon or freehand reveal, and revealing by walking a character through the map.

### Players sharing their own map (built 2026-12-03, owner ruling R7)
In the Maps viewer, a map the player brought gets a "Share this map" button (shown when the character is linked to GM Command). The player chooses the GM, one other character or the whole party, adds a note, and may include their own markers as plain text. The map goes as a Mailbox message with the picture attached, so it uses the Mailbox rules: delivered automatically, held only if the GM turned on "hold for release", visible only to its recipients, and kept off the GM screen when it is between players. The picture is shrunk to fit the request limit (about 200 KB), so a very detailed map loses resolution; the original stays on the sender's phone. The player's markers and routes are never drawn into the shared picture. Maps the GM shared cannot be re-shared from here. A recipient can open the picture in the Mailbox and tap "Add to my maps" to keep it in their own library. Not built: sharing a map's markers as live overlays the recipient can toggle, and full-resolution transfer.

