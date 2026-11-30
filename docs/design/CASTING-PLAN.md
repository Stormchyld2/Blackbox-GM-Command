# Casting plan

Goal (Jason, 2026-11-30): show **player-facing** information on a TV or
projector: handout images, maps and similar. Never the GM Screen, never GM-only
data. The app stays fully offline (GUARDRAILS 8).

## Principles
- **A separate player view, fed only by explicit "show this".** The cast window
  renders one image on black. It has no access to the campaign record; the GM
  window sends it only the image bytes the GM picked (GUARDRAILS 6, 7).
- **One casting engine, two doors.** A Cast button and Ctrl+Shift+W open the
  same Cast modal from the main program top bar and the GM Screen toolbar, so
  casting works mid-session without leaving the GM Screen.
- **Maps are images.** A map is a handout image today (add it under Handouts and
  it appears in Cast). There are no GM annotations or hidden layers in an image,
  so nothing extra can leak. Fog-of-war or reveal layers are a later phase.

## Phase 1 (this PR): second screen
The desktop app opens a second chrome-free window (`?cast=1`, same bundled
page) fullscreen on a chosen monitor. The GM window sends images over a
`BroadcastChannel`. Works offline.

| Output | Works how | Offline |
|---|---|---|
| TV/projector on HDMI or DisplayPort | Windows extended display; pick it in Cast | Yes |
| Wireless TV with Miracast | Windows "Connect" (Win+K) makes it an extended display; same as HDMI | Yes, local Wi-Fi Direct |
| Browser dev build | Pop-up window the GM drags to the second screen | Yes |

## Phase 2 (proposal, not built): LAN cast page for TVs, tablets, phones
The app serves a tiny read-only page on the local network (Rust, opt-in, off by
default, random per-session PIN in the URL). Any browser on the table's Wi-Fi
(smart TV, tablet, a player's phone) opens it and shows what the GM sends. It
needs a router but no internet. Trade-offs: opens a local port (Windows
firewall prompt), and anything it serves is by definition player-visible, so it
only ever gets the same explicit "show this" payload.

## Roku TVs
Roku has no built-in web browser, so the phase 2 LAN page does not help there.
Roku supports Miracast screen mirroring from Windows (Win+K), which makes the
TV an extended display, so phase 1 covers it. Mirroring is the flaky part on
Roku: it works on many models but needs a Miracast-capable PC and Wi-Fi
adapter, and forum reports of failures are common. Reliable fallback: HDMI.

## Not recommended: Chromecast / Google Cast
The Cast SDK loads from Google's servers and needs the internet, which breaks
the offline rule. A Chromecast can still show phase 2's LAN page if its owner
casts a browser tab, but the app does not integrate with it.

## Open questions for Jason
1. ~~Mark handouts revealed when cast?~~ Decided yes (Jason, 2026-11-30):
   casting a handout image marks its handout revealed.
2. Phase 2 (LAN page): wanted?
3. Maps: want a dedicated Maps section with images on Locations, or are map
   handouts enough? (That touches the Campaign tab, so it waits for the
   campaign workflow to land.)

## Verification
Unit tests cover the shortcut, modal, input checks and the cast view's
show/blank messages. The Rust window code is compiled by the Windows build;
multi-monitor placement can only be checked on real hardware.
