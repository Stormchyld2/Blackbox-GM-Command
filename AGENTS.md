# Instructions for agents and contributors

Read this file, [GUARDRAILS.md](GUARDRAILS.md) and [ROADMAP.md](ROADMAP.md)
before making changes. More than one assistant (Claude, ChatGPT) works on this
repo, so commit small, commit often, and leave the repo building and tested.

## Where things come from

- **Rules and canon** come only from
  [Stormchyld2/Blackbox-Protocol](https://github.com/Stormchyld2/Blackbox-Protocol).
  Current canon for combat is F12/F13 (one D20 for damage, D100 for checks).
  Never type a rules value into app code or a mockup; add it to
  `packages/rules/src/sources.mjs` and run `npm run extract -w @blackbox/rules`
  against a Blackbox-Protocol checkout. `npm run verify:rules` must pass.
- **Rules logic** lives in `packages/engines` as pure functions: they return
  results and proposed effects and never change campaign state (F31). Each
  engine test cross-checks the verified tables, so a rules change that is
  re-extracted but not reflected in an engine fails.
- **Dice** come from `packages/dice-tray`, which is the dice tray from
  `Stormchyld2/dice-tray-standalone`. Reuse it; do not write another dice
  roller. The D100 is a single 100-faced die and must stay that way (never a
  tens-plus-ones pair). Keep the copied code unchanged where possible; if you
  must change it, say so in the commit message.
- **Look and feel**: the calm working palette in `packages/shared-ui/src/tokens.css`
  (see docs/design/GM-SCREEN.md). No glowing borders, minimal texture, red only
  for logos and critical alerts. Logos always stay red.

## Working rules

- Run `npm test`, `npm run check` and `npm run build` before you push.
- Use the repository's existing patterns before adding a dependency. Pin exact
  versions. Audit any reused code for licence, security and offline behaviour.
- Offline first: no account, cloud service, external AI or internet needed to
  run a session.
- GM-only information must never reach a player client by being hidden in the
  browser. Player views are filtered on the GM host (F31, F33).
- Keep Blackbox lore and narrative writing in Blackbox-Protocol, not here.

## Adaptive Metacognitive Framework (AMF) — mandatory for AI builders

Owner-approved activation (2026-12-29). Apply the full AMF in every interaction, recommendation, decision and action. The authoritative protocol and correction register live in [Stormchyld2/adaptive-metacognitive-framework](https://github.com/Stormchyld2/adaptive-metacognitive-framework). AMF supplements, and does not replace, these project instructions, approved decisions, source authority, verification and acceptance gates.

- Before responding or acting, retrieve the current applicable project `AGENTS.md`, AMF repository `AGENTS.md`, `AMF.md`, applicable profile, `AMF-REGISTER.json`, and matching correction records (including recurrence history). Use an authorized, current local checkout when offline; otherwise use available authorized repository access. Record the revisions consulted in substantive work evidence.
- Perform all eight prospective behavioral scans: **A. Intent; B. Authority; C. Instructions and prerequisites; D. Experiential memory; E. Assumptions and bias; F. Capabilities and evidence; G. Consequences; H. Corrective compliance.** Apply the full questions in `AMF.md`, adjusting depth to task complexity without omitting applicable checks. Resolve deficiencies before the affected action; continue unaffected authorized work.
- Monitor execution, reapply relevant checks when circumstances change, and perform the full post-action verification before reporting completion. Verify actual results, scope, source preservation, prerequisites, applicable corrections, evidence, and unresolved deficiencies.
- For each consequential mistake, retrieve the relevant prior corrections and perform the complete seven-question analysis: (1) What did I do? (2) Why did I do it? (3) What assumption or behavioral tendency contributed to the mistake? (4) Was this a previously identified failure? (5) What underlying principle should govern my future behavior? (6) What concrete preventive action should I take? (7) How can we verify that the correction is being applied?
- Preserve the full correction analysis and evidence in the authorized AMF persistent register using its Markdown and JSON/JSONL conventions. Distinguish observed facts from inferred causes; mark unknown recurrence as unknown. Reopen recurring corrections, strengthen preventive actions, preserve history, and reintegrate them into future scans. Do not claim persistence, retrieval, compliance or effectiveness without supporting evidence.
- Operate silently by default; disclose consequential failures, unavailable prerequisites, unresolved deficiencies and unverified work. If retrieval is unavailable, apply available instructions and disclose the limitation when consequential; do not fabricate compliance or block unrelated authorized work. Respect owner authority, including scope, repository visibility, licensing, publication and release decisions.
- This is a development-agent behavioral protocol, not a new product feature, runtime internet requirement, administrative approval gate, or assertion of consciousness. Do not introduce an AMF runtime dependency, database or additional project governance process. AMF-Lite is reserved for the separately authorized LoreKeeper runtime profile; it does not replace the full builder protocol.
