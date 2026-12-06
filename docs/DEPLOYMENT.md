# Deployment preparation (not deployed)

Target: Ubuntu 24.04, 1 Xeon vCPU, 1 GB RAM, 10 GB NVMe, Node.js 24 LTS, Nginx and systemd. Build **off the VPS**: `npm ci && npm run typecheck && npm test && npm run build`. Transfer package manifests/lockfile, `client/dist` and `server/dist` to a versioned `/opt/playnest/releases/<version>` directory. Install production dependencies on the build host with compatible Node/Linux or run `npm ci --omit=dev` on the VPS (dependency installation is not a client build). Keep rollback releases small and cap journal usage to fit the 10 GB disk.

Create an unprivileged `playnest` account, point `/opt/playnest/current` to a verified release and install the provided systemd/Nginx templates after replacing domain, paths and certificates. Provide `/etc/playnest.env`, readable only to the service/admin:

```ini
NODE_ENV=production
PORT=3000
HOST=127.0.0.1
PUBLIC_ORIGIN=https://your-domain.example
DB_PATH=/var/lib/playnest/playnest.db
MAX_ROOMS=4
MAX_PLAYERS=24
```

These are conservative startup limits, not a measured capacity guarantee. Only 80/443 should be public; restrict SSH appropriately and keep Node bound to loopback. HTTPS termination is mandatory for secure cookies and wss. Verify Nginx WebSocket upgrade and certificate renewal before inviting users. Review IP-rate limiting behind the proxy (see SECURITY.md).

Run `nginx -t`, `systemd-analyze verify deploy/playnest.service`, then install/reload/start only when the owner authorizes actual deployment. Templates cap CPU and process memory; monitor `systemctl status playnest`, `systemd-cgtop`, `journalctl -u playnest` and local `curl http://127.0.0.1:3000/api/health`. Test login, two independent browsers, reconnect and game completion over HTTPS. The health endpoint is blocked externally by Nginx.

For backups, stop the service and copy the complete database state, or use a trusted SQLite backup tool while online. Store copies off-host with restricted access and test restore. Before upgrade, back up; switch the current symlink and restart. A rollback must use a schema-compatible release and preserved DB. Current schema creation is additive and has no destructive migration.

Build output in this repo is ignored and is not included in Git commits. GitHub CI verifies and tests the source; create deployment artifacts in a trusted build pipeline. There are no containers, secrets, certificates or automatic deploy workflow in this PR.

## Opt-in release updates (prepared, not installed)

`deploy/update.mjs` and the `playnest-update.service` / `.timer` templates provide an optional VPS updater. Nothing enables it in this repository or runs it on push. The owner must first review the build, authorize initial deployment and install the units. The updater only handles an existing versioned installation; it cannot provision a server.

1. In GitHub, protect the `release` environment with the owner's required approval. The manual **Build approved PlayNest release** workflow takes a stable `vX.Y.Z` tag, runs types/server/updater/browser tests, dependency audit and builds on GitHub Actions. Its publish job creates `playnest.tar.gz`, `SHA256SUMS` and a manifest containing the tag and source commit. It never connects to the VPS. Do not mark an unreviewed version as a stable release: the timer treats stable releases as approved for distribution.
2. Initial deployment must use that verified release layout under `/opt/playnest/releases/vX.Y.Z`, including `release.json`. Point `/opt/playnest/current` to it. Keep SQLite at `/var/lib/playnest/playnest.db`, outside release directories. The normal service must run as `playnest`, never root.
3. Install a reviewed copy of `update.mjs` as root-owned `/usr/local/lib/playnest/update.mjs` and the two update units under `/etc/systemd/system/`. The updater needs Node 24, npm, GNU tar, flock and systemd. The update service runs as root only to switch root-owned release links and restart the unprivileged application. It installs dependencies with lifecycle scripts disabled and never builds on the VPS.
4. Create root-only `/etc/playnest-update.env` (mode 0600). Start with `PLAYNEST_AUTO_UPDATE=0`, `PLAYNEST_ROOT=/opt/playnest`, `PLAYNEST_REPOSITORY=tatogart/PlayNest`, `DB_PATH=/var/lib/playnest/playnest.db` and `PLAYNEST_HEALTH_URL=http://127.0.0.1:3000/api/health`. A narrowly scoped GitHub read token may be supplied as `GITHUB_TOKEN` if needed; never commit or paste it into chat. Public releases usually need no token. Check availability with `node /usr/local/lib/playnest/update.mjs --check` using the same environment.
5. Only after the owner enables automatic updates, set `PLAYNEST_AUTO_UPDATE=1` and enable the timer. `systemctl disable --now playnest-update.timer` stops periodic checks; set the flag back to 0 as well. Manual applies must use the same lock as the service: `flock -n /run/lock/playnest-update.lock node /usr/local/lib/playnest/update.mjs --apply` with the root-only configuration loaded by the operator.

The updater fetches the latest stable release from GitHub over HTTPS, refuses automatic downgrades, checks SHA-256 before extraction and rejects unsafe archive paths/links. The checksum detects damaged downloads; trust comes from access controls on the GitHub repository and release environment, not a separate signing key. It checks room/player counts before and after preparation and defers when a room exists. There is a small race if a room opens immediately after the final check; use a maintenance window when uninterrupted availability is required.

Before switching, the updater checks SQLite integrity and takes an online WAL-safe backup under `/opt/playnest/backups/`. It switches the `current` symlink atomically, restarts and checks that health reports the expected version. Failed startup restores the previous code link and restarts it. **Database schema rollback is manual**: only additive, backward-compatible migrations are suitable for automatic releases; never release a destructive migration through this pipeline. A failed release directory is retained for inspection; remove or quarantine it before retrying the same version. Backups and old release directories are deliberately not deleted automatically. Monitor disk space and retain at least the previous known-good release plus an off-host backup; arrange reviewed cleanup before prolonged timer use on a 10 GB disk.

This mechanism is tested with temporary local releases, checksum rejection, active-room deferral, live SQLite WAL backup and failed-startup rollback. It is not yet certified on the owner's VPS. No timer has been enabled, no stable release published and no remote host changed by this task.

## Email confirmation — next deployment step

Account registration currently stores an email address but does not verify it. Recovery is explicitly unavailable. To enable real verification later, choose the sending domain/provider, configure SPF/DKIM and supply provider credentials through the server environment. Implementation must use expiring single-use hashed tokens, resend limits and the HTTPS public origin; keep guest conversion and existing progress. Test actual delivery to the owner's mailbox before enabling verification for everyone. Never mark addresses verified or pretend to send a message until delivery is configured.
