#!/usr/bin/env node
// Runs on the owner's VPS only after installation; never executes in the web app.
import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import { join, resolve } from "node:path";
import { execFile as exec } from "node:child_process";
import { promisify } from "node:util";
import { pathToFileURL } from "node:url";
const execFile = promisify(exec);
const tagPattern = /^v\d+\.\d+\.\d+$/;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
export async function makeServiceReadable(path) {
  const stat = await fs.lstat(path);
  if (stat.isSymbolicLink()) return;
  await fs.chmod(path, stat.isDirectory() || stat.mode & 0o111 ? 0o755 : 0o644);
  if (stat.isDirectory())
    for (const name of await fs.readdir(path))
      await makeServiceReadable(join(path, name));
}
export function checksum(bytes, sums) {
  const expected = sums
    .split("\n")
    .find((line) => /^[a-f0-9]{64}  playnest\.tar\.gz$/.test(line))
    ?.slice(0, 64);
  if (
    !expected ||
    createHash("sha256").update(bytes).digest("hex") !== expected
  )
    throw Error("Release checksum mismatch");
}
export function validateArchive(entries, listing) {
  for (const name of entries.trim().split("\n")) {
    if (
      name.startsWith("/") ||
      name.split("/").includes("..") ||
      !/^[a-zA-Z0-9_./@-]+$/.test(name)
    )
      throw Error("Unsafe archive path");
  }
  if (
    listing
      .trim()
      .split("\n")
      .some((line) => !["-", "d"].includes(line[0]))
  )
    throw Error("Archive links/devices are not allowed");
}
export async function pruneHistory(root, keepPaths) {
  const backups = join(root, "backups");
  const files = (await fs.readdir(backups))
    .filter((n) => /^\d{13}-v\d+\.\d+\.\d+\.db$/.test(n))
    .sort()
    .reverse();
  for (const name of files.slice(7)) {
    const path = join(backups, name);
    if ((await fs.lstat(path)).isFile()) await fs.unlink(path);
  }
  const releases = join(root, "releases");
  const names = (await fs.readdir(releases))
    .filter((n) => tagPattern.test(n))
    .sort((a, b) => b.localeCompare(a, "en", { numeric: true }));
  const retained = new Set([
    ...keepPaths,
    ...names.slice(0, 3).map((n) => join(releases, n)),
  ]);
  for (const name of names) {
    const path = join(releases, name);
    if (!retained.has(path) && (await fs.lstat(path)).isDirectory())
      await fs.rm(path, { recursive: true });
  }
}
export async function installRelease({
  root,
  dbPath,
  tag,
  archive,
  sums,
  restart,
  health,
  backup,
  installDeps,
}) {
  if (!tagPattern.test(tag))
    throw Error("Only stable vX.Y.Z releases can be installed");
  root = resolve(root);
  const current = join(root, "current");
  const previous = await fs.realpath(current);
  if (!previous.startsWith(join(root, "releases") + "/"))
    throw Error("current must point inside releases");
  const info = await health();
  if (info.players > 0 || info.rooms > 0)
    return { status: "deferred", reason: "Active private rooms" };
  checksum(archive, sums);
  const target = join(root, "releases", tag);
  if (previous === target) return { status: "current", tag };
  try {
    await fs.access(target);
    throw Error("Release directory already exists; inspect it before retrying");
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
  const stage = await fs.mkdtemp(join(root, "releases", ".pending-"));
  const tarball = join(stage, "download.tar.gz");
  let switched = false;
  const switchTo = async (path) => {
    const link = join(root, `.current-${process.pid}`);
    await fs.rm(link, { force: true });
    await fs.symlink(path, link);
    await fs.rename(link, current);
  };
  try {
    await fs.writeFile(tarball, archive, { mode: 0o600 });
    const names = await execFile("tar", ["-tzf", tarball]);
    const listing = await execFile("tar", ["-tvzf", tarball]);
    validateArchive(names.stdout, listing.stdout);
    await execFile("tar", [
      "-xzf",
      tarball,
      "--no-same-owner",
      "--no-same-permissions",
      "-C",
      stage,
    ]);
    await fs.rm(tarball);
    const manifest = JSON.parse(
      await fs.readFile(join(stage, "release.json"), "utf8"),
    );
    if (manifest.tag !== tag || !/^[a-f0-9]{40}$/.test(manifest.commit))
      throw Error("Invalid release manifest");
    await fs.access(join(stage, "server/dist/server/src/index.js"));
    await fs.access(join(stage, "client/dist/index.html"));
    await installDeps(stage);
    await makeServiceReadable(stage);
    const latest = await health();
    if (latest.players > 0 || latest.rooms > 0)
      return {
        status: "deferred",
        reason: "A private room opened during preparation",
      };
    await fs.mkdir(join(root, "backups"), { recursive: true, mode: 0o700 });
    const backupPath = join(root, "backups", `${Date.now()}-${tag}.db`);
    await backup(dbPath, backupPath);
    await fs.chmod(backupPath, 0o600);
    await fs.rename(stage, target);
    await switchTo(target);
    switched = true;
    await restart();
    const running = await health(tag);
    if (!running.ok || running.release !== tag)
      throw Error("New release failed health check");
    let cleanupWarning;
    try {
      await pruneHistory(root, [previous, target]);
    } catch (e) {
      cleanupWarning = e.message;
    }
    return {
      status: "updated",
      tag,
      previous,
      backup: backupPath,
      ...(cleanupWarning ? { cleanupWarning } : {}),
    };
  } catch (error) {
    if (switched) {
      await switchTo(previous);
      try {
        const old = JSON.parse(
          await fs.readFile(join(previous, "release.json"), "utf8"),
        );
        await restart();
        await health(old.tag);
      } catch {
        throw Error(
          "Update failed; previous symlink restored but service needs operator attention",
          { cause: error },
        );
      }
      throw Error(
        "Update failed; previous code restored. Database backup retained; schema rollback is manual.",
        { cause: error },
      );
    }
    throw error;
  } finally {
    await fs.rm(stage, { recursive: true, force: true });
  }
}
async function getBytes(url, token, limit) {
  const parsed = new URL(url);
  if (
    parsed.protocol !== "https:" ||
    !["api.github.com", "github.com"].includes(parsed.hostname)
  )
    throw Error("Unexpected release source");
  const response = await fetch(url, {
    signal: AbortSignal.timeout(60000),
    headers: {
      "User-Agent": "PlayNest-updater",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  if (!response.ok) throw Error(`GitHub returned HTTP ${response.status}`);
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > limit) {
      await response.body.cancel().catch(() => {});
      throw Error("Release asset exceeds size limit");
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
export async function backupDatabase(source, destination) {
  const { DatabaseSync, backup } = await import("node:sqlite");
  const db = new DatabaseSync(source, { readOnly: true });
  try {
    if (db.prepare("PRAGMA integrity_check").get().integrity_check !== "ok")
      throw Error("Database integrity check failed");
    await backup(db, destination);
  } finally {
    db.close();
  }
}
async function main() {
  const mode = process.argv[2] ?? "--check";
  if (!["--check", "--apply"].includes(mode))
    throw Error("Use --check or --apply");
  if (mode === "--apply" && process.env.PLAYNEST_AUTO_UPDATE !== "1")
    throw Error("Updates disabled: owner must set PLAYNEST_AUTO_UPDATE=1");
  const repo = process.env.PLAYNEST_REPOSITORY ?? "tatogart/PlayNest";
  if (!/^[\w-]+\/[\w.-]+$/.test(repo)) throw Error("Invalid repository");
  const token = process.env.GITHUB_TOKEN;
  const release = JSON.parse(
    (
      await getBytes(
        `https://api.github.com/repos/${repo}/releases/latest`,
        token,
        1000000,
      )
    ).toString(),
  );
  if (release.draft || release.prerelease || !tagPattern.test(release.tag_name))
    throw Error("No eligible stable release");
  const root = process.env.PLAYNEST_ROOT ?? "/opt/playnest";
  const existing = JSON.parse(
    await fs.readFile(join(root, "current/release.json"), "utf8"),
  );
  if (existing.tag === release.tag_name) {
    console.log("Already current:", existing.tag);
    return;
  }
  if (!tagPattern.test(existing.tag))
    throw Error("Installed release has no stable version manifest");
  const parts = (tag) => tag.slice(1).split(".").map(BigInt);
  const installed = parts(existing.tag),
    available = parts(release.tag_name);
  const difference = available
    .map((n, i) => n - installed[i])
    .find((n) => n !== 0n);
  if (!difference || difference < 0n)
    throw Error("Automatic downgrade refused");
  if (mode === "--check") {
    console.log("Available:", release.tag_name, "Installed:", existing.tag);
    return;
  }
  const asset = (name) => {
    const url = release.assets.find(
      (a) => a.name === name,
    )?.browser_download_url;
    if (
      !url ||
      !url.startsWith(
        `https://github.com/${repo}/releases/download/${release.tag_name}/`,
      )
    )
      throw Error("Missing or unexpected release asset");
    return url;
  };
  const disk = await fs.statfs(root);
  if (disk.bavail * disk.bsize < 1200 * 1024 * 1024)
    throw Error("Less than 1.2 GB free: update deferred");
  const archive = await getBytes(
    asset("playnest.tar.gz"),
    token,
    100 * 1024 * 1024,
  );
  const sums = (await getBytes(asset("SHA256SUMS"), token, 4096)).toString();
  const healthUrl =
    process.env.PLAYNEST_HEALTH_URL ?? "http://127.0.0.1:3000/api/health";
  const url = new URL(healthUrl);
  if (!["127.0.0.1", "localhost", "[::1]"].includes(url.hostname))
    throw Error("Health URL must be local");
  const health = async (expected) => {
    for (let attempt = 0; attempt < (expected ? 60 : 1); attempt++) {
      try {
        const r = await fetch(healthUrl, { signal: AbortSignal.timeout(2000) });
        if (!r.ok) throw Error("Health request failed");
        const body = await r.json();
        if (
          !body.ok ||
          !Number.isInteger(body.rooms) ||
          !Number.isInteger(body.players)
        )
          throw Error("Invalid health response");
        if (expected && body.release !== expected)
          throw Error("Release not ready");
        return body;
      } catch (e) {
        if (!expected || attempt === 59) throw e;
        await pause(500);
      }
    }
  };
  const result = await installRelease({
    root,
    tag: release.tag_name,
    archive,
    sums,
    dbPath: process.env.DB_PATH ?? "/var/lib/playnest/playnest.db",
    health,
    restart: () => execFile("systemctl", ["restart", "playnest.service"]),
    installDeps: (cwd) =>
      execFile(
        "npm",
        [
          "ci",
          "--omit=dev",
          "--ignore-scripts",
          "--workspace=@playnest/server",
          "--include-workspace-root",
        ],
        { cwd, timeout: 180000 },
      ),
    backup: backupDatabase,
  });
  console.log(JSON.stringify(result));
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
}
