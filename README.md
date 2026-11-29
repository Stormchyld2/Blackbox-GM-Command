# Blackbox GM Command

The Blackbox Protocol GM workstation (**GM Command**) and player companion
(**Blackbox OS**), developed together in one private monorepo so they share
one set of rules engines, data and UI pieces. Game rules and canon live in
[Blackbox-Protocol](https://github.com/Stormchyld2/Blackbox-Protocol); this repo
never invents rules.

## What works now (Block 01)

The **GM Screen**: a plain, readable reference screen for long sessions.

- Four reference columns (Checks, Combat, Injury & dying, Stress) taken word
  for word from the canonical GM aids GM-01 to GM-04, with a link to the exact
  source revision on every column.
- A reference index on the left, and a **check calculator** and **session notes**
  on the right.
- **Dice Tray** button in the toolbar (or press <kbd>D</kbd>) opens the shared
  Blackbox dice tray as a modal: real single D100, D20, physics dice, history.
- **Fullscreen** and back (button, <kbd>F</kbd>, <kbd>Esc</kbd>).
- **Settings**: accent (muted crimson, frost blue, neutral silver), larger
  reference text, single-key shortcuts on/off, and show/hide/reorder columns.

## Layout

```
apps/
  gm-command/            GM workstation (Svelte 5 + Vite; desktop shell later)
  blackbox-os-web/       player companion, browser (planned)
  blackbox-os-android/   player companion, Android (planned)
packages/
  dice-tray/             the dice tray from dice-tray-standalone
  rules/                 verified reference data extracted from Blackbox-Protocol
  engines/               pure rules functions (D100 checks, damage, injury, stress)
  shared-ui/             palette tokens, accents, fonts, shared components
  mailbox/ synchronization/ sharing-server/   planned (see ROADMAP.md)
images/                  logos, icons, backgrounds, mockups
docs/                    architecture, design and decision records
tests/                   cross-package tests (planned)
```

## Develop

Needs Node 22.

```bash
npm install
npm run dev        # GM Command at http://localhost:1430
npm test           # all packages
npm run check      # Svelte and TypeScript
npm run build      # production build of GM Command

# Re-extract or verify the reference tables against a Blackbox-Protocol checkout
BLACKBOX_PROTOCOL_DIR=../Blackbox-Protocol npm run extract -w @blackbox/rules
BLACKBOX_PROTOCOL_DIR=../Blackbox-Protocol npm run verify:rules
```

Read [AGENTS.md](AGENTS.md) and [GUARDRAILS.md](GUARDRAILS.md) before changing
anything, and [ROADMAP.md](ROADMAP.md) for what comes next.

## Images

- `images/logos/` — Blackbox and Blackbox Protocol logos (logos always stay red)
- `images/icons/` — app and toolbar icons
- `images/backgrounds/` — backgrounds and textures
- `images/mockups/` — design mockups and references
