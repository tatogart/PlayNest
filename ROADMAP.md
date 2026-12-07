# PlayNest roadmap

Current Retro Social scope and remaining work: [RETRO_SOCIAL_PLAN.md](RETRO_SOCIAL_PLAN.md). Earlier sections below document the Alpha/Retro Party milestones.

## Delivered in this PR

Foundation, accounts/guests/sessions, real rooms, shared procedural house, authoritative movement, room chat, Draw and Quiz game loops, friends and DMs, basic safety tools, CI and deploy templates. Validation results are in docs/VALIDATION.md.

## Retro Party redesign

Delivered PlayNest OS desktop, movable/minimizable persistent windows, a taskbar/Start menu, original pixel graphics/cursors/synth sounds, themes/wallpapers, real ready states and configurable rounds. Draw and Quiz have distinct retro interfaces. Existing games, account APIs and database schema are retained. See docs/RETRO-PARTY.md.

## Before public Alpha release

- Validate on the actual 1 vCPU / 1 GB Ubuntu 24.04 host and real low-end phones; tune `MAX_ROOMS` / `MAX_PLAYERS` from measurements.
- Human visual/mobile playtesting, accessibility audit, sustained reconnect/soak tests and real constrained-memory tests.
- Install domain, HTTPS certificates, backups and manual report-review operations; confirm safety copy and moderation staffing.
- Add password recovery and safe guest upgrade; establish retention/deletion policy for inactive accounts, reports and game history.
- Expand moderation beyond a simple word/link filter, define a Russian-language moderation policy, add operator interface and audit trail.
- Harden long-lived operation: bounded retention/pruning for history/reports, inactive guest cleanup and per-account login lockout shared across source IPs.
- Expanded question bank, round answer reveal and detailed game result history.

## Next functional stages (not implemented)

1. PlayBoard: tic-tac-toe → connect four → memory; each with authority and disconnect tests.
2. PlayRace and PlayHide: checkpoints, race timing, seekers, hiding/search phases and collision maps.
3. PlayParty: associations, voting, reaction challenges and collaborative puzzles.
4. More House areas: real yard, TV, object interactions, richer clothing/accessories and dances.
5. Social: dedicated recent players, invitations/inbox, granular profile privacy, more achievements/statistics.
6. URL routing/history, deep links to sections, improved screen-reader/touch camera experience and low quality graphics mode.
7. Optional WebRTC voice only after safety, permission and mobile checks. No media over Socket.IO.
8. Currency/store after Alpha. No real-money payments in Alpha.

## Infrastructure evolution

Single Node process with SQLite WAL and in-memory rooms first. Add process-level CPU/RAM telemetry, longer performance traces, reconnect-resume protocol and crash recovery only as evidence warrants. Do not build assets on the small VPS or deploy heavy containers by default.

### Owner follow-up: quiet waiting flow and updates

- Implemented: static clean title/desktop wallpaper instead of 3D waiting rooms, immediate 2D lobby, clearer light/dark settings, additional original sound cues and optional typing sounds.
- Prepared and locally tested: opt-in updater, manual GitHub release workflow, checksum verification, active-room deferral, SQLite backup and failed-startup code rollback. Not installed or enabled on a VPS; no release published.
- Later with the owner: review, initial deployment, environment/required-approval configuration, disk-retention operations, real SMTP/provider delivery and email confirmation tokens.

- One-command Ubuntu 24.04 first installer is prepared with HTTPS/renewal, free sslip.io hostname support, existing-data/port checks and opt-in updates. Installation plan tests use isolated files and mocked system services; actual ACME issuance and target VPS startup must be observed when the owner runs it.
- Version tag pushes can publish tested Alpha distribution releases without merging feature branches. Updater now bounds its own release/snapshot retention and checks free disk space.

### Gmail email confirmation

- Implemented: real Gmail SMTP transport, account-bound one-use codes, persistent resend/attempt budgets, additive verification flag, RU/EN registration/settings screen and private interactive VPS setup.
- Requires owner configuration and actual inbox validation before delivery is considered working on the VPS. Password recovery and login MFA remain separate unfinished work.
