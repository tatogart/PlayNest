# Retro Social

See [RETRO_SOCIAL_PLAN.md](../RETRO_SOCIAL_PLAN.md) for the audited base, stage plan, delivered features and explicit remaining scope.

## Local run

Node.js 24 LTS: `npm ci && npm run dev`, then open http://localhost:3000. Create a private room or join a code, enter a guest username, or use Login.exe / Register.exe. Registration requires a unique username/email and a 10+ character password containing a letter and number. Confirm Password is validated by client and server. Guest conversion is Register.exe while signed in as a guest and preserves the same user ID.

In the world use WASD, Space and mouse/touch. Approach a computer and press E or click it to open PlayNest OS. The upper-left menu also opens all apps. Play.exe contains readiness and round settings; Chat.exe contains room chat (or friend messages when outside a room). The back-to-world button hides the computer without leaving the room. Leaving an activity removes that participant from scoring/actions while preserving room membership. Room exit remains available in the world and Play.exe.

## Data compatibility

`users.email` is added only when absent, with a unique partial index for non-null addresses. Existing username logins, IDs, avatars, stats and settings remain valid; settings use merged defaults rather than rewriting old records. Mute preferences and secret discoveries use small additional tables. Before first operator upgrade, take a SQLite online backup and test restoration; never copy only a live WAL database file. Backups and databases are ignored by Git.

Registered users can delete their own account only after password confirmation and typing DELETE. Related private messages, relationships, sessions, reports and history are removed transactionally. Guest deletion still requires explicit DELETE. Cookie sessions use secure production flags; a non-remembered login uses a browser-session cookie with a 12-hour server lifetime, while remembered sessions last 30 days. Login has IP and per-identifier attempt limits.

Email delivery is intentionally unavailable. `/api/auth/recovery` returns `available:false`; `/api/auth/recover` returns 503 and does not claim delivery. Configuring a real transport, reset tokens and verification remains a release step.

## Privacy and world authority

There is no public room discovery or public room creation. Private codes/links are the entry points. Profile detail access checks friendship and profile visibility; room events check membership, object distance and activity state. Movement uses shared collision geometry and server integration at 10 Hz. Secret discoveries and earned cosmetics are checked on the server. New client content never sets another player's position or score.

Room events are in-memory and shared by all participants. Every online player can help resolve an event; expired events clear automatically. Frozen-computer events block its interaction until resolution. A secret object opens Terminal.exe, a fictional console with help/status/who/time/clear commands; it never runs OS code.

## Gameplay scope

Draw.exe and Quiz.exe retain their complete network loops. Meeting.exe, Office.exe, Support.exe, Mystery.exe and Party.exe use real synchronized question/puzzle rounds. Their roleplay mechanics remain limited; they are not advertised as full job simulators. Race.exe, Hide.exe and Board.exe are shown only as roadmap entries.

The five spaces use procedural original geometry and palettes, sharing a collision/interaction contract. Large exploratory maps and player-owned furniture are not complete. Avatar clothing, glasses and badges unlock at explicit game/win milestones; an unearned cosmetic is rejected by the server.

## Verification

Run `npm run typecheck`, `npm test`, `npm run build`, then `npm run test:e2e`. Browser tests start the built server on 3100. In environments with a read-only home, set `PLAYWRIGHT_BROWSERS_PATH=/tmp/playnest-browsers` during installation and testing.

The suite covers the original room/game/security paths plus legacy schema migration, guest upgrade, email login, remember-session, reset-service limitation, deletion, mutes, profile privacy, object proximity, shared events, earned items and leaving an ongoing activity. Browser scenarios cover complete two-client Draw/Quiz/Meeting rounds, world movement/computer access, English UI, all theme modes/account restoration, context menus/windows and mobile avatar/touch controls.

No new runtime dependency was added. The world and apps are lazy chunks, rendering quality controls DPR/shadows and the world renderer pauses behind the OS. Actual VPS capacity, long soaks, physical phones and human audio listening still need validation. GitHub Actions builds artifacts off the VPS; no VPS deployment is configured by this change.

Current local result: 14 server/integration tests pass, including the legacy-database migration and leaving a three-person activity. All four browser scenarios pass locally, including the five space layouts and hidden terminal. The initial JS remains approximately 314 KB / 102 KB gzip, plus lazy OS/account/apps/world chunks; no package or lockfile change was required. The source branch backup passed SQLite `integrity_check` before preview migration.
