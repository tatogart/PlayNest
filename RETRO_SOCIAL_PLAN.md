# Retro Social implementation plan

Base: current development branch `feature/retro-party-redesign`, commit `5829443`.

## Audit

- Retain the single existing Fastify/SQLite account system, opaque cookie sessions, room authority, Draw/Quiz and the procedural house. Existing tests cover these functions.
- The current desktop is the primary screen, with decorative copy and repeated navigation. Move it behind a computer/menu and put the world/menu first.
- Existing registration has no email, guest conversion, deletion or reset service. Extend existing users additively; never recreate or clear the database.
- Current themes are local light/dark and not reliably account-synchronized. Add Dark/Classic/System, language and quality preferences to the existing settings JSON.
- Only Draw and Quiz are implemented. Race/Hide/Board and the newer activity names must not be presented as playable unless implemented and tested.
- Public room listings currently exist. Disable public discovery/creation in this release; private code/link access remains.

## Stages and checks

1. Account and privacy foundation: additive nullable email migration, sign-in by username/email, confirmation/strength checks, remember-session, guest upgrade, deletion, explicit mail-service limitation, settings merge/sync, profile visibility, mute and private-only rooms. Test migrations and permissions.
2. New world-first interface: minimal title menu over an animated procedural environment, dark default, computer-accessible OS, English .exe application registry/icons, working context menus and retained applications.
3. Social spaces: five original low-poly layouts, nearby computers/interactions, shared room events and a first complete collaborative activity loop. Keep unimplemented activities in the plan.
4. Localization and cosmetics: Russian/English UI, account-persisted settings, earned cosmetic inventory/achievements, graphics quality and optional CRT. No payments.
5. Regression checks: types, server tests, build, independent-browser multiplayer, account flows, windows, localization, themes and mobile. Commit stages, push, create a reviewable PR. No VPS deployment or automatic merge.

## Known operational limits

Password recovery must report unavailable until a real mail transport is configured. No fake delivery. Real device/audio/target-VPS certification requires subsequent operator testing. New online activities remain server-authoritative; no local multiplayer simulation.

## Implementation status

Delivered in this branch:

- World-first title menu; OS opened from the game menu or a server-checked nearby computer. Original desk/CRT models and five floor-plan variants: Retro Office, Computer Club, Cozy Apartment, Chill Room and Game Studio.
- Private-only create/join; profile visibility, mute/block/report controls and participant permissions. Public discovery and voice remain disabled.
- English `.exe` application titles and distinct pixel signatures; context menus, window persistence and mobile adaptation; working Chat/Friends/Profile/Inventory/Achievements/Help/auth apps.
- Dark default (#121212 / #202020 / #292929), Classic and System. Theme/language/graphics/CRT/audio/wallpaper/accent preferences are merged into existing account settings and restored on login.
- Username+email registration with confirmation/strength checks; username/email login, optional persistent session, guest conversion preserving identity/progress, session revocation and account deletion. Recovery honestly reports no mail transport; emails are not verified or delivered by this environment.
- Existing Draw/Quiz preserved. Meeting/Office/Support/Mystery/Party are implemented as server-owned multiple-choice/puzzle rounds, with real clocks, scoring, disconnect handling and results. These are first activity loops, not complete roleplay/office simulations.
- Shared timed light/freeze/atmosphere/task/secret events and joint resolution votes; hidden-terminal discovery, an actual harmless game console, earned glasses/jacket/suit/badge cosmetics. No payments.
- Russian/English dictionaries and translated game prompts/options. App titles remain English. Low/medium/high rendering, lazy apps/world, reduced-motion handling and optional CRT.

Still planned (not presented as ready):

- Race.exe, Hide.exe and Board.exe: these mechanics were absent from the source branch.
- Physical office tasks, rich NPC roles, unique 3D meeting/office mechanics, persistent furnished workspaces, furniture ownership and expanded clothes/dances.
- Real email transport/reset tokens/email verification, physical low-end/mobile Safari testing, human audio review and capacity certification on the target VPS.

A verified SQLite backup was created under ignored `data/backups/` before running the new preview. The migration is additive and idempotent and has a dedicated legacy-data regression test. No production host was touched.

## Owner's follow-up: remove waiting scenes

The owner clarified that the dictated request meant “remove clutter and 3D waiting rooms.” The UI now uses a quiet wallpaper and direct 2D multiplayer lobby; 3D code remains outside the loaded interface. Removed empty-seat decorations and duplicate activity selection, clarified Light/Dark/System, added text-free wallpapers and eight additional original sound cues. An opt-in release updater and manual GitHub build/publish workflow are prepared with integrity/backup/rollback tests. No release, timer or deployment has been executed. Email confirmation remains a later step requiring a real delivery provider.

## Gmail confirmation follow-up

Added an additive `email_verified` flag and account-bound six-digit confirmation codes, HMAC storage, expiry/attempt/resend budgets, Gmail TLS transport, RU/EN registration/settings screens and an interactive private setup command. Existing auth/progress remains usable; confirmation is not login MFA or password recovery. Automated verification uses a test mail adapter and never real Gmail credentials. Real SMTP/inbox validation remains the owner's setup step.
