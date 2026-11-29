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
