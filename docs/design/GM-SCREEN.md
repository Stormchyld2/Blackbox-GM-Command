# GM Screen design

## Goals
A GM sits at this screen for 4–6 hours. It should read like a good printed GM
screen: everything on one spread, the most-used tables first, plain ruled rows.
It borrows the player handbook's thin rule lines and section headings, and
drops what tires the eyes: glow, heavy texture and saturated red everywhere.

## Layout
- **Toolbar** (always visible, including fullscreen): BP emblem, GM Command,
  index and side-panel toggles, **Dice Tray** (primary button, <kbd>D</kbd>),
  Settings, **Fullscreen / Exit fullscreen** (<kbd>F</kbd>, <kbd>Esc</kbd>).
- **Left: reference index.** Jumps to any section.
- **Middle: reference columns** in screen order Checks, Combat, Injury & dying,
  Stress. Each column scrolls on its own and links to its source document.
- **Right: GM tools** with tabs: Check (D100 calculator with outcome ranges) and
  Notes (session scratch notes, saved on the device).
- **Modals** for the dice tray and settings, so the screen keeps its space.

Fixed layout, with light customisation: the layout is a list of panels, and
Settings can show, hide and reorder columns. Saved layouts and drag and drop
can build on the same list later; free-form dragging is deliberately not the
default because it tends to get rearranged mid-session.

## Panels and modals
Rule of thumb: information a GM needs **all the time** is a panel on the
screen; **everything else** is a modal that is always one click or one key
away (dice tray, settings, and from Block 02 the reference modals: Combat
extras, NPCs, Investigation, Social, Travel, Survival, Economy). A search modal
(Ctrl+K) reaches every table, and a GM can pin any modal to the screen as a column.
See ROADMAP.md, Block 02.

## Palette
| Token | Value | Use |
|---|---|---|
| Deep charcoal | `#121416` | App background |
| Graphite | `#1D2024` | Panels and reference tables |
| Gunmetal | `#30353B` | Borders and separators |
| Soft silver | `#E2E0DC` | Primary text |
| Muted silver | `#A0A5AB` | Secondary text |
| Muted crimson | `#A82D32` | Selected tabs and active controls (default accent) |
| Blackbox red | `#ED343B` | Branding marks and critical alerts only |

Accents (Settings): muted crimson `#A82D32`, frost blue `#6F96B5`, neutral silver
`#A9AEB4`. The logos stay red in every accent.

## Mockups
`images/mockups/gm-screen-chatgpt-mockup.png` is a layout reference only. Its
table values are illustrative and are not Blackbox rules (for example its
"Routine ≤85" ladder and "D20 Conditions" table do not exist in canon).
