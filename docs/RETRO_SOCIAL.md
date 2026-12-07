# Retro Social

See [RETRO_SOCIAL_PLAN.md](../RETRO_SOCIAL_PLAN.md) for the audited base, stage plan, delivered features and explicit remaining scope.

## Local run

Node.js 24 LTS: `npm ci && npm run dev`, then open http://localhost:3000. Create a private room or join a code, enter a guest username, or use Login.exe / Register.exe. Registration requires a unique username/email and a 10+ character password containing a letter and number. Confirm Password is validated by client and server. Guest conversion is Register.exe while signed in as a guest and preserves the same user ID.

The menu uses a static text-free wallpaper. Creating/joining opens a compact 2D Play.exe lobby with players, invitation code, readiness and round settings; no 3D waiting scene is loaded. Chat.exe contains room chat (or friend messages when outside a room). Main menu hides applications without leaving the room. Leaving an activity removes that participant from scoring/actions while preserving room membership. Room exit remains available in Play.exe and the main menu.

## Data compatibility

`users.email` is added only when absent, with a unique partial index for non-null addresses. Existing username logins, IDs, avatars, stats and settings remain valid; settings use merged defaults rather than rewriting old records. Mute preferences and secret discoveries use small additional tables. Before first operator upgrade, take a SQLite online backup and test restoration; never copy only a live WAL database file. Backups and databases are ignored by Git.

Registered users can delete their own account only after password confirmation and typing DELETE. Related private messages, relationships, sessions, reports and history are removed transactionally. Guest deletion still requires explicit DELETE. Cookie sessions use secure production flags; a non-remembered login uses a browser-session cookie with a 12-hour server lifetime, while remembered sessions last 30 days. Login has IP and per-identifier attempt limits.

Email verification now supports Gmail SMTP over authenticated TLS. It stays unavailable until the owner configures a Gmail app password and HMAC secret. `/api/auth/recovery` still reports unavailable: password reset is a separate unfinished feature. No reset delivery is simulated.

## Privacy and server authority

There is no public room discovery or public room creation. Private codes/links are the entry points. Profile detail access checks friendship and profile visibility; room events check membership, object distance and activity state. Movement uses shared collision geometry and server integration at 10 Hz. Secret discoveries and earned cosmetics are checked on the server. New client content never sets another player's position or score.

Room events are in-memory and shared by all participants. Every online player can help resolve an event; expired events clear automatically. Original object-interaction contracts remain on the server for compatibility. Terminal.exe is available from the desktop context menu, a fictional console with help/status/who/time/clear commands; it never runs OS code.

## Gameplay scope

Draw.exe and Quiz.exe retain their complete network loops. Meeting.exe, Office.exe, Support.exe, Mystery.exe and Party.exe use real synchronized question/puzzle rounds. Their roleplay mechanics remain limited; they are not advertised as full job simulators. Race.exe, Hide.exe and Board.exe are shown only as roadmap entries.

The five procedural-space sources remain in the repository but are outside the current loaded interface at the owner’s request. Large exploratory maps and player-owned furniture are not complete. Avatar clothing, glasses and badges unlock at explicit game/win milestones; an unearned cosmetic is rejected by the server.

## Verification

Run `npm run typecheck`, `npm test`, `npm run build`, then `npm run test:e2e`. Browser tests start the built server on 3100. In environments with a read-only home, set `PLAYWRIGHT_BROWSERS_PATH=/tmp/playnest-browsers` during installation and testing.

The suite covers the original room/game/security paths plus legacy schema migration, guest upgrade, email login, remember-session, reset-service limitation, deletion, mutes, profile privacy, object proximity, shared events, earned items and leaving an ongoing activity. Browser scenarios cover complete two-client Draw/Quiz/Meeting rounds, a static 2D waiting flow, English UI, all theme modes/account restoration, context menus/windows, wallpaper/sound settings and mobile avatar controls.

No new runtime dependency was added. Apps are lazy chunks and the former 924 KB world chunk is absent from the production build. Actual VPS capacity, long soaks, physical phones and human audio listening still need validation. GitHub Actions builds artifacts off the VPS; the optional updater remains uninstalled and disabled.

Current local result: 19 server/updater/integration tests pass, including live SQLite WAL backup and failed-startup rollback. Four browser scenarios cover the current 2D flow. The initial JS remains approximately 315 KB / 102 KB gzip, plus lazy OS/account/apps chunks; no package or lockfile change was required. The source branch backup passed SQLite `integrity_check` before preview migration.

## Follow-up: quiet desktop and deployment preparation

At the owner's request, the title and waiting flow now use a static wallpaper instead of 3D waiting rooms. Creating or joining opens Play.exe's 2D lobby immediately. The old procedural world source/server contracts remain for compatibility, but no Three.js scene or world chunk is loaded by the interface. Empty player seats, duplicate activity selectors and the wallpaper's decorative OS label were removed. Light/Dark/System options are clearly named; Plain and Quiet evening wallpapers have no text. Wallpaper, theme and optional keyboard sounds sync through the existing account settings.

There are now 17 original synthesized cues, with room entry/exit, readiness, window close/minimize and optional keyboard feedback added to the previous sounds. Settings includes a sound preview selector, shared volume and mute controls. Password fields never trigger keyboard feedback.

The optional release/update pipeline is documented in [DEPLOYMENT.md](DEPLOYMENT.md). It is disabled until installed and explicitly enabled by the owner; no VPS deployment or GitHub release publication took place. Email confirmation is a subsequent configuration/implementation step, not an already working feature.


## Email confirmation

Existing accounts remain usable and preserve progress; email is not silently marked verified. A configured registration opens a six-digit code form. Existing registered users can confirm in Settings.exe. Codes expire in ten minutes, are HMAC-protected with a separate root-configured secret, permit at most five guesses and are removed after success. Resend has a persistent 60-second cooldown; per-recipient and global rolling mail budgets survive restarts. Failures never claim delivery or activate a code. Status/code requests require the authenticated account, cannot select another recipient and check request origin.

This confirms the address; it is not login MFA and does not add password recovery. API tests inject an isolated test mailer and browser tests drive the actual verification server against a test mailbox adapter. Actual Gmail delivery requires owner setup and an inbox check; it has not been proven by the automated tests.
