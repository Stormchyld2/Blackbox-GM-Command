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

## Phase 2 (built in this PR): local-network cast page
The desktop app can serve a tiny read-only page on the local Wi-Fi (Rust,
standard library only, opt-in, off by default). The GM opens Cast, presses
"Start sharing on Wi-Fi", and opens the shown address (with a random
per-session key) in any browser on the same network. The page polls once a
second and shows the current image on black (old-browser-safe JavaScript). It
needs a router but no internet. It serves only the image the GM sent, behind
the key, over GET; it cannot reach the campaign. Trade-off: it opens a local
port, so Windows asks about the firewall (private networks only), and anyone on
the Wi-Fi with the address can watch.

## Support matrix (everything below works with no internet)
Entries marked "(unverified)" are from general knowledge or search listings
and need a test on the real device.

| Device | Phase 1: HDMI / Windows display | Phase 2: Wi-Fi page | Notes |
|---|---|---|---|
| Any TV or projector with HDMI | Yes | n/a | Most reliable |
| Windows Miracast TVs (many Samsung, LG, Sony, Roku, Fire TV) | Yes via Win+K (unverified per model) | n/a | Flaky on some models |
| Samsung / LG / Sony / Android TV browser | n/a | Yes (unverified per model) | Type the address in the TV browser |
| Fire TV | Miracast mirroring (unverified) | Silk browser (unverified) | |
| Roku | Miracast mirroring (unverified) | No: no browser | HDMI fallback |
| Apple TV | n/a | No browser; an iPad/iPhone on the Wi-Fi can open the page and use AirPlay | AirPlay receiving is proprietary; not built |
| Tablets, phones, laptops | n/a | Yes, any browser | Good for a player-facing tablet |
| Chromecast | n/a | Only by casting a browser tab showing the Wi-Fi page | App does not use the Google Cast SDK (needs internet) |
| DLNA/UPnP TVs | n/a | Not yet | Phase 3 candidate |

## Build order by coverage per effort
1. HDMI and Windows display (done): covers every TV with an input.
2. Wi-Fi page (done): covers every smart TV browser, tablet and phone.
3. DLNA/UPnP "push to TV" (later): SSDP discovery and SOAP; many Samsung, LG
   and Sony TVs accept it, but support varies by model. Worth it only if
   testing shows TVs that have neither a browser nor Miracast.
4. Not planned: AirPlay (proprietary), Google Cast SDK (internet).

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
2. ~~Phase 2 (LAN page)?~~ Decided yes (Jason, 2026-11-30): as many offline methods as possible.
3. Maps: want a dedicated Maps section with images on Locations, or are map
   handouts enough? (That touches the Campaign tab, so it waits for the
   campaign workflow to land.)

## Verification
Unit tests cover the shortcut, modal, input checks and the cast view's
show/blank messages. The Rust window code is compiled by the Windows build;
multi-monitor placement can only be checked on real hardware.
