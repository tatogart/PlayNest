#!/usr/bin/env node
import { promises as fs } from "node:fs";
import { join, resolve } from "node:path";
import { execFile as exec } from "node:child_process";
import { promisify } from "node:util";
import { networkInterfaces } from "node:os";
import { lookup } from "node:dns/promises";
import { pathToFileURL } from "node:url";
const execFile = promisify(exec);
export function defaultHostname(interfaces) {
  const address = Object.values(interfaces)
    .flat()
    .filter(Boolean)
    .find((n) => {
      if (n.internal || n.family !== "IPv4") return false;
      const [a, b] = n.address.split(".").map(Number);
      return (
        a > 0 &&
        a < 224 &&
        ![10, 127].includes(a) &&
        !(a === 169 && b === 254) &&
        !(a === 172 && b >= 16 && b <= 31) &&
        !(a === 192 && b === 168) &&
        !(a === 100 && b >= 64 && b <= 127)
      );
    })?.address;
  if (!address)
    throw Error(
      "No public IPv4 detected; supply --host with a DNS name pointing to this VPS",
    );
  return address.replaceAll(".", "-") + ".sslip.io";
}
export function validateHost(host) {
  if (
    typeof host !== "string" ||
    host.length > 253 ||
    !host.includes(".") ||
    !/^[a-z0-9.-]+$/.test(host) ||
    host
      .split(".")
      .some(
        (p) => !p || p.length > 63 || p.startsWith("-") || p.endsWith("-"),
      ) ||
    /^\d+(\.\d+){3}$/.test(host)
  )
    throw Error("Use a DNS hostname without https:// or a path");
  return host;
}
const exists = async (path) => {
  try {
    await fs.lstat(path);
    return true;
  } catch (e) {
    if (e.code === "ENOENT") return false;
    throw e;
  }
};
export async function configureInstall({
  releaseDir,
  tag,
  host,
  autoUpdate = false,
  prefix = "/",
  run = execFile,
  checkPorts,
  checkDNS,
  health,
  checkHTTPS,
}) {
  validateHost(host);
  if (!/^v\d+\.\d+\.\d+$/.test(tag)) throw Error("Invalid release version");
  const at = (path) => join(prefix, path);
  const root = at("opt/playnest"),
    env = at("etc/playnest.env"),
    db = at("var/lib/playnest/playnest.db");
  const site = at("etc/nginx/sites-available/playnest"),
    enabled = at("etc/nginx/sites-enabled/playnest");
  for (const path of [
    env,
    db,
    join(root, "current"),
    site,
    enabled,
    at("etc/systemd/system/playnest.service"),
    at("etc/playnest-update.env"),
  ])
    if (await exists(path))
      throw Error(
        `Existing installation/configuration retained: ${path}. Use its updater; automatic replacement refused.`,
      );
  const manifest = JSON.parse(
    await fs.readFile(join(releaseDir, "release.json"), "utf8"),
  );
  if (manifest.tag !== tag || !/^[a-f0-9]{40}$/.test(manifest.commit))
    throw Error("Release manifest mismatch");
  for (const path of [
    "client/dist/index.html",
    "server/dist/server/src/index.js",
    "deploy/update.mjs",
    "deploy/playnest.service",
    "deploy/nginx.conf",
    "deploy/playnest-update.service",
    "deploy/playnest-update.timer",
  ])
    await fs.access(join(releaseDir, path));
  await checkPorts();
  await checkDNS(host);
  let nginxConfigured = false,
    serviceStarted = false,
    nginxStarted = false,
    autoEnabled = false;
  const write = async (path, text, mode = 0o644) => {
    await fs.mkdir(join(path, ".."), { recursive: true });
    await fs.writeFile(path, text, { mode });
    await fs.chmod(path, mode);
  };
  const command = async (binary, args, options = {}) =>
    run(binary, args, { timeout: 180000, ...options });
  try {
    await command("apt-get", ["update"]);
    await command("apt-get", ["install", "-y", "nginx", "certbot"], {
      env: { ...process.env, DEBIAN_FRONTEND: "noninteractive" },
    });
    // Refuse to reuse a privileged service identity.
    let uid;
    try {
      uid = await command("id", ["-u", "playnest"]);
    } catch {
      await command("useradd", [
        "--system",
        "--user-group",
        "--home-dir",
        "/var/lib/playnest",
        "--shell",
        "/usr/sbin/nologin",
        "playnest",
      ]);
      uid = await command("id", ["-u", "playnest"]);
    }
    if (!/^\d+$/.test(uid.stdout.trim()) || Number(uid.stdout.trim()) === 0)
      throw Error("Invalid playnest service identity");
    const target = join(root, "releases", tag);
    if (await exists(target))
      throw Error("Release directory already exists; inspect before retrying");
    await fs.mkdir(join(root, "releases"), { recursive: true });
    await fs.cp(releaseDir, target, { recursive: true });
    await command(
      "npm",
      [
        "ci",
        "--omit=dev",
        "--ignore-scripts",
        "--workspace=@playnest/server",
        "--include-workspace-root",
      ],
      { cwd: target },
    );
    const { makeServiceReadable } = await import(
      pathToFileURL(join(releaseDir, "deploy/update.mjs")).href
    );
    await makeServiceReadable(target);
    const webroot = at("var/www/playnest-acme");
    await fs.mkdir(webroot, { recursive: true, mode: 0o755 });
    await write(
      site,
      `# PlayNest initial certificate challenge\nserver {\n listen 80;\n server_name ${host};\n location ^~ /.well-known/acme-challenge/ { root ${webroot}; }\n location / { return 503; }\n}\n`,
    );
    await fs.mkdir(join(enabled, ".."), { recursive: true });
    nginxConfigured = true;
    await fs.symlink(site, enabled);
    await command("nginx", ["-t"]);
    nginxStarted = true;
    await command("systemctl", ["enable", "--now", "nginx"]);
    await command("systemctl", ["reload", "nginx"]);
    await command(
      "certbot",
      [
        "certonly",
        "--webroot",
        "--webroot-path",
        webroot,
        "--domain",
        host,
        "--non-interactive",
        "--agree-tos",
        "--register-unsafely-without-email",
      ],
      { timeout: 180000 },
    );
    const nginx = (
      await fs.readFile(join(target, "deploy/nginx.conf"), "utf8")
    ).replaceAll("playnest.example", host);
    await write(site, nginx);
    await command("nginx", ["-t"]);
    await fs.mkdir(at("var/lib/playnest"), { recursive: true, mode: 0o700 });
    await command("chown", ["playnest:playnest", at("var/lib/playnest")]);
    await fs.symlink(target, join(root, "current"));
    await write(
      env,
      `NODE_ENV=production\nPORT=3000\nHOST=127.0.0.1\nPUBLIC_ORIGIN=https://${host}\nDB_PATH=/var/lib/playnest/playnest.db\nMAX_ROOMS=4\nMAX_PLAYERS=24\n`,
      0o600,
    );
    await fs.mkdir(join(root, "backups"), { recursive: true, mode: 0o700 });
    for (const name of [
      "playnest.service",
      "playnest-update.service",
      "playnest-update.timer",
    ])
      await write(
        at(`etc/systemd/system/${name}`),
        await fs.readFile(join(target, "deploy", name), "utf8"),
      );
    await write(
      at("usr/local/lib/playnest/update.mjs"),
      await fs.readFile(join(target, "deploy/update.mjs"), "utf8"),
    );
    await write(
      at("etc/playnest-update.env"),
      `PLAYNEST_AUTO_UPDATE=${autoUpdate ? "1" : "0"}\nPLAYNEST_ROOT=/opt/playnest\nPLAYNEST_REPOSITORY=tatogart/PlayNest\nDB_PATH=/var/lib/playnest/playnest.db\nPLAYNEST_HEALTH_URL=http://127.0.0.1:3000/api/health\n`,
      0o600,
    );
    await write(
      at("etc/letsencrypt/renewal-hooks/deploy/playnest-reload.sh"),
      "#!/bin/sh\n/usr/sbin/nginx -t && /usr/bin/systemctl reload nginx\n",
      0o755,
    );
    await command("systemctl", ["daemon-reload"]);
    await command("systemd-analyze", [
      "verify",
      at("etc/systemd/system/playnest.service"),
      at("etc/systemd/system/playnest-update.service"),
      at("etc/systemd/system/playnest-update.timer"),
    ]);
    serviceStarted = true;
    await command("systemctl", ["enable", "--now", "playnest.service"]);
    const response = await health(tag);
    if (!response.ok || response.release !== tag)
      throw Error("Expected release failed health check");
    await command("systemctl", ["reload", "nginx"]);
    await checkHTTPS(host);
    await command("systemctl", ["enable", "--now", "certbot.timer"]);
    if (autoUpdate) {
      autoEnabled = true;
      await command("systemctl", ["enable", "--now", "playnest-update.timer"]);
    }
    return { url: `https://${host}`, tag, autoUpdate };
  } catch (e) {
    if (autoEnabled)
      await command("systemctl", [
        "disable",
        "--now",
        "playnest-update.timer",
      ]).catch(() => {});
    if (serviceStarted)
      await command("systemctl", [
        "disable",
        "--now",
        "playnest.service",
      ]).catch(() => {});
    // Only the two Nginx paths created by this installation are removed.
    if (nginxConfigured) {
      await fs.rm(enabled, { force: true });
      await fs.rm(site, { force: true });
      await command("systemctl", ["reload", "nginx"]).catch(() => {});
    }
    if (nginxStarted)
      await command("systemctl", ["stop", "nginx"]).catch(() => {});
    throw Error(
      "Installation stopped; no success or automatic updates enabled. Release files and any database are retained for inspection.",
      { cause: e },
    );
  }
}
async function main() {
  if (process.getuid?.() !== 0) throw Error("Run as root");
  if (Number(process.versions.node.split(".")[0]) !== 24)
    throw Error("Node.js 24 required");
  const os = await fs.readFile("/etc/os-release", "utf8");
  if (!/^ID=ubuntu$/m.test(os) || !/^VERSION_ID="24\.04"$/m.test(os))
    throw Error("Installer targets Ubuntu 24.04");
  const args = process.argv.slice(2),
    options = { autoUpdate: false };
  for (let i = 0; i < args.length; i++) {
    const key = args[i];
    if (key === "--auto-update") options.autoUpdate = true;
    else if (["--host", "--tag", "--release-dir"].includes(key) && args[i + 1])
      options[
        { "--host": "host", "--tag": "tag", "--release-dir": "releaseDir" }[key]
      ] = args[++i];
    else throw Error("Use --host DNS-name [--auto-update]");
  }
  options.host ??= defaultHostname(networkInterfaces());
  validateHost(options.host);
  const result = await configureInstall({
    ...options,
    checkPorts: async () => {
      const { stdout } = await execFile("ss", [
        "-H",
        "-ltn",
        "( sport = :80 or sport = :443 or sport = :3000 )",
      ]);
      if (stdout.trim())
        throw Error(
          "Ports 80/443/3000 already in use; existing services retained",
        );
      const { stdout: disk } = await execFile("df", ["-Pm", "/opt"]);
      if (Number(disk.trim().split("\n").at(-1).split(/\s+/)[3]) < 1200)
        throw Error("At least 1.2 GB free disk is required");
    },
    checkDNS: async (host) => {
      const ips = Object.values(networkInterfaces())
        .flat()
        .filter(Boolean)
        .map((n) => n.address);
      if (
        !(await lookup(host, { all: true })).some((r) =>
          ips.includes(r.address),
        )
      )
        throw Error("Hostname DNS must point to this VPS");
    },
    health: async (tag) => {
      for (let i = 0; i < 60; i++) {
        try {
          const r = await fetch("http://127.0.0.1:3000/api/health", {
            signal: AbortSignal.timeout(2000),
          });
          const body = await r.json();
          if (r.ok && body.ok && body.release === tag) return body;
        } catch {}
        await new Promise((r) => setTimeout(r, 500));
      }
      throw Error("Server did not become ready");
    },
    checkHTTPS: async (host) => {
      const { stdout } = await execFile("curl", [
        "--fail",
        "--silent",
        "--show-error",
        "--max-time",
        "15",
        "--resolve",
        `${host}:443:127.0.0.1`,
        `https://${host}/`,
      ]);
      if (!stdout.includes("PlayNest"))
        throw Error("HTTPS did not serve PlayNest");
    },
  });
  console.log(
    `PlayNest ready: ${result.url}\nVersion: ${result.tag}\nAuto-updates: ${result.autoUpdate ? "enabled (hourly, only published releases)" : "disabled"}`,
  );
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
)
  main().catch((e) => {
    console.error(e.message);
    if (e.cause) console.error(e.cause.message);
    process.exitCode = 1;
  });
