# Blackbox OS — Mailbox

Status: approved design, 2026-12-03; text correspondence built 2026-12-03 (see "Implementation status"); attachments and system notifications pending.

Provide Inbox, Sent, Outbox and Drafts; compose, reply, forward, archive, delete, search, read offline and receive attachments (photos, documents, maps, evidence, briefings). Support private player-character messages routed automatically through the sharing server without routine GM approval, GM correspondence, GM-controlled NPC/organization correspondence, and system notifications including orders and financial statements. In-game delivery restrictions remain under GM control and canonical era rules. Core digital messaging, Signal Lost restricted communications, Dead Zone correspondence/dispatches/notices share one underlying system.

Separate visible correspondence from technical synchronization envelopes. Persist character-specific messages, drafts, pending requests and cached attachments across restart and profile switching. Both Android and browser use the same sharing protocol, permissions and synchronization behavior. Android packaging and durable storage implementation are being investigated by Claude; no specific technology mandated here. Browser offline behavior must be verified in supported deployment contexts. No new tabletop mechanics.

Acceptance checks: offline compose/read, restart persistence, automatic delivery on reconnect, duplicate-safe retries, private recipient isolation, profile isolation, attachment access controls, GM-controlled NPC and era delivery restrictions, Android/browser parity.


## Implementation status (2026-12-03)

**Built.** One correspondence record (`packages/engines/src/mail.ts`) that all three eras share:

- **Transport.** A player writes on the phone; the message waits in the Outbox with a stable id (`ms-...`) and goes out over the existing request channel (`message-send`). GM Command stores it in the campaign and acknowledges it. A replay of the same id never makes a second copy, and a failed save on the GM device rejects the request so the phone sends it again.
- **Routing.** A message between player characters is delivered automatically with no GM approval. The only restriction is the GM's own switch, "Hold messages between characters for my release" (off by default). Mail to the GM is never held. The GM releases or discards held mail from the GM Command Mailbox.
- **GM side.** Campaign "Mailbox" section (shortcut Ctrl+Shift+I): the GM's own inbox (mail sent to the GM, with Reply), held mail, and compose as the GM or as an NPC or organization to one character or the whole party. The GM does not see mail between player characters.
- **Phone.** Inbox, Sent, Outbox, Drafts, Archive; compose, reply, forward, archive, remove (hides on this phone only; never recalls), search, unread marks. Messages are read offline from the last confirmed copy; writing offline queues in the Outbox. A refused message stays in the Outbox with the reason and can be edited and sent again.
- **Pictures (built, owner ruling R1).** A message carries up to three pictures (PNG, JPEG, WebP, GIF). On the phone each picture is shrunk to fit (about 200 KB in total, because the sharing server caps a request); the GM host stores them as its own images and rejects anything that is not a picture, is too many, or is too large, with a reason. A recipient is granted only the files of messages they can see, as content-hashed files over the existing file path, and can view a picture or save it to the phone. Held messages' pictures reach only the sender until released. GM Command can attach pictures when writing as the GM, an NPC or an organization. Pictures are included in a campaign export. Pictures are not kept in phone drafts. Documents (PDF) and attaching existing Evidence or maps are not built.
- **System notifications (built, owner ruling R2).** The software writes notices to the character an event concerns, using only facts the engines already hold, with no invented fees, deadlines or consequences. Each has a stable id from its event, so a replay or restore never duplicates one, and they are saved in the same write as the ledger change that caused them. Triggers: (1) *Order confirmed* when a checkout creates an order, with the lines, total and payment method; (2) *order moves*: being prepared, dispatched, delivered, collected, cancelled (with any refund), could not be completed, return processed, with the GM's step note if there is one; (3) *Statement for month N* for each month the finance ledger processes (last three after a long jump), listing income, lifestyle and debts, installment payments, and on the latest month the balances and an overdue status if there is one; (4) *Payment received* when the GM pays a job, with the amount and account the GM entered. Sender: Cindrix Market and Cindrix Financial in Core, neutral labels ("Order notice", "Account statement") in Signal Lost and Dead Zone because the canon names no sender there, and the job's client for a payment. Notices have no Reply button. Not generated: job accepted or declined (already answered on the Missions board), repossession and hold decisions (they stay in Financial).
- **Writing to the whole party (built).** A player can address a message to the GM, one other character or the whole party; the party gets it except the sender. This is how players share a map (see the Maps document).
- **Privacy.** A character receives only mail addressed to them (or to the whole party) and their own sent mail. Held mail is visible only to its sender, as "waiting for your GM". Discarded mail is hidden. Covered by `mail.test.ts` and the two-character GM Command test.

**Not built.**
- Attachment types other than pictures (documents, maps and evidence as attachments).
- Signal Lost restricted communications and Dead Zone dispatch/delivery limits. The canon text does not define concrete limits, so none are invented: the GM applies them by hand with the hold switch, by writing as an NPC, or by not releasing a message.
- Mail between player characters is stored on the GM host (in the campaign) but is not shown in the GM Command interface. Confirm that is the intended privacy line.

### Owner rulings on the questions above (2026-12-03, owner-directed; see BLACKBOX-OS-APPROVED-DECISIONS.md)
- Attachments: build them. The recipient can view an attachment or save it to their phone.
- System notifications (orders, financial statements and similar): build them; Claude writes the wording and triggers from existing events only.
- Era delivery limits: none; delivery stays as built (the GM hold switch is the only restriction).
- Player-to-player mail stays hidden from the GM screen (the privacy line as built is confirmed).

