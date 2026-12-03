# Blackbox OS — Mailbox

Status: approved design, 2026-12-03; implementation pending.

Provide Inbox, Sent, Outbox and Drafts; compose, reply, forward, archive, delete, search, read offline and receive attachments (photos, documents, maps, evidence, briefings). Support private player-character messages routed automatically through the sharing server without routine GM approval, GM correspondence, GM-controlled NPC/organization correspondence, and system notifications including orders and financial statements. In-game delivery restrictions remain under GM control and canonical era rules. Core digital messaging, Signal Lost restricted communications, Dead Zone correspondence/dispatches/notices share one underlying system.

Separate visible correspondence from technical synchronization envelopes. Persist character-specific messages, drafts, pending requests and cached attachments across restart and profile switching. Both Android and browser use the same sharing protocol, permissions and synchronization behavior. Android packaging and durable storage implementation are being investigated by Claude; no specific technology mandated here. Browser offline behavior must be verified in supported deployment contexts. No new tabletop mechanics.

Acceptance checks: offline compose/read, restart persistence, automatic delivery on reconnect, duplicate-safe retries, private recipient isolation, profile isolation, attachment access controls, GM-controlled NPC and era delivery restrictions, Android/browser parity.
