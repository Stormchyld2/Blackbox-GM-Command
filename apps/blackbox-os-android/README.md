# Blackbox OS (Android)

The player companion as an installable Android app. It bundles the same player page the browser uses
(`apps/blackbox-os-web/player.html`), so the app opens with no connection, keeps one profile per character (adding the
link from GM Command is the sign-in), queues requests while offline, and sends them when GM Command's sharing server is
next reachable on the Wi-Fi.

- `npm run build` copies the page to `dist/`; Tauri packages `dist/`.
- The APK is built by `.github/workflows/blackbox-os-android.yml` (sideload; see the release notes it drafts).
- The sharing server is plain HTTP on the local Wi-Fi, so the build allows cleartext traffic. The app has no other network use.
