# Blackbox OS — approved integration decisions
Approved by project owner, 2026-12-03. All D1–D11 design decisions are approved; implementation and verification remain separate gates.

- D1: F17 is the single authoritative inventory engine; migrate existing holdings and character equipment without data loss.
- D2: Reuse existing Dead Zone Suppliers interface and canonical data. Core and Signal Lost Shop Online opens a native retailer directory; retailer cards open existing storefronts in a lightweight simulated in-universe browser, not an external browser or internet dependency. Signal Lost obeys canonical restrictions. Dead Zone uses regional/settlement supplier directories without browser chrome. Standalone era comes from character sheet; connected GM Command is authoritative; disconnected use last confirmed campaign era.
- D3: Core jobs pay conventional currency (cash/direct deposit); Signal Lost currency, goods, services or combinations; Dead Zone local accepted currency, goods, services or barter. GM specifies compensation; generated jobs use canonical era/location economy. Shared inventory/finance settlement; do not invent missing economic rules.
- D4: Integrate existing Character Creator and sheet as-is, sharing components and rules; standalone creation/import, multiple profiles, offline access and GM campaign approval.
- D5: Shared Svelte/Vite build for Android and browser; consistent stacks across applications, preserve existing functionality.
- D6: Reuse GM Command map/casting functionality; GM controls campaign maps and visibility, personal annotations separate. Bundle local world map using the existing CindrixOps map approach, subject to verifying exact source, stack and redistribution licence. No external map dependency. Transfer campaign-specific maps/overlays, cache authorized assets for offline use. GM Command must support Android phones as well as tablets and Windows. Future macOS remains planned.
- D7: Shared persistent local asset management for maps, portraits, evidence, marketplace images, attachments and handouts; transfer changed assets only; enforce character-specific permissions and GM secrecy.
- D8: Merge #71, #67, #68 in that order after conflict reconciliation and passing CI; #71 already merged (faa1277f49f19cda1f4c8e642c55743d87d20414). #67 and #68 previously passed CI but have conflicts; fresh CI required after reconciliation. Update audit/roadmap #72 with these decisions and merge after prerequisites and verification.
- D9: One shared resale/barter transaction engine. Core resale marketplace, Signal Lost restricted marketplace, Dead Zone local trade/barter boards. Support listings, purchases, negotiation, goods exchanges and counteroffers subject to era rules; GM authoritative settlement and offline queue.
- D10: Verify already-merged canonical catalogue release status before repeating any work. Integrate expanded catalogue after release verification; one SKU per product across retailers; bundle catalogue and images offline; GM controls campaign price/stock/availability. No checkout against unreleased data.
- D11: Retain Condition Rating widget; locate/reconcile canonical mechanic and display current rating, effects and recovery on tap. No invented rules.

## Mandatory offline guardrail
Both apps must remain usable without internet, cloud services, external authentication or commercial infrastructure. Local Wi-Fi/hotspot sharing works without WAN; standalone supported functions remain usable without a host. Consequential queued requests await GM authority. Test actual offline launch, restart, reconnect, replay and Android phone operation. Reuse existing engines, assets and UI rather than duplicating them.

## Handoff
Read BLACKBOX-OS-MASTER-SPEC.md and BLACKBOX-OS-HOME-SCREEN.md alongside this record. Native Android navigation and notifications, two tappable widgets, nine home icons and three dock icons remain approved. No simulated system chrome, custom wallpaper, icon rearrangement or internal notification center. Reconcile audit and roadmap with this record. Do not treat approvals as proof of implementation. Verify catalogue release, canonical condition mechanic, map source/licence, native runtime and CI; report unresolved implementation blockers.

## Owner rulings, 2026-12-03 (second round, owner-directed)

Given by Jason on 2026-12-03 in answer to the open questions listed in the Mailbox, Maps and roadmap documents. They are owner-directed and settle those questions; implementation status is tracked in each section's own document.

**Earlier rulings the same day (recorded here so they sit in one place):**
- E1. **The character is the profile.** The character sheet acts as the login on a phone: it tells the app which character changes and information belong to. Creating or importing a sheet creates the profile; a GM link attaches to a character; several characters can live on one phone with a switcher; link-only profiles made earlier migrate with no data loss.
- E2. **The app opens to the home screen first**, with icons. A player can use standalone sections without a profile or GM Command; adding a profile is an action inside the app.
- E3. **Character creation works standalone** and syncs to GM Command when the character is linked, subject to GM approval of the submission.

**Answers to the twelve open questions (numbers follow the list sent to Jason):**
- R1. **Mail attachments:** the recipient can view an attachment or save it to their phone.
- R2. **System notifications** (orders, financial statements and similar): build them. The wording and triggers are Claude's to write, using only events that already exist in the engines.
- R3. **Era delivery limits** for Mailbox: none. Leave delivery as it is (the GM's hold switch stays the only restriction).
- R4. **Player-to-player mail stays hidden** from the GM screen.
- R5. **Partial map reveal:** a fog-of-war style reveal.
- R6. **Tokens and a tactical grid:** not in the companion app. They belong to GM Command only, so they are not built in Blackbox OS.
- R7. **Players can share their own map** (with the party or named characters), under the same sharing and filtering rules.
- R8. **Clues:** build a player-facing clue type with only player-safe fields.
- R9. **Dead Zone interface:** the companion app switches to the Dead Zone Suppliers interface only when the character sheet, or GM Command, says the selected character is in the Dead Zone era.
- R10. **Inventory:** Jason is still working on the inventory engine; Inventory stays unbuilt until it arrives.
- R11. **Background notifications:** delegated to Claude ("you decide"). Chosen approach, the simplest that fits the offline and local Wi-Fi design: no push service and no internet dependency. The phone shows unread counts on the home icons, computed from the last synced view and refreshed on every sync; a native local notification may later be raised by the app's own polling through a Tauri plugin. Revisit if Jason wants alerts while the app is closed.
- R12. **Merge PR #74** once all checks are green.


### R13 Dead Zone Suppliers switch (2026-12-03)
The Shop follows the era of the selected character: the sheet era standalone, or the GM's era when linked and connected (last confirmed era when offline). In Dead Zone the Shop shows the Suppliers directory note instead of the Core marketplace and cart, even with a linked profile. Financial is unchanged. 

### R14 Dead Zone Suppliers brought in as-is (2026-12-04)
D2 resolved: the existing interface is `dead-zone-suppliers.html` on branch `website-block-3` of `blackboxprotocol-ttrpg`. Its 15 suppliers and inventories (about 1,200 listings, 5 settlements) are bundled as `apps/blackbox-os/src/data/dead-zone-suppliers.json` and shown by the Shop in Dead Zone: settlement filter, search across suppliers, per-supplier inventory by category. No prices or availability are shown, as on the source page ("illustrative legacy directory"). Gaps, from Protocol audit H05-06D: the page has 5 of 78 settlements and no settlement IDs; the approved `supplier-branches.json` (15 chains, 78 settlements) and the master inventories are not wired in yet, and the barter board waits for the inventory engine.
