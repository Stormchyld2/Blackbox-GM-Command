# @blackbox/synchronization

Offline sync primitives shared by GM Command and Blackbox OS (roadmap block B1). No network code lives here;
transport stays in the sharing server and the player page.

- `viewStamp` / `stampView` / `isStale`: every published view carries `{ era, day, revision, epoch }`, so a
  player device can show "as of day N" and tell a fresh GM session from an old cache.
- `assetRefs` / `missingAssets`: files are content-addressed (SHA-256 hex id), so only changed files transfer.
- `AssetStore`: player-side file store (IndexedDB with an in-memory fallback). Quota and write failures are
  thrown to the caller, never swallowed.

Real IndexedDB behaviour on a device is not verified by the unit tests (they use the memory backend).
