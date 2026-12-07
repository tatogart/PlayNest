import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mkdtemp,
  mkdir,
  writeFile,
  readFile,
  symlink,
  realpath,
  rm,
  stat,
} from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFile as exec } from "node:child_process";
import { promisify } from "node:util";
import { createHash } from "node:crypto";
const execFile = promisify(exec);
const { installRelease, checksum, validateArchive } = await import(
  new URL("../deploy/update.mjs", import.meta.url).href
);
async function fixture(t: any) {
  const root = await mkdtemp(join(tmpdir(), "playnest-update-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const old = join(root, "releases/v0.1.0");
  await mkdir(old, { recursive: true });
  await writeFile(join(old, "release.json"), JSON.stringify({ tag: "v0.1.0" }));
  await symlink(old, join(root, "current"));
  const source = join(root, "build");
  await mkdir(join(source, "server/dist/server/src"), { recursive: true });
  await mkdir(join(source, "client/dist"), { recursive: true });
  await writeFile(
    join(source, "server/dist/server/src/index.js"),
    "export {};",
  );
  await writeFile(join(source, "client/dist/index.html"), "<html/>");
  await writeFile(
    join(source, "release.json"),
    JSON.stringify({ tag: "v0.2.0", commit: "a".repeat(40) }),
  );
  await execFile("tar", [
    "-czf",
    join(root, "build.tar.gz"),
    "-C",
    source,
    ".",
  ]);
  const archive = await readFile(join(root, "build.tar.gz"));
  const sums =
    createHash("sha256").update(archive).digest("hex") + "  playnest.tar.gz";
  const dbPath = join(root, "users.db");
  await writeFile(dbPath, "existing user data");
  let restarts = 0;
  return {
    root,
    old,
    dbPath,
    archive,
    sums,
    tag: "v0.2.0",
    restart: async () => {
      restarts++;
    },
    health: async (tag?: string) => ({
      ok: true,
      rooms: 0,
      players: 0,
      release: tag ?? "v0.1.0",
    }),
    backup: async (src: string, dest: string) =>
      writeFile(dest, await readFile(src)),
    installDeps: async () => {},
    restarts: () => restarts,
  };
}
test("updater installs a checksummed release, backs up data and makes it service-readable", async (t) => {
  const f = await fixture(t);
  const result = await installRelease(f);
  assert.equal(result.status, "updated");
  assert.equal(
    await realpath(join(f.root, "current")),
    join(f.root, "releases/v0.2.0"),
  );
  assert.equal(await readFile(f.dbPath, "utf8"), "existing user data");
  assert.equal(await readFile(result.backup, "utf8"), "existing user data");
  assert.equal((await stat(result.backup)).mode & 0o777, 0o600);
  assert.equal(
    (await stat(join(f.root, "releases/v0.2.0"))).mode & 0o777,
    0o755,
  );
  assert.equal(f.restarts(), 1);
});
test("updater defers active rooms, including a room opened while preparing the release", async (t) => {
  const f = await fixture(t);
  let calls = 0;
  f.health = async () => ({
    ok: true,
    rooms: ++calls > 1 ? 1 : 0,
    players: 0,
    release: "v0.1.0",
  });
  assert.equal((await installRelease(f)).status, "deferred");
  assert.equal(await realpath(join(f.root, "current")), f.old);
  assert.equal(f.restarts(), 0);
});
test("updater restores previous code on failed health and never overwrites user data", async (t) => {
  const f = await fixture(t);
  f.health = async (tag?: string) => {
    if (tag === "v0.2.0") throw Error("startup failed");
    return { ok: true, rooms: 0, players: 0, release: "v0.1.0" };
  };
  await assert.rejects(installRelease(f), /previous code restored/);
  assert.equal(await realpath(join(f.root, "current")), f.old);
  assert.equal(await readFile(f.dbPath, "utf8"), "existing user data");
  assert.equal(f.restarts(), 2);
});
test("updater rejects tampering, unsafe archives and backup failures before switching", async (t) => {
  assert.throws(
    () =>
      checksum(Buffer.from("tampered"), "a".repeat(64) + "  playnest.tar.gz"),
    /checksum/,
  );
  assert.throws(
    () => validateArchive("../users.db", "-rw------- user group"),
    /Unsafe/,
  );
  assert.throws(
    () => validateArchive("./link", "lrwxrwxrwx user group"),
    /links/,
  );
  const f = await fixture(t);
  f.backup = async () => {
    throw Error("disk full");
  };
  await assert.rejects(installRelease(f), /disk full/);
  assert.equal(await realpath(join(f.root, "current")), f.old);
  assert.equal(f.restarts(), 0);
});
test("updater snapshots a live SQLite WAL database with its existing accounts", async (t) => {
  const { DatabaseSync } = await import("node:sqlite");
  const { backupDatabase } = await import(
    new URL("../deploy/update.mjs", import.meta.url).href
  );
  const root = await mkdtemp(join(tmpdir(), "playnest-backup-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const db = new DatabaseSync(join(root, "live.db"));
  db.exec(
    "PRAGMA journal_mode=WAL; CREATE TABLE users(name TEXT); INSERT INTO users VALUES ('Retained player')",
  );
  try {
    await backupDatabase(join(root, "live.db"), join(root, "backup.db"));
    const copy = new DatabaseSync(join(root, "backup.db"), { readOnly: true });
    try {
      assert.equal(
        copy.prepare("SELECT name FROM users").get()?.name,
        "Retained player",
      );
      assert.equal(
        copy.prepare("PRAGMA integrity_check").get()?.integrity_check,
        "ok",
      );
    } finally {
      copy.close();
    }
  } finally {
    db.close();
  }
});

test("updater retention keeps current/previous code and seven own snapshots, preserving unrelated files", async (t) => {
  const f = await fixture(t);
  const { pruneHistory } = await import(
    new URL("../deploy/update.mjs", import.meta.url).href
  );
  const backups = join(f.root, "backups");
  await mkdir(backups);
  for (let i = 0; i < 10; i++)
    await writeFile(
      join(backups, `${1700000000000 + i}-v0.1.0.db`),
      "snapshot",
    );
  await writeFile(join(backups, "owner-manual.db"), "keep");
  for (let i = 1; i <= 5; i++)
    await mkdir(join(f.root, "releases", `v0.${i}.0`), { recursive: true });
  await pruneHistory(f.root, [f.old, join(f.root, "releases/v0.4.0")]);
  const { readdir } = await import("node:fs/promises");
  assert.equal((await readdir(backups)).length, 8);
  assert.equal(
    await readFile(join(backups, "owner-manual.db"), "utf8"),
    "keep",
  );
  assert.ok((await readdir(join(f.root, "releases"))).includes("v0.1.0"));
  assert.ok(!(await readdir(join(f.root, "releases"))).includes("v0.2.0"));
});
