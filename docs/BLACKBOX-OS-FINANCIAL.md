# Blackbox OS — Financial

Status: approved design, 2026-12-03; implementation pending.

Reuse GM Command's existing financial build, shared engines and reusable interface components wherever practical. No independent authoritative ledger or duplicated calculations. Provide account overview (cash, bank and pending transactions), deposit, withdrawal, character transfers, financing agreements/installments, transaction history, statements and eligible early repayment. No savings accounts. Core uses Cindrix Financial; Signal Lost uses the same services subject to campaign restrictions; Dead Zone uses Wallet with applicable currency holdings and transaction history. GM Command remains authoritative. Offline requests persist per profile, use stable IDs and are validated on reconnect; show last confirmed balances separately from pending transactions. Android and browser share the interface and protocol. Follow canonical financial rules and existing engine behavior; do not invent mechanics.

Acceptance: shared engine reuse, era routing, profile isolation, offline persistence, duplicate-safe synchronization, correct confirmed balances, applicable restrictions and Android/browser parity.
