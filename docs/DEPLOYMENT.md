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
