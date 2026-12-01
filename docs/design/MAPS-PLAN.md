# Maps

A map is one imported image plus numbered pins. Decisions from Jason, 2026-12-01.

- **Where**: its own left-nav section (Maps) and a GM Screen modal (Ctrl+Shift+M, toolbar Maps button). Both show the same maps.
- **Image**: PNG, JPEG or WebP, up to 8 MB (the handout-image limits), never SVG. Stored in the same on-device image store as handouts.
- **Fields**: name, source and licence text (for credits such as OpenStreetMap contributors, ODbL), revealed or hidden.
- **Pins**: numbered, draggable (arrow keys nudge). A pin links to an NPC, location or faction (read from the Campaign tab, never changed by Maps), a free note, or a child map. Double-click or "Open" follows the link; opening a child map adds Back.
- **Nesting**: a pin that opens a child map makes that map a child; the list shows children under their parent. Deleting a map turns pins that pointed at it into notes.
- **Categories**: each pin has a category (general, location, danger, clue, shop, objective), separate from what it links to. A category is a colour and a distinct shape. A filter row above the map switches categories on or off in the GM window only; it changes nothing stored.
- **Search and tags**: a map has free tags and an optional era (all eras by default). The list has a search box (name, source, tags), tag chips, and an "only this era and all-era maps" switch tied to the top-bar era. These only filter the list.
- **GM-only**: pins and pin notes are drawn in the GM window only. A "GM-only pin" can also be hidden from the screen with one toggle. Neither kind is ever cast.
- **Casting**: the cast sends the raw image bytes, so it is always the clean map. A hidden map cannot be cast (the button is off and the Cast window lists only revealed maps). Casting a revealed map records the reveal date.
- **Storage and export**: map records are in their own local-storage key (`blackbox-gm-command:maps`), separate from the campaign record. A campaign export embeds `maps` and their images; importing a file with `maps` replaces the maps, a file without them leaves maps alone.
- **Not included**: grid, measuring, fog of war, drawing tools. Windows first; the code is browser-portable, no Android work.

Where to get maps: see the README section "Getting maps".
