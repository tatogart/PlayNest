# One-command installer verification

Current release preparation additionally passes 26 installer/server/updater tests and four browser scenarios. Installer system commands are simulated against isolated temporary files: tests cover TLS-before-game order, account privilege checks, existing data/occupied-port refusal, certificate and health failures, explicit updates-off mode and free-hostname detection. No actual ACME certificate issuance or VPS service execution is claimed until the owner runs the command. The real tagged pipeline repeats types/tests/audit/build/browser checks before publishing artifacts. Older verification records follow.

# Current follow-up validation

The owner removed 3D waiting rooms. The loaded interface now has a static wallpaper and direct 2D lobby. Current checks: 19 server/updater tests, four browser scenarios (two-client Draw/Quiz/Meeting/chat, account/theme/wallpaper sync, mobile avatar flow, audio mute/keyboard preferences), strict types and client/server build. The 924 KB 3D chunk is absent. A packaged release layout was independently installed with production-only dependencies in a temporary directory, started and checked for expected version and client content. Updater tests cover checksum/path/link rejection, active-room deferral, live SQLite WAL backup and failed-startup rollback. No VPS or release publication was performed. systemd template verification in Cloud was blocked by the read-only `/run/systemd` path; validate the units on the owner's Ubuntu host before installation.

The measurements below are historical Alpha/Retro Party results, not current-host capacity certification.

# Validation

Current Retro Social checks (6 December 2026): 14 server/integration tests and 4 browser scenarios pass. See [RETRO_SOCIAL.md](RETRO_SOCIAL.md). Earlier sections below record the Alpha/Retro Party baseline.

## Alpha baseline · 5 December 2026

For the later Retro Party redesign, see [RETRO-PARTY.md](RETRO-PARTY.md): 9 server tests and 3 browser scenarios pass. The measurements below document the original Alpha baseline.

Commands were run in the selected Cloud environment with Node.js 24.22.3 and npm 11.19.1. No VPS was deployed and no external production system was load-tested.

## Automated checks

- `npm run typecheck`: client, server, shared code, game engine and tests pass strict TypeScript checking.
- `npm test`: 8 passing tests covering auth/password/session behavior, case-insensitive name uniqueness, CSRF, persisted settings, real socket membership/ownership, invalid movement, room chat, secret words/quiz answers, drawing authority, scores, reconnect, owner transfer, timed round completion, exactly-once history, return to house, friends/DM authorization, blocks, reports, capacity and durable SQLite reopen.
- `npm run build`: client and server compile. Initial client JS is about 320 KB (100 KB gzip); the lazy-loaded 3D chunk is about 925 KB (254 KB gzip). CSS is about 38 KB (9 KB gzip).
- `npm audit --omit=dev --audit-level=moderate`: no known vulnerabilities in runtime dependencies at validation time. `ws` is explicitly overridden to a patched 8.23.x release; `@fastify/static` is updated to 11.x. Re-run the audit as advisories change.
- Playwright runs the **built** server, not a local simulation or a mocked transport. Independent browser contexts have independent cookies and sockets. It checks guest creation, link join, shared room membership, chat, shared drawing canvas, non-disclosure of the drawing secret, guesses, all four Draw rounds with alternating drawers, both results screens, all five Quiz rounds, returning both players to the house after each game, peer-rendered movement and closing the room. Both browser tests pass. Desktop/mobile screenshots are saved to `test-results/`; the mobile viewport is 390×844, with no horizontal overflow and visible joystick. Tests assert no JavaScript page errors in the multiplayer scenario.

## Bounded load

`npm run load` spawns a separate built server with a 128 MB V8 heap cap, then connects eight real WebSocket clients to one room and sends movement input at 10 Hz for about 11 seconds. The clients and server are separate processes. Raw measurements are in [load-results.json](load-results.json).

| Metric | Observation |
| --- | ---: |
| Server RSS, idle | 64.7 MiB |
| Server RSS, 8 players | 94.7 MiB |
| Server CPU, fraction of one core | 6.7% |
| Action acknowledgement p95 | 25.76 ms |
| Position payload across clients | 955,476 bytes |
| Failed actions | 0 |

This is a short Cloud/loopback smoke test. Other local verification activity may contend for resources. It is not a soak test, maximum-capacity result or measurement of the Xeon VPS in Kemerovo. The V8 cap does not enforce a total OS memory limit. Real 1 GB pressure, rendering on weak hardware, mobile Safari and unreliable WAN still require testing. Do not equate the configurable default 80-player ceiling with demonstrated safe capacity. Deployment guidance starts at 24 players/4 rooms pending host measurements.

## Remaining release checks

- Real two-device/two-network playtests over HTTPS, touch camera and iOS Safari.
- Full process memory limits, prolonged session/reconnect/soak behavior, slow links and saturated CPU.
- Actual VPS sustained capacity, database growth/backup restore, monitoring and disk budgets.
- Accessibility audit, broader language moderation and staffed review of reports.
- Nginx/systemd templates are provided but not installed or validated on a target Ubuntu host here.

## Gmail confirmation checks

32 server/installer/updater/email tests and five browser scenarios cover the added flow. The browser confirmation test runs a real isolated Fastify/SQLite server with a capturing test mail adapter; it enters the server-generated code, checks wrong-code rejection and reloads the verified account. Gmail credentials and actual inbox delivery are not available in automated checks. Runtime dependency audit reports zero known vulnerabilities at this validation. New email schema changes are additive, and prior legacy-data/auth/multiplayer regressions still pass.
