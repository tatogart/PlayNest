# PlayNest · Retro Social

**Retro Social.** A compact private multiplayer game with quiet desktop wallpapers, retro applications, Draw.exe, Quiz.exe and shared office/puzzle rounds. See [Retro Social](docs/RETRO_SOCIAL.md) and [implementation plan](RETRO_SOCIAL_PLAN.md) for delivered scope and remaining work.

## Run locally

Requires **Node.js 24 LTS**, npm and a modern browser. Waiting rooms no longer load a 3D scene or require WebGL.

```sh
npm ci
npm run dev
```

Open http://localhost:3000 in two independent browser profiles. Join as guests or register (10+ character password), create a room and share `/room/ABC234` or its code. At least two connected players are required to start a game. The room owner starts activities; all participants return together after the results screen.

The Vite server proxies `/api` and `/socket.io` to Fastify on 3001. Default allowed origin is `http://localhost:3000`; set `PUBLIC_ORIGIN` to the exact browser origin when using a different hostname. SQLite creates `data/playnest.db` automatically. Guests retain their identity for the life of their 30-day cookie; registration is needed for signing in from another browser.

```sh
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
npm run load
```

If the environment has a read-only home, use `npm ci --cache /tmp/playnest-npm-cache` and set `PLAYWRIGHT_BROWSERS_PATH=/tmp/playnest-browsers` for both browser installation and testing.

Run the built app from the repository root:

```sh
PORT=3000 PUBLIC_ORIGIN=http://localhost:3000 npm start
```

For production set `NODE_ENV=production` and an HTTPS `PUBLIC_ORIGIN` (see [deployment](docs/DEPLOYMENT.md)). Production cookies require HTTPS. No VPS has been deployed by this change.

## One-command Ubuntu VPS installation

On a fresh Ubuntu 24.04 VPS with Node.js 24 and curl already installed, the owner can run as root:

```sh
curl -fsSL https://github.com/tatogart/PlayNest/releases/latest/download/install.sh -o /tmp/pn.sh && bash /tmp/pn.sh --auto-update
```

This selects the latest published **Alpha** distribution release, configures a free sslip.io hostname from the server’s public IPv4, requests a real HTTPS certificate and enables hourly release updates. Builds/tests run on GitHub Actions. An existing installation or conflicting service is retained rather than replaced. Use `--host your-domain.example` for an owned domain, or omit `--auto-update` to keep updates disabled. See [deployment details, certificate terms and limitations](docs/DEPLOYMENT.md). No SSH key or agent access is required.

## Retro Party

See [Retro Party design and behavior](docs/RETRO-PARTY.md) for the window manager, personalization, original synthesized sound, lobby readiness and round settings. Closing the room window offers minimize/leave. The current waiting flow is a 2D lobby; the earlier 3D room is no longer loaded by the UI. Browser checks use port 3100.

## Implemented

- React/TypeScript/Vite, Zustand, lazy-loaded applications, original pixel avatars and text-free desktop wallpapers.
- Guest accounts, email registration/username-or-email login, guest conversion, deletion, scrypt password hashes, case-insensitive unique nicknames, persistent profiles/settings/history, revocable hashed sessions and logout.
- Private rooms, 2–8 seats, link/code invitations, 2D lobby, owner transfer, kick/close, 30-second reconnect grace and owner reassignment.
- The original world source and server movement/interaction contracts are retained for compatibility; they are outside the current menu/lobby interface.
- PlayDraw: secret word, drawing authority, network strokes, guesses, scoring, 60-second rounds, rotating drawers, results, disconnect handling, return to lobby.
- PlayQuiz: shuffled questions, server clock/scoring, one answer per round, 20-second rounds, results, custom validated sets of 3–20 questions.
- Friend requests/acceptance/removal, presence, friend-only private messages, room chat, emoji/reactions, typing, blocks and stored moderation reports.
- Light/Dark/System, account-synced wallpapers/settings, 17 original sound cues, optional keyboard sounds, shared volume/mute and mobile adaptation.
- Bounded room/chat/packet limits, rate limits, origin checks and security headers.
- Manual GitHub release builds and an opt-in VPS updater with checksum validation, online backup, room deferral and code rollback; neither publishing nor VPS updates are enabled automatically. See [deployment preparation](docs/DEPLOYMENT.md).

## Scope and limitations

This is a playable Alpha implementation, not completion of the full product specification. [ROADMAP.md](ROADMAP.md) tracks remaining games and social features. Rooms, messages in rooms and in-progress games are in RAM and end on restart; identity, friends, private messages, settings and completed results persist. One active socket per account is supported. Server restarts do not resume games. Guest conversion is implemented. Gmail email confirmation is implemented but requires private operator setup and an actual inbox check. Password recovery still reports unavailable. Each quiz result does not yet include explanations for all questions.

Chat uses plain React text rendering, length/rate limits and a basic English word/link filter, not comprehensive automated moderation. Reports require manual review; no moderator is guaranteed to be online. Blocks remove shared room access and prevent friend/DM contact in either direction. A private room is accessible to anyone with its invitation code. Browser history navigation inside the application is not a full router; invitations load directly by URL.

CPU/RAM performance measured in Cloud is not proof of capacity on the target VPS. See [validation](docs/VALIDATION.md), [architecture](docs/ARCHITECTURE.md), [security](docs/SECURITY.md) and [deployment](docs/DEPLOYMENT.md). All times and scores use the server clock. SQLite is single-host; do not run multiple server instances against independent room state.

Email confirmation setup: after the email release updates, run `node /opt/playnest/current/deploy/setup-mail.mjs` as root and enter credentials privately when prompted. See [Gmail setup](docs/DEPLOYMENT.md#gmail-confirmation-setup). Never paste a Gmail password into chat.
