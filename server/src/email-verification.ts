import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import type { DB } from "./db.js";
import { userById } from "./db.js";
import type { Mailer } from "./mail.js";
export class EmailError extends Error {
  constructor(
    message: string,
    public statusCode = 400,
    public retryAfter = 0,
  ) {
    super(message);
  }
}
export class EmailVerification {
  readonly available: boolean;
  constructor(
    private db: DB,
    private mailer: Mailer,
    private secret: string | undefined,
    private now = Date.now,
  ) {
    this.available =
      mailer.available && typeof secret === "string" && secret.length >= 32;
  }
  private digest(value: string) {
    return createHmac("sha256", this.secret!).update(value).digest("hex");
  }
  status(userId: string) {
    const u = userById(this.db, userId);
    const row = this.db
      .prepare(
        "SELECT last_attempt,sent,expires FROM email_verifications WHERE user_id=?",
      )
      .get(userId) as any;
    return {
      available: this.available,
      email: u?.email ?? "",
      verified: !!u?.emailVerified,
      retryAfter: row
        ? Math.max(0, Math.ceil((row.last_attempt + 60000 - this.now()) / 1000))
        : 0,
      expiresAt: row?.sent && row.expires > this.now() ? row.expires : null,
    };
  }
  async send(userId: string) {
    const user = userById(this.db, userId);
    if (!user || user.guest || !user.email)
      throw new EmailError("Register an email address first");
    if (user.emailVerified)
      return { alreadyVerified: true, ...this.status(userId) };
    if (!this.available)
      throw new EmailError(
        "Email delivery is not configured. No verification email has been sent.",
        503,
      );
    const now = this.now();
    const old = this.db
      .prepare("SELECT last_attempt FROM email_verifications WHERE user_id=?")
      .get(userId) as any;
    if (old && old.last_attempt + 60000 > now)
      throw new EmailError(
        "Wait before requesting another code",
        429,
        Math.ceil((old.last_attempt + 60000 - now) / 1000),
      );
    this.db
      .prepare("DELETE FROM mail_send_budget WHERE created<?")
      .run(now - 86400000);
    const recipient = this.digest(user.email);
    const all = this.db
      .prepare("SELECT recipient,created FROM mail_send_budget")
      .all() as { recipient: string; created: number }[];
    const own = all.filter((r) => r.recipient === recipient);
    if (
      all.length >= 200 ||
      all.filter((r) => r.created > now - 3600000).length >= 50 ||
      own.length >= 10 ||
      own.filter((r) => r.created > now - 3600000).length >= 3
    )
      throw new EmailError(
        "Email sending limit reached. Try again later.",
        429,
        3600,
      );
    const code = String(randomInt(1000000)).padStart(6, "0");
    const hash = this.digest(user.id + "\0" + user.email + "\0" + code);
    this.db
      .prepare("INSERT INTO mail_send_budget(recipient,created) VALUES(?,?)")
      .run(recipient, now);
    this.db
      .prepare(
        "INSERT INTO email_verifications(user_id,email,code_hash,expires,attempts,last_attempt,sent) VALUES(?,?,?,?,0,?,0) ON CONFLICT(user_id) DO UPDATE SET email=excluded.email,code_hash=excluded.code_hash,expires=excluded.expires,attempts=0,last_attempt=excluded.last_attempt,sent=0",
      )
      .run(user.id, user.email, hash, now + 600000, now);
    try {
      await this.mailer.sendVerification({
        to: user.email,
        code,
        language: user.settings.language,
      });
      this.db
        .prepare(
          "UPDATE email_verifications SET sent=1 WHERE user_id=? AND code_hash=?",
        )
        .run(user.id, hash);
    } catch {
      this.db
        .prepare(
          "UPDATE email_verifications SET code_hash='',expires=0,sent=0 WHERE user_id=? AND code_hash=?",
        )
        .run(user.id, hash);
      throw new EmailError(
        "Could not send the verification email. Try again later.",
        503,
      );
    }
    return { sent: true, ...this.status(userId) };
  }
  verify(userId: string, code: string) {
    if (!this.secret || this.secret.length < 32)
      throw new EmailError("Email verification is unavailable", 503);
    const user = userById(this.db, userId);
    const row = this.db
      .prepare("SELECT * FROM email_verifications WHERE user_id=?")
      .get(userId) as any;
    if (
      !user ||
      user.guest ||
      !row ||
      !row.sent ||
      row.email !== user.email ||
      row.expires <= this.now() ||
      row.attempts >= 5 ||
      !/^[a-f0-9]{64}$/.test(row.code_hash)
    )
      throw new EmailError("Invalid or expired verification code");
    if (!/^\d{6}$/.test(code)) throw new EmailError("Enter the six-digit code");
    const expected = Buffer.from(row.code_hash, "hex"),
      actual = Buffer.from(
        this.digest(user.id + "\0" + user.email + "\0" + code),
        "hex",
      );
    if (!timingSafeEqual(expected, actual)) {
      this.db
        .prepare(
          "UPDATE email_verifications SET attempts=attempts+1 WHERE user_id=?",
        )
        .run(userId);
      throw new EmailError("Invalid or expired verification code");
    }
    this.db.exec("BEGIN");
    try {
      this.db
        .prepare("UPDATE users SET email_verified=1 WHERE id=? AND email=?")
        .run(userId, row.email);
      this.db
        .prepare("DELETE FROM email_verifications WHERE user_id=?")
        .run(userId);
      this.db.exec("COMMIT");
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
    return userById(this.db, userId)!;
  }
}
