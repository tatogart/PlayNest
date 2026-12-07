import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mkdtemp,
  mkdir,
  writeFile,
  readFile,
  cp,
  access,
  rm,
  stat,
} from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
const { configureInstall, validateHost } = await import(
  new URL("../deploy/install.mjs", import.meta.url).href
);
async function fixture(t: any) {
  const prefix = await mkdtemp(join(tmpdir(), "playnest-installer-"));
  t.after(() => rm(prefix, { recursive: true, force: true }));
  const releaseDir = join(prefix, "verified-release");
  await mkdir(join(releaseDir, "client/dist"), { recursive: true });
  await mkdir(join(releaseDir, "server/dist/server/src"), { recursive: true });
  await writeFile(join(releaseDir, "client/dist/index.html"), "PlayNest");
  await writeFile(
    join(releaseDir, "server/dist/server/src/index.js"),
    "export {};",
  );
  await writeFile(
    join(releaseDir, "release.json"),
    JSON.stringify({ tag: "v0.1.0", commit: "a".repeat(40) }),
  );
  await cp(resolve("deploy"), join(releaseDir, "deploy"), { recursive: true });
  const commands: { binary: string; args: string[] }[] = [];
  const run = async (binary: string, args: string[]) => {
    commands.push({ binary, args });
    return { stdout: binary === "id" ? "999\n" : "" };
  };
  return {
    prefix,
    releaseDir,
    tag: "v0.1.0",
    host: "185-76-242-5.sslip.io",
    autoUpdate: true,
    run,
    commands,
    checkPorts: async () => {},
    checkDNS: async () => {},
    health: async () => ({ ok: true, release: "v0.1.0" }),
    checkHTTPS: async () => {},
  };
}
test("installer configures TLS, unprivileged service and opted-in updates after health succeeds", async (t) => {
  const f = await fixture(t);
  const result = await configureInstall(f);
  assert.equal(result.url, "https://185-76-242-5.sslip.io");
  const env = join(f.prefix, "etc/playnest.env");
  assert.match(await readFile(env, "utf8"), /HOST=127.0.0.1/);
  assert.equal((await stat(env)).mode & 0o777, 0o600);
  assert.match(
    await readFile(join(f.prefix, "etc/playnest-update.env"), "utf8"),
    /PLAYNEST_AUTO_UPDATE=1/,
  );
  const nginx = await readFile(
    join(f.prefix, "etc/nginx/sites-available/playnest"),
    "utf8",
  );
  assert.match(nginx, /ssl_certificate.*185-76-242-5.sslip.io/);
  assert.match(nginx, /well-known\/acme-challenge/);
  assert.match(
    await readFile(
      join(f.prefix, "etc/systemd/system/playnest.service"),
      "utf8",
    ),
    /User=playnest/,
  );
  const cert = f.commands.findIndex((c) => c.binary === "certbot");
  const service = f.commands.findIndex(
    (c) => c.args.join(" ") === "enable --now playnest.service",
  );
  const timer = f.commands.findIndex(
    (c) => c.args.join(" ") === "enable --now playnest-update.timer",
  );
  assert.ok(cert >= 0 && service > cert && timer > service);
  assert.ok(
    !f.commands.some((c) => c.binary === "npm" && c.args.includes("build")),
  );
});
test("installer preserves existing data and rejects conflicts before system changes", async (t) => {
  const f = await fixture(t),
    db = join(f.prefix, "var/lib/playnest/playnest.db");
  await mkdir(join(db, ".."), { recursive: true });
  await writeFile(db, "existing users");
  await assert.rejects(configureInstall(f), /Existing installation/);
  assert.equal(await readFile(db, "utf8"), "existing users");
  assert.equal(f.commands.length, 0);
  const g = await fixture(t);
  g.checkPorts = async () => {
    throw Error("port 80 in use");
  };
  await assert.rejects(configureInstall(g), /port 80 in use/);
  assert.equal(g.commands.length, 0);
});
test("installer never enables the game or updates when real certificate issuance fails", async (t) => {
  const f = await fixture(t),
    run = f.run;
  f.run = async (binary: string, args: string[]) => {
    if (binary === "certbot") throw Error("ACME refused");
    return run(binary, args);
  };
  await assert.rejects(configureInstall(f), /Installation stopped/);
  assert.ok(
    !f.commands.some(
      (c) => c.args.join(" ") === "enable --now playnest.service",
    ),
  );
  assert.ok(
    !f.commands.some(
      (c) => c.args.join(" ") === "enable --now playnest-update.timer",
    ),
  );
  await assert.rejects(
    access(join(f.prefix, "etc/nginx/sites-enabled/playnest")),
  );
});
test("installer leaves updates disabled and stops the new service on health failure", async (t) => {
  const f = await fixture(t);
  f.health = async () => {
    throw Error("wrong version");
  };
  await assert.rejects(configureInstall(f), /Installation stopped/);
  assert.ok(
    f.commands.some(
      (c) => c.args.join(" ") === "disable --now playnest.service",
    ),
  );
  assert.ok(
    !f.commands.some(
      (c) => c.args.join(" ") === "enable --now playnest-update.timer",
    ),
  );
});
test("installer validates DNS hostnames and respects an explicit updates-off choice", async (t) => {
  for (const host of [
    "https://example.com",
    "x;rm -rf /",
    "127.0.0.1",
    "-bad.test",
    "a..test",
  ])
    assert.throws(() => validateHost(host));
  const f = await fixture(t);
  f.autoUpdate = false;
  await configureInstall(f);
  assert.ok(
    !f.commands.some(
      (c) => c.args.join(" ") === "enable --now playnest-update.timer",
    ),
  );
  assert.match(
    await readFile(join(f.prefix, "etc/playnest-update.env"), "utf8"),
    /PLAYNEST_AUTO_UPDATE=0/,
  );
});

test("installer derives a free DNS hostname only from a public IPv4 interface", async () => {
  const { defaultHostname } = await import(
    new URL("../deploy/install.mjs", import.meta.url).href
  );
  assert.equal(
    defaultHostname({
      lo: [{ internal: true, family: "IPv4", address: "127.0.0.1" }],
      eth: [{ internal: false, family: "IPv4", address: "185.76.242.5" }],
    }),
    "185-76-242-5.sslip.io",
  );
  assert.throws(
    () =>
      defaultHostname({
        eth: [{ internal: false, family: "IPv4", address: "192.168.1.2" }],
      }),
    /public IPv4/,
  );
});
