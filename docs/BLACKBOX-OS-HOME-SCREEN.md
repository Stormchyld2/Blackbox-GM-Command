# Blackbox OS — Home screen and native navigation

Approved design, 2026-12-03. Blackbox OS looks like an in-universe smartphone operating system while open, but is an ordinary application, never a replacement launcher or device OS.

## Home screen
- Android-inspired individual application icons with labels, not dashboard tiles. Nine home icons: Characters, Inventory, Shop Online, Financial, Dice Tray, Evidence, Notes, Missions & Jobs, Maps.
- Permanent bottom dock: Mailbox, Contacts, Settings.
- Numeric unread/action notification counts on applicable icons, scoped to active character.
- Two tappable widgets: profile (portrait/name/occupation/era, GM Command connection, Condition Rating, available funds, carried weight) and campaign clock (in-game date/time). Profile/name opens character sheet; connection opens sync settings; condition opens condition details; funds opens Financial; weight opens Inventory; clock opens campaign calendar. Display confirmed data and clearly indicate stale/offline state.
- Blackbox OS branding and notification access. No simulated system status bar, battery, signal, Wi-Fi, real-world clock, navigation bar, gesture indicator or phone bezel.
- Three-by-three icon grid is a proposed responsive default; icon rearrangement, custom wallpaper and pull-down in-app notification panel are proposals, not approved implementation requirements.

## Native navigation
Use actual Android system status/navigation bars and respect system insets. Native Back button/gesture traverses internal navigation or closes current panel; native Home and Recents retain normal Android behavior. Do not intercept Home or replace launcher. Provide an in-app Blackbox OS home shortcut on section screens. Native notifications where supported, respecting permissions and profile privacy. Browser uses same responsive interface, native browser Back/Forward history and in-app home shortcut, no simulated device chrome. Preserve offline-first shared WebView/browser architecture.

## Verification
Test native Android Back/gesture and system Home/Recents, browser history, internal home shortcut, responsive layouts, widget routing, profile-specific notification counts, offline state and no duplicated system chrome. No implementation or native runtime verification claimed by this document.
