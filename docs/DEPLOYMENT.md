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

Before switching, the updater checks SQLite integrity and takes an online WAL-safe backup under `/opt/playnest/backups/`. It switches the `current` symlink atomically, restarts and checks that health reports the expected version. Failed startup restores the previous code link and restarts it. **Database schema rollback is manual**: only additive, backward-compatible migrations are suitable for automatic releases; never release a destructive migration through this pipeline. A failed release directory is retained for inspection; remove or quarantine it before retrying the same version. The later retention policy below bounds only updater-created snapshots/releases while preserving current/previous code. Keep off-host backups and monitor the 10 GB disk.

This mechanism is tested with temporary local releases, checksum rejection, active-room deferral, live SQLite WAL backup and failed-startup rollback. It is not yet certified on the owner's VPS. No timer has been enabled, no remote host changed by the agent. Publishing the first Alpha distribution release was subsequently authorized through the owner’s one-command installation request.

## Gmail confirmation setup

After updating to the email-verification release, the owner runs in their private root SSH session:

```sh
node /opt/playnest/current/deploy/setup-mail.mjs
```

The command asks for a dedicated Gmail address and a Google **app password** with terminal echo suppressed. Enable Google two-step verification and create the app password in https://myaccount.google.com/apppasswords if the account supports it. The main Google password is not used. Do not send either password to the agent/chat or put it in a shell command, repository, screenshot or CI secret for this setup.

The helper validates TLS/authentication and submits one explicitly labelled test message only to the owner's sending mailbox. If SMTP fails, the previous configuration is retained. It stores the app password plus a generated HMAC key in `/etc/playnest-mail.env` with mode 0600, installs a systemd EnvironmentFile drop-in and applies the configuration only when no game rooms are active. On busy rooms it saves configuration and asks for a later restart. It checks local health `emailDelivery:true` before claiming the configuration is active. The external health route remains blocked by nginx.

Gmail must accept SMTP connections from the VPS; provider restrictions or Google policy may prevent this. A successful SMTP submission is not proof of inbox delivery: the owner must check Inbox/Spam for the test message and then complete a real registration/Settings code round-trip. No Gmail credential or actual inbox delivery is available in Cloud tests. Verification stays unavailable rather than faking a sent code when credentials/configuration are missing.

Backend codes are crypto-random, six-digit, ten-minute, one-use and stored as HMACs with `EMAIL_CODE_SECRET`, not plaintext or a brute-forceable unkeyed code hash. Five guesses are allowed per code. Persistent budgets cap resend attempts to 60 seconds apart, three per recipient/hour, ten per recipient/day, fifty total/hour and two hundred total/day (including failures). These are application caps, not guarantees of Gmail account quotas. Expired attempts/budgets are pruned. Plain codes are only in the real outgoing email; API responses and logs do not return them. Existing accounts/sessions/progress stay intact; an additive `email_verified` flag defaults false. Recovery remains unavailable and is not conflated with address verification.

## One-command first installation

For the owner's fresh Ubuntu 24.04 VPS, Node.js 24 and curl are already installed. A tagged release now includes `deploy/install.sh` and `deploy/install.mjs`. The bootstrap downloads the latest published distribution release from the public GitHub repository, validates SHA-256 and safe archive entries, then starts the release's installer. A version-tag push runs the complete release pipeline on GitHub Actions before any assets become downloadable; no build takes place on the VPS. The release channel starts at v0.1.0 **Alpha** and is not a claim that the full product roadmap is finished.

Example after the first distribution release is published:

```sh
curl -fsSL https://raw.githubusercontent.com/tatogart/PlayNest/v0.1.0/deploy/install.sh -o /tmp/playnest-install.sh && bash /tmp/playnest-install.sh --host 185-76-242-5.sslip.io --auto-update
```

This owner-authorized command installs nginx/Certbot, production runtime dependencies, a dedicated unprivileged game account, versioned code, private SQLite storage, HTTPS, certificate renewal and the opt-in hourly release timer. It creates a Let's Encrypt account using `--agree-tos --register-unsafely-without-email`; no delivery address is supplied and certificate-expiry emails are unavailable. The public free sslip.io DNS hostname points to the owner's IP; it is not an owned domain, depends on that external DNS service and may encounter ACME issuance/rate limits. An owned domain can be substituted once its DNS resolves to this VPS. Ports 80/443 must be reachable from the Internet. Initial application limits are four private rooms / 24 players, pending actual host measurements.

The installer checks existing configuration/data and occupied ports before system changes and refuses automatic takeover. It serves only a temporary challenge/503 endpoint until real certificate issuance succeeds. It then verifies the local server version and TLS endpoint before enabling updates. A failure stops the newly started game/update service and retains release files/any SQLite database for inspection; do not delete data or blindly rerun it after a partial failure. Root access is needed for system service/certificate setup; the game runs as `playnest`. It does not configure SSH keys or take remote control.

Automatic updates mean **published versioned releases**, not every commit to a development branch. Publishing new releases remains a deliberate repository-owner action; source still builds/tests on GitHub. The updater keeps seven of its own timestamped SQLite snapshots and the latest three version directories, always preserving the current and previous code paths. Other backups are untouched. It refuses to prepare an upgrade below 1.2 GB free space. Off-host backup and real VPS monitoring are still the owner's operational tasks. Cleanup failures are reported without rolling back an otherwise healthy update.

Stopping updates later: `systemctl disable --now playnest-update.timer`, then set `PLAYNEST_AUTO_UPDATE=0` in `/etc/playnest-update.env`. The initial installer is intentionally not an updater and refuses to replace an existing installation. No VPS has been modified by the agent: the owner executes the installation command in their own session.

The release also publishes the small bootstrap as `install.sh`. Without `--host`, it derives a free sslip.io hostname from a public IPv4 interface and verifies DNS. Private-only/NAT servers must supply a real hostname explicitly. The shortest owner command is:

```sh
curl -fsSL https://github.com/tatogart/PlayNest/releases/latest/download/install.sh -o /tmp/pn.sh && bash /tmp/pn.sh --auto-update
```

This selects the repository's latest published distribution release. Source and bootstrap remain reviewable in the tagged release.

### Gmail setup launch fix (v0.1.2)

The setup helper now resolves its actual entry path before checking whether it was invoked directly. This fixes a silent no-op when the owner runs `/opt/playnest/current/deploy/setup-mail.mjs` through the versioned `current` symlink. A subprocess regression test checks that this invocation reaches the main function. On v0.1.1 the immediate workaround is `cd /opt/playnest/current` followed by `node deploy/setup-mail.mjs`. No SMTP configuration or credentials are changed by this launch-only fix.
