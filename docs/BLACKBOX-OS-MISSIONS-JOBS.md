# Missions & Jobs — GM Command and Blackbox OS

2026-12-03. Product requirements; implementation and existing capability audit pending.

## Shared workflow
Reuse existing campaign/mission, calendar, split-party time, occupation/competency, inventory and financial engines. Support assigned missions, public contracts, group assignments, personal objectives, ordinary employment and recurring work. Player interface: board, active/completed/archived records, requirements, objectives, deadlines, duration, compensation, personnel, attachments, progress notes, reports, applications/acceptance and offline access. Personal objectives private by default; official outcomes and compensation GM-authoritative.

## GM Command required functions
Create/edit/publish/withdraw jobs and missions; public or authorized private/targeted distribution; requirements, duration, compensation, applicants, assignments, progress, completion, expiry and payment. Support recurring employment without manual daily reposting. Automatically generate a couple (default two) random jobs per in-game week, plus any GM-authored listings. Use campaign calendar and era/location-appropriate templates grounded in canonical occupations and economy; GM can edit, withdraw or disable generated listings. Suggested template-based implementation, no external AI dependency. Prevent duplicate generation on reload/reconnect/calendar replay; handle multi-week advancement. No new compensation or employment mechanics without approval.

## Blackbox OS
Receive authorized listings and assignments from GM Command; browse/apply/accept/negotiate where permitted; view job history and notifications. Offline reads and queued requests with stable IDs, host validation, profile isolation. Core conventional jobs/contracts; Signal Lost emergency and available employment; Dead Zone settlement job board, skilled/general labor, community work, caravan contracts and barter compensation where canonical rules permit. Android/browser parity. Suggested dashboard label Missions & Jobs.

## Delivery gate
Audit existing GM Command functions against these requirements before implementation; reuse existing code and implement only gaps. Coordinate with Claude's GM Command work. Verify weekly generation, manual publishing, access filtering, application/assignment, time advancement, completion, compensation, duplicate-safe synchronization and offline recovery end to end. Do not mark complete until native/runtime integration verified.

## Implementation status (2026-12-03)
Built: the 30 sample missions are extracted from `notes/MISSION-BOARDS.md` (`reference.missionBoards`; Core and Signal Lost approved, Dead Zone still proposed). GM Command has a Missions and jobs section (GM-written jobs only: draft, publish, withdraw, close; public or named characters; pay in kind as text; optional money amount paid through the existing ledger, once), applications from players that wait for the GM, and the weekly generator (default two per in-game week, configurable, 0 is off, drafts or straight to the board, no repeat for a week, at most four weeks caught up after a long jump). Dead Zone sample jobs are used only when the GM turns the proposed entries on. Blackbox OS shows the board, My jobs and Past, works offline from the last confirmed copy, and queues applications with stable ids.

Open: no expiry is applied to generated jobs (the source gives none); GM closes them. Accepting or declining a targeted assignment from the phone, personal objectives, progress notes and reports, attachments, and notifications are not built. Money pay is whatever the GM types; Signal Lost and Dead Zone compensation in goods or barter stays text (D3).
