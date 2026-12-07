import { test } from "node:test";
import assert from "node:assert/strict";
import { openDB, createUser, userById } from "../server/src/db.js";
import { EmailVerification } from "../server/src/email-verification.js";
import {
  gmailOptions,
  createMailer,
  type VerificationLetter,
  type Mailer,
} from "../server/src/mail.js";
import { buildApp } from "../server/src/app.js";
const secret = "a".repeat(64),
  origin = "http://localhost:3000";
async function fixture(t: any) {
  const db = openDB(":memory:");
  t.after(() => db.close());
  let now = Date.now();
  const letters: VerificationLetter[] = [];
  const mailer: Mailer = {
    available: true,
    async sendVerification(letter) {
      letters.push(letter);
    },
  };
  const service = new EmailVerification(db, mailer, secret, () => now);
  const user = await createUser(
    db,
    "EmailPlayer",
    "Password12345",
    "player@example.test",
  );
  return {
    db,
    user,
    letters,
    mailer,
    service,
    advance: (ms: number) => {
      now += ms;
    },
  };
}
test("email codes are delivered only to account email, HMAC protected, one-use and preserve progress", async (t) => {
  const f = await fixture(t);
  f.db.prepare("UPDATE users SET wins=2,games=5 WHERE id=?").run(f.user.id);
  const sent = await f.service.send(f.user.id);
  assert.equal("sent" in sent && sent.sent, true);
  assert.equal(f.letters[0].to, "player@example.test");
  assert.match(f.letters[0].code, /^\d{6}$/);
  const row = f.db.prepare("SELECT * FROM email_verifications").get() as any;
  assert.equal(row.code_hash.length, 64);
  assert.notEqual(row.code_hash, f.letters[0].code);
  assert.equal(JSON.stringify(sent).includes(f.letters[0].code), false);
  await assert.rejects(f.service.send(f.user.id), /Wait/);
  const user = f.service.verify(f.user.id, f.letters[0].code);
  assert.equal(user.emailVerified, true);
  assert.equal(user.id, f.user.id);
  assert.equal(user.wins, 2);
  assert.equal(user.games, 5);
  assert.throws(() => f.service.verify(user.id, f.letters[0].code), /Invalid/);
  await f.service.send(user.id);
  assert.equal(f.letters.length, 1);
});
test("email code expiry, maximum attempts, resend invalidation and persistent delivery budget", async (t) => {
  const f = await fixture(t);
  await f.service.send(f.user.id);
  const code = f.letters[0].code,
    wrong = code === "000000" ? "111111" : "000000";
  for (let i = 0; i < 5; i++)
    assert.throws(() => f.service.verify(f.user.id, wrong), /Invalid/);
  assert.throws(() => f.service.verify(f.user.id, code), /Invalid/);
  f.advance(61000);
  await f.service.send(f.user.id);
  f.advance(610000);
  assert.throws(
    () => f.service.verify(f.user.id, f.letters[1].code),
    /Invalid/,
  );
  await f.service.send(f.user.id);
  f.advance(61000);
  const restored = new EmailVerification(
    f.db,
    f.mailer,
    secret,
    () => Date.now() + 800000,
  );
  await assert.rejects(restored.send(f.user.id), /limit/);
});
test("email delivery failure never activates a code or claims successful delivery", async (t) => {
  const f = await fixture(t);
  f.mailer.sendVerification = async () => {
    throw Error("SMTP password=secret-private");
  };
  await assert.rejects(
    f.service.send(f.user.id),
    (e) =>
      e instanceof Error &&
      e.message.includes("Could not send") &&
      !e.message.includes("secret-private"),
  );
  assert.equal(f.service.status(f.user.id).expiresAt, null);
  assert.equal(userById(f.db, f.user.id)?.emailVerified, false);
  assert.equal(
    (f.db.prepare("SELECT sent FROM email_verifications").get() as any).sent,
    0,
  );
  const disabled = new EmailVerification(
    f.db,
    {
      available: false,
      async sendVerification() {
        throw Error("not called");
      },
    },
    secret,
  );
  await assert.rejects(disabled.send(f.user.id), /not configured/);
});
test("concurrent resend is suppressed before awaiting SMTP and deletion cascades code records", async (t) => {
  const f = await fixture(t);
  let finish: () => void = () => {};
  f.mailer.sendVerification = () =>
    new Promise<void>((r) => {
      finish = r;
    });
  const pending = f.service.send(f.user.id);
  await assert.rejects(f.service.send(f.user.id), /Wait/);
  finish();
  await pending;
  f.db.prepare("DELETE FROM users WHERE id=?").run(f.user.id);
  assert.equal(
    f.db.prepare("SELECT COUNT(*) AS n FROM email_verifications").get()?.n,
    0,
  );
});
test("Gmail transport requires TLS and app password; configuration rejects shell/newline injection", async () => {
  const options = gmailOptions({
    SMTP_USER: "owner@gmail.com",
    SMTP_PASS: "abcd efgh ijkl mnop",
  });
  assert.equal(options.secure, true);
  assert.equal(options.port, 465);
  assert.equal(options.tls.rejectUnauthorized, true);
  assert.equal(options.logger, false);
  assert.equal(createMailer({}).available, false);
  assert.throws(() =>
    gmailOptions({
      SMTP_USER: "owner@gmail.com\nBcc: other@example.test",
      SMTP_PASS: "a".repeat(16),
    }),
  );
  const { mailEnvironment } = await import(
    new URL("../deploy/setup-mail.mjs", import.meta.url).href
  );
  assert.match(
    mailEnvironment("owner@gmail.com", "abcd efgh ijkl mnop", secret),
    /SMTP_PASS=abcdefghijklmnop/,
  );
  assert.throws(() =>
    mailEnvironment(
      "owner@gmail.com\nNODE_OPTIONS=bad",
      "a".repeat(16),
      secret,
    ),
  );
});
test("email API enforces session/CSRF, ignores requested recipients and confirms existing user", async (t) => {
  const letters: VerificationLetter[] = [];
  const ctx = await buildApp({
    dbPath: ":memory:",
    origin,
    emailSecret: secret,
    mailer: {
      available: true,
      async sendVerification(letter) {
        letters.push(letter);
      },
    },
  });
  t.after(() => ctx.app.close());
  const request = (
    url: string,
    payload?: any,
    cookie?: string,
    requestOrigin = origin,
  ) =>
    ctx.app.inject({
      url: "/api" + url,
      method: payload ? "POST" : "GET",
      headers: { origin: requestOrigin, ...(cookie ? { cookie } : {}) },
      payload,
    });
  assert.equal((await request("/auth/email/send", {})).statusCode, 401);
  const registered = await request("/auth/register", {
    name: "EmailApi",
    email: "api@example.test",
    password: "Password12345",
    confirmPassword: "Password12345",
  });
  assert.equal(registered.statusCode, 200);
  const cookie = registered.headers["set-cookie"]!.toString().split(";")[0];
  assert.equal(
    (await request("/auth/email/status", undefined, cookie)).json().verified,
    false,
  );
  assert.equal(
    (await request("/auth/email/send", {}, cookie, "https://evil.test"))
      .statusCode,
    403,
  );
  assert.equal(
    (
      await request(
        "/auth/email/send",
        { email: "unrelated@example.test" },
        cookie,
      )
    ).statusCode,
    200,
  );
  assert.equal(letters[0].to, "api@example.test");
  const verified = await request(
    "/auth/email/verify",
    { code: letters[0].code },
    cookie,
  );
  assert.equal(verified.statusCode, 200);
  assert.equal(verified.json().user.emailVerified, true);
  assert.equal(
    (await request("/me", undefined, cookie)).json().user.emailVerified,
    true,
  );
});

test("Gmail setup starts through the installed current symlink", async (t) => {
  if (process.getuid?.() === 0) {
    t.skip("Main entry test requires an unprivileged user");
    return;
  }
  const { mkdtemp, mkdir, copyFile, symlink, rm } =
    await import("node:fs/promises");
  const { join, resolve } = await import("node:path");
  const { tmpdir } = await import("node:os");
  const { execFile } = await import("node:child_process");
  const root = await mkdtemp(join(tmpdir(), "playnest-mail-entry-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, "releases/v0.1.1/deploy"), { recursive: true });
  await copyFile(
    resolve("deploy/setup-mail.mjs"),
    join(root, "releases/v0.1.1/deploy/setup-mail.mjs"),
  );
  await symlink(join(root, "releases/v0.1.1"), join(root, "current"));
  const result = await new Promise<{
    code: number | string | null;
    stderr: string;
  }>((r) =>
    execFile(
      process.execPath,
      [join(root, "current/deploy/setup-mail.mjs")],
      { timeout: 5000 },
      (e, _out, stderr) => r({ code: e?.code ?? 0, stderr }),
    ),
  );
  assert.notEqual(result.code, 0);
  assert.match(result.stderr, /Запустите команду как root/);
});
