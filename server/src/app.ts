import { createMailer, type Mailer } from "./mail.js";
import { EmailVerification, EmailError } from "./email-verification.js";
import Fastify from "fastify";
import { DESKS, blockedAt, spawnAt } from "../../shared/src/world.js";
import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import staticFiles from "@fastify/static";
import { Server, type Socket } from "socket.io";
import { randomInt, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";
import {
  openDB,
  createUser,
  resolveSession,
  session,
  tokenHash,
  userById,
  verifyPassword,
  hashPassword,
  type DB,
} from "./db.js";
import {
  createGame,
  gameView,
  nextRound,
  guess,
  answer,
  removePlayer,
  type Game,
} from "../../games/src/engine.js";
import {
  COLORS,
  MAPS,
  DEFAULT_SETTINGS,
  type Player,
  type User,
  type RoomView,
  type ChatMessage,
  type Input,
} from "../../shared/src/types.js";
const nickname = z
  .string()
  .trim()
  .min(3)
  .max(20)
  .regex(/^[\p{L}\p{N}_-]+$/u, "Используйте буквы, цифры, _ или -");
const password = z
  .string()
  .min(10)
  .max(128)
  .refine(
    (p) => /[\p{L}]/u.test(p) && /\d/.test(p),
    "Use at least 10 characters, a letter and a number",
  );
const email = z.email().trim().toLowerCase().max(254);
const registration = z
  .object({ name: nickname, email, password, confirmPassword: z.string() })
  .refine((b) => b.password === b.confirmPassword, "Passwords do not match");
const text = z.string().trim().min(1).max(400);
const avatarSchema = z.object({
  color: z.enum(COLORS),
  hair: z.enum(["short", "tuft", "none"]),
  hat: z.boolean(),
  glasses: z.boolean().optional(),
  clothing: z.enum(["hoodie", "jacket", "suit"]).optional(),
  accessory: z.enum(["none", "badge"]).optional(),
});
const settingsSchema = z
  .object({
    theme: z.enum(["dark", "light", "classic", "system"]),
    reducedMotion: z.boolean(),
    language: z.enum(["ru", "en"]),
    quality: z.enum(["low", "medium", "high"]),
    crt: z.boolean(),
    volume: z.number().min(0).max(1),
    muted: z.boolean(),
    typingSounds: z.boolean(),
    wallpaper: z.enum(["plain", "dusk", "confetti", "grid", "mint"]),
    accent: z.enum(["purple", "blue", "mint"]),
    profileVisibility: z.enum(["friends", "private"]),
  })
  .partial();
const customQuiz = z
  .array(
    z.object({
      prompt: z.string().trim().min(3).max(180),
      options: z.array(z.string().trim().min(1).max(80)).length(4),
      answer: z.number().int().min(0).max(3),
    }),
  )
  .min(3)
  .max(20);
type Member = Player & {
  input: Input;
  lastJump: number;
  sessionHash: string;
  disconnectAt: number;
};
type Room = {
  lobby: import("../../shared/src/types.js").LobbySettings;
  code: string;
  name: string;
  owner: string;
  capacity: number;
  private: boolean;
  map: import("../../shared/src/types.js").WorldMap;
  event: import("../../shared/src/types.js").RoomEvent | null;
  nextEvent: number;
  players: Map<string, Member>;
  messages: ChatMessage[];
  game: Game | null;
  created: number;
};
type Options = {
  dbPath?: string;
  origin?: string;
  production?: boolean;
  maxRooms?: number;
  maxPlayers?: number;
  roundMs?: number;
  eventMs?: number;
  mailer?: Mailer;
  emailSecret?: string;
};
export async function buildApp(options: Options = {}) {
  const production =
    options.production ?? process.env.NODE_ENV === "production";
  const origin =
    options.origin ?? process.env.PUBLIC_ORIGIN ?? "http://localhost:3000";
  if (production && !origin.startsWith("https://"))
    throw Error("Production requires PUBLIC_ORIGIN=https://…");
  const app = Fastify({
    logger: process.env.LOG_LEVEL
      ? {
          level: process.env.LOG_LEVEL,
          redact: [
            "req.headers.cookie",
            "req.headers.authorization",
            "body.password",
            "body.confirmPassword",
            "body.email",
            "body.code",
          ],
        }
      : false,
    bodyLimit: 32768,
  });
  const db = openDB(
    options.dbPath ?? process.env.DB_PATH ?? "data/playnest.db",
  );
  const mailer = options.mailer ?? createMailer();
  const verification = new EmailVerification(
    db,
    mailer,
    options.emailSecret ?? process.env.EMAIL_CODE_SECRET,
  );
  await app.register(cookie);
  await app.register(rateLimit, { max: 120, timeWindow: "1 minute" });
  const rooms = new Map<string, Room>();
  const membership = new Map<string, string>();
  const sockets = new Map<string, Socket>();
  const maxRooms = options.maxRooms ?? Number(process.env.MAX_ROOMS ?? 20);
  const maxPlayers =
    options.maxPlayers ?? Number(process.env.MAX_PLAYERS ?? 80);
  const io = new Server(app.server, {
    maxHttpBufferSize: 16384,
    serveClient: false,
    pingInterval: 20000,
    pingTimeout: 15000,
    allowRequest: (req, done) => done(null, req.headers.origin === origin),
  });
  function requireUser(req: any): User {
    const user = resolveSession(db, req.cookies?.pn_session);
    if (!user)
      throw Object.assign(Error("Войдите в аккаунт"), { statusCode: 401 });
    return user;
  }
  app.addHook("onRequest", async (req, reply) => {
    reply
      .header("X-Content-Type-Options", "nosniff")
      .header("Referrer-Policy", "same-origin")
      .header("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
      .header("X-Frame-Options", "DENY");
    if (production)
      reply.header("Strict-Transport-Security", "max-age=31536000");
    reply.header(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ws: wss:; font-src 'self'; worker-src 'self' blob:; frame-ancestors 'none'",
    );
    if (
      !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
      req.headers.origin !== origin
    )
      return reply.code(403).send({ error: "Недопустимый источник запроса" });
  });
  app.setErrorHandler((err, req, reply) => {
    const e = err as Error & { statusCode?: number };
    if (e instanceof EmailError) {
      if (e.retryAfter) reply.header("Retry-After", e.retryAfter);
      return reply
        .code(e.statusCode)
        .send({ error: e.message, retryAfter: e.retryAfter });
    }
    reply.code(e instanceof z.ZodError ? 400 : (e.statusCode ?? 400)).send({
      error:
        e instanceof z.ZodError
          ? "Проверьте введённые данные"
          : (e.statusCode ?? 400) < 500
            ? e.message
            : "Ошибка сервера",
    });
  });
  const issueCookie = (reply: any, id: string, remember = true) =>
    reply.setCookie("pn_session", session(db, id, remember), {
      path: "/",
      httpOnly: true,
      secure: production,
      sameSite: "strict",
      ...(remember ? { maxAge: 30 * 86400 } : {}),
    });
  function blocked(a: string, b: string) {
    return !!db
      .prepare("SELECT 1 FROM blocks WHERE (a=? AND b=?) OR (a=? AND b=?)")
      .get(a, b, b, a);
  }
  function friends(a: string, b: string) {
    return !!db
      .prepare(
        "SELECT 1 FROM friends WHERE accepted=1 AND ((a=? AND b=?) OR (a=? AND b=?))",
      )
      .get(a, b, b, a);
  }
  function clean(message: string) {
    return message
      .replace(/\bhttps?:\/\/\S+/gi, "[ссылка скрыта]")
      .replace(/\b(?:fuck|shit)\b/gi, "•••");
  }
  function disconnectUser(id: string) {
    sockets.get(id)?.disconnect(true);
  }
  app.get("/api/health", async () => ({
    ok: true,
    release: process.env.PLAYNEST_RELEASE ?? "development",
    emailDelivery: verification.available,
    rooms: rooms.size,
    players: membership.size,
    uptime: Math.round(process.uptime()),
    memory: process.memoryUsage().rss,
    cpu: process.cpuUsage(),
  }));
  app.get("/api/me", async (req) => ({
    user: resolveSession(db, req.cookies.pn_session) ?? null,
  }));
  app.post(
    "/api/auth/guest",
    { config: { rateLimit: { max: 10, timeWindow: "10 minutes" } } },
    async (req, reply) => {
      const { name } = z.object({ name: nickname }).parse(req.body);
      const u = await createUser(db, name);
      issueCookie(reply, u.id);
      return { user: u };
    },
  );
  app.post(
    "/api/auth/register",
    { config: { rateLimit: { max: 5, timeWindow: "10 minutes" } } },
    async (req, reply) => {
      const parsed = registration.safeParse(req.body);
      if (!parsed.success)
        throw Error(
          "Check username, email, password strength and confirmation",
        );
      const b = parsed.data;
      if (
        db
          .prepare("SELECT 1 FROM users WHERE email=? OR name_key=?")
          .get(b.email, b.name.toLowerCase())
      )
        throw Error("Username or email is already in use");
      const u = await createUser(db, b.name, b.password, b.email);
      issueCookie(reply, u.id);
      return { user: userById(db, u.id) };
    },
  );
  app.get("/api/auth/email/status", async (req) =>
    verification.status(requireUser(req).id),
  );
  app.post(
    "/api/auth/email/send",
    { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } },
    async (req, reply) => {
      const user = requireUser(req);
      try {
        return await verification.send(user.id);
      } catch (e) {
        if (e instanceof EmailError) {
          if (e.retryAfter) reply.header("Retry-After", e.retryAfter);
          return reply
            .code(e.statusCode)
            .send({ error: e.message, retryAfter: e.retryAfter });
        }
        throw e;
      }
    },
  );
  app.post(
    "/api/auth/email/verify",
    { config: { rateLimit: { max: 60, timeWindow: "1 minute" } } },
    async (req) => {
      const u = requireUser(req);
      const { code } = z
        .object({ code: z.string().regex(/^\d{6}$/) })
        .parse(req.body);
      return { user: verification.verify(u.id, code) };
    },
  );
  const attempts = new Map<string, { n: number; until: number }>();
  app.post(
    "/api/auth/login",
    { config: { rateLimit: { max: 12, timeWindow: "10 minutes" } } },
    async (req, reply) => {
      const b = z
        .object({
          identifier: z.string().trim().min(1).max(254).optional(),
          name: z.string().trim().min(1).max(254).optional(),
          password: z.string().min(1).max(128),
          remember: z.boolean().default(true),
        })
        .parse(req.body);
      const key = (b.identifier ?? b.name ?? "").toLowerCase();
      if (!key) throw Error("Enter email or username");
      const now = Date.now();
      for (const [k, v] of attempts) if (v.until < now) attempts.delete(k);
      if (attempts.size >= 1000 && !attempts.has(key))
        throw Error("Please try again later");
      const a = attempts.get(key) ?? { n: 0, until: now + 15 * 60000 };
      if (a.n >= 8)
        throw Error("Too many login attempts. Try again in 15 minutes");
      a.n++;
      attempts.set(key, a);
      const row = db
        .prepare("SELECT id,password FROM users WHERE name_key=? OR email=?")
        .get(key, key) as any;
      const dummy = "00000000000000000000000000000000:" + "00".repeat(64);
      const valid = await verifyPassword(b.password, row?.password ?? dummy);
      if (!row?.password || !valid) {
        reply.code(401);
        return { error: "Invalid username, email or password" };
      }
      attempts.delete(key);
      issueCookie(reply, row.id, b.remember);
      return { user: userById(db, row.id) };
    },
  );
  app.get("/api/auth/recovery", async () => ({
    available: false,
    reason: "Password reset is unavailable in this release.",
  }));
  app.post(
    "/api/auth/recover",
    { config: { rateLimit: { max: 3, timeWindow: "1 hour" } } },
    async (req, reply) => {
      z.object({ email }).parse(req.body);
      return reply.code(503).send({
        error:
          "Password reset is unavailable in this release. No reset email has been sent.",
      });
    },
  );
  app.post(
    "/api/auth/upgrade",
    { config: { rateLimit: { max: 5, timeWindow: "10 minutes" } } },
    async (req, reply) => {
      const u = requireUser(req);
      if (!u.guest) throw Error("Account is already registered");
      const b = registration.parse(req.body);
      if (
        db
          .prepare(
            "SELECT 1 FROM users WHERE (name_key=? OR email=?) AND id<>?",
          )
          .get(b.name.toLowerCase(), b.email, u.id)
      )
        throw Error("Username or email is already in use");
      const hash = await hashPassword(b.password);
      db.prepare(
        "UPDATE users SET name=?,name_key=?,email=?,password=?,guest=0,email_verified=0 WHERE id=?",
      ).run(b.name, b.name.toLowerCase(), b.email, hash, u.id);
      db.prepare("DELETE FROM sessions WHERE user_id=?").run(u.id);
      disconnectUser(u.id);
      issueCookie(reply, u.id);
      const r = rooms.get(membership.get(u.id) ?? "");
      if (r) {
        r.players.get(u.id)!.name = b.name;
        broadcast(r);
      }
      return { user: userById(db, u.id) };
    },
  );
  app.delete("/api/me", async (req, reply) => {
    const u = requireUser(req);
    const b = z
      .object({
        confirm: z.literal("DELETE"),
        password: z.string().max(128).optional(),
      })
      .parse(req.body);
    if (!u.guest) {
      const row = db
        .prepare("SELECT password FROM users WHERE id=?")
        .get(u.id) as any;
      if (!b.password || !(await verifyPassword(b.password, row.password)))
        throw Error("Password confirmation is required");
    }
    leave(u.id);
    disconnectUser(u.id);
    db.exec("BEGIN");
    try {
      for (const sql of [
        "DELETE FROM friends WHERE a=? OR b=?",
        "DELETE FROM blocks WHERE a=? OR b=?",
        "DELETE FROM mutes WHERE a=? OR b=?",
        "DELETE FROM messages WHERE sender=? OR recipient=?",
        "DELETE FROM reports WHERE reporter=? OR target=?",
      ])
        db.prepare(sql).run(u.id, u.id);
      db.prepare("DELETE FROM history WHERE user_id=?").run(u.id);
      db.prepare("DELETE FROM discoveries WHERE user_id=?").run(u.id);
      db.prepare("DELETE FROM users WHERE id=?").run(u.id);
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
    reply.clearCookie("pn_session", { path: "/" });
    return { ok: true };
  });
  app.post("/api/auth/logout", async (req, reply) => {
    const u = requireUser(req);
    db.prepare("DELETE FROM sessions WHERE hash=?").run(
      tokenHash(req.cookies.pn_session!),
    );
    disconnectUser(u.id);
    reply.clearCookie("pn_session", { path: "/" });
    return { ok: true };
  });
  app.get("/api/sessions", async (req) => {
    const u = requireUser(req);
    return db
      .prepare(
        "SELECT hash,created,expires FROM sessions WHERE user_id=? AND expires>?",
      )
      .all(u.id, Date.now())
      .map((r: any) => ({
        id: r.hash,
        created: r.created,
        expires: r.expires,
        current: r.hash === tokenHash(req.cookies.pn_session!),
      }));
  });
  app.delete("/api/sessions/:id", async (req, reply) => {
    const u = requireUser(req);
    const id = z.string().parse((req.params as any).id);
    db.prepare("DELETE FROM sessions WHERE hash=? AND user_id=?").run(id, u.id);
    const s = sockets.get(u.id);
    if (s?.data.sessionHash === id) s.disconnect(true);
    if (id === tokenHash(req.cookies.pn_session!))
      reply.clearCookie("pn_session", { path: "/" });
    return { ok: true };
  });
  app.patch("/api/me", async (req) => {
    const u = requireUser(req);
    const b = z
      .object({
        avatar: avatarSchema.optional(),
        settings: settingsSchema.optional(),
      })
      .parse(req.body);
    if (b.avatar) {
      if (
        (b.avatar.glasses && u.games < 1) ||
        (b.avatar.clothing === "suit" && u.games < 3) ||
        (b.avatar.clothing === "jacket" && u.wins < 1) ||
        (b.avatar.accessory === "badge" && u.games < 1)
      )
        throw Error("Unlock this cosmetic by playing games");
    }
    db.prepare("UPDATE users SET avatar=?,settings=? WHERE id=?").run(
      JSON.stringify(b.avatar ?? u.avatar),
      JSON.stringify({ ...u.settings, ...b.settings }),
      u.id,
    );
    const r = rooms.get(membership.get(u.id) ?? "");
    if (r) {
      r.players.get(u.id)!.avatar = b.avatar ?? u.avatar;
      broadcast(r);
    }
    return { user: userById(db, u.id) };
  });
  app.get("/api/history", async (req) => {
    const u = requireUser(req);
    return db
      .prepare(
        "SELECT kind,score,won,created FROM history WHERE user_id=? ORDER BY created DESC LIMIT 30",
      )
      .all(u.id);
  });
  app.get("/api/rooms", async (req) => {
    requireUser(req);
    return [];
  });
  app.get("/api/profiles/:id", async (req) => {
    const u = requireUser(req);
    const id = (req.params as any).id;
    const target = userById(db, id);
    if (
      !target ||
      blocked(u.id, id) ||
      (target.id !== u.id &&
        (target.settings.profileVisibility === "private" || !friends(u.id, id)))
    )
      throw Error("Profile is private");
    const { email, emailVerified, settings, ...profile } = target;
    return { profile };
  });
  app.get("/api/discoveries", async (req) => {
    const u = requireUser(req);
    return db
      .prepare("SELECT secret FROM discoveries WHERE user_id=?")
      .all(u.id);
  });
  app.get("/api/mutes", async (req) => {
    const u = requireUser(req);
    return db.prepare("SELECT b id FROM mutes WHERE a=?").all(u.id);
  });
  app.post("/api/mutes", async (req) => {
    const u = requireUser(req);
    const b = z
      .object({ id: z.string().uuid(), muted: z.boolean() })
      .parse(req.body);
    if (!userById(db, b.id) || b.id === u.id) throw Error("Player unavailable");
    if (b.muted)
      db.prepare("INSERT OR IGNORE INTO mutes VALUES(?,?)").run(u.id, b.id);
    else db.prepare("DELETE FROM mutes WHERE a=? AND b=?").run(u.id, b.id);
    const r = rooms.get(membership.get(u.id) ?? "");
    if (r) broadcast(r);
    return { ok: true };
  });
  app.get("/api/social", async (req) => {
    const u = requireUser(req);
    const f = db
      .prepare("SELECT * FROM friends WHERE a=? OR b=?")
      .all(u.id, u.id) as any[];
    const brief = (id: string) => {
      const x = userById(db, id)!;
      return { id, name: x.name, avatar: x.avatar, online: sockets.has(id) };
    };
    return {
      friends: f
        .filter((r) => r.accepted)
        .map((r) => brief(r.a === u.id ? r.b : r.a)),
      incoming: f
        .filter((r) => !r.accepted && r.b === u.id)
        .map((r) => brief(r.a)),
      outgoing: f
        .filter((r) => !r.accepted && r.a === u.id)
        .map((r) => brief(r.b)),
      blocked: (
        db.prepare("SELECT b FROM blocks WHERE a=?").all(u.id) as any[]
      ).map((r) => brief(r.b)),
    };
  });
  app.post("/api/friends", async (req) => {
    const u = requireUser(req);
    const b = z.object({ name: nickname }).parse(req.body);
    const target = db
      .prepare("SELECT id FROM users WHERE name_key=?")
      .get(b.name.toLowerCase()) as any;
    if (!target || target.id === u.id || blocked(u.id, target.id))
      throw Error("Игрок недоступен");
    const count = db
      .prepare("SELECT count(*) n FROM friends WHERE a=? OR b=?")
      .get(u.id, u.id) as any;
    if (count.n >= 100) throw Error("Лимит заявок: 100");
    const reciprocal = db
      .prepare("SELECT 1 FROM friends WHERE a=? AND b=?")
      .get(target.id, u.id);
    if (reciprocal)
      db.prepare("UPDATE friends SET accepted=1 WHERE a=? AND b=?").run(
        target.id,
        u.id,
      );
    else
      db.prepare("INSERT OR IGNORE INTO friends VALUES(?,?,0)").run(
        u.id,
        target.id,
      );
    return { ok: true };
  });
  app.delete("/api/friends/:id", async (req) => {
    const u = requireUser(req);
    const id = (req.params as any).id;
    db.prepare("DELETE FROM friends WHERE (a=? AND b=?) OR (a=? AND b=?)").run(
      u.id,
      id,
      id,
      u.id,
    );
    return { ok: true };
  });
  app.post("/api/blocks", async (req) => {
    const u = requireUser(req);
    const b = z.object({ id: z.string().uuid() }).parse(req.body);
    if (b.id === u.id || !userById(db, b.id)) throw Error("Игрок недоступен");
    db.prepare("INSERT OR IGNORE INTO blocks VALUES(?,?)").run(u.id, b.id);
    db.prepare("DELETE FROM friends WHERE (a=? AND b=?) OR (a=? AND b=?)").run(
      u.id,
      b.id,
      b.id,
      u.id,
    );
    const room = rooms.get(membership.get(u.id) ?? "");
    if (room?.players.has(b.id)) {
      if (room.owner === u.id) leave(b.id);
      else leave(u.id);
    }
    return { ok: true };
  });
  app.delete("/api/blocks/:id", async (req) => {
    const u = requireUser(req);
    db.prepare("DELETE FROM blocks WHERE a=? AND b=?").run(
      u.id,
      (req.params as any).id,
    );
    return { ok: true };
  });
  app.post(
    "/api/reports",
    { config: { rateLimit: { max: 5, timeWindow: "1 hour" } } },
    async (req) => {
      const u = requireUser(req);
      const b = z
        .object({
          id: z.string().uuid(),
          reason: z.string().trim().min(5).max(1000),
        })
        .parse(req.body);
      if (!userById(db, b.id) || b.id === u.id) throw Error("Игрок недоступен");
      db.prepare("INSERT INTO reports VALUES(?,?,?,?,?)").run(
        randomUUID(),
        u.id,
        b.id,
        b.reason,
        Date.now(),
      );
      return { ok: true };
    },
  );
  app.get("/api/messages/:id", async (req) => {
    const u = requireUser(req);
    const id = (req.params as any).id;
    if (!friends(u.id, id) || blocked(u.id, id))
      throw Error("Личные сообщения доступны друзьям");
    return db
      .prepare(
        "SELECT id,sender,recipient,text,created FROM messages WHERE (sender=? AND recipient=?) OR (sender=? AND recipient=?) ORDER BY created DESC LIMIT 50",
      )
      .all(u.id, id, id, u.id)
      .reverse();
  });
  app.post(
    "/api/messages/:id",
    { config: { rateLimit: { max: 20, timeWindow: "1 minute" } } },
    async (req) => {
      const u = requireUser(req);
      const id = (req.params as any).id;
      const b = z.object({ text }).parse(req.body);
      if (!friends(u.id, id) || blocked(u.id, id))
        throw Error("Личные сообщения доступны друзьям");
      db.prepare("INSERT INTO messages VALUES(?,?,?,?,?)").run(
        randomUUID(),
        u.id,
        id,
        clean(b.text),
        Date.now(),
      );
      sockets.get(id)?.emit("dm", { from: u.id });
      return { ok: true };
    },
  );
  function view(r: Room, id: string): RoomView {
    return {
      code: r.code,
      lobby: r.lobby,
      name: r.name,
      owner: r.owner,
      capacity: r.capacity,
      private: r.private,
      map: r.map,
      event: r.event,
      players: [...r.players.values()].map(
        ({ input, lastJump, sessionHash, disconnectAt, ...p }) => p,
      ),
      messages: r.messages.filter(
        (m) =>
          !blocked(id, m.userId) &&
          !db
            .prepare("SELECT 1 FROM mutes WHERE a=? AND b=?")
            .get(id, m.userId),
      ),
      game: r.game ? gameView(r.game, id) : null,
    };
  }
  function broadcast(r: Room) {
    for (const id of r.players.keys())
      sockets.get(id)?.emit("room", view(r, id));
  }
  function record(r: Room) {
    const g = r.game;
    if (!g || g.phase !== "results" || g.recorded) return;
    g.recorded = true;
    const best = Math.max(0, ...g.order.map((id) => g.scores[id] ?? 0));
    db.exec("BEGIN");
    try {
      for (const [id, score] of Object.entries(g.scores)) {
        if (!userById(db, id)) continue;
        const won = g.order.includes(id) && score === best && score > 0 ? 1 : 0;
        db.prepare("INSERT INTO history VALUES(?,?,?,?,?,?)").run(
          randomUUID(),
          id,
          g.kind,
          score,
          won,
          Date.now(),
        );
        db.prepare("UPDATE users SET games=games+1,wins=wins+? WHERE id=?").run(
          won,
          id,
        );
      }
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  function leave(id: string) {
    const code = membership.get(id);
    const r = rooms.get(code ?? "");
    membership.delete(id);
    sockets.get(id)?.emit("room", null);
    if (!r) return;
    r.players.delete(id);
    if (r.game) {
      removePlayer(r.game, id);
      record(r);
    }
    if (!r.players.size) {
      rooms.delete(r.code);
      return;
    }
    if (r.owner === id)
      r.owner =
        [...r.players.values()].find((p) => p.online)?.id ??
        r.players.keys().next().value!;
    broadcast(r);
  }
  function current(s: Socket) {
    const u = resolveSession(db, s.data.token);
    if (!u) throw Error("Сессия истекла");
    const r = rooms.get(membership.get(u.id) ?? "");
    if (!r || !r.players.has(u.id)) throw Error("Сначала войдите в комнату");
    return { u, r, p: r.players.get(u.id)! };
  }
  function own(s: Socket) {
    const c = current(s);
    if (c.r.owner !== c.u.id) throw Error("Доступно владельцу комнаты");
    return c;
  }
  const cookieToken = (header: string | undefined) =>
    header
      ?.split(";")
      .map((x) => x.trim())
      .find((x) => x.startsWith("pn_session="))
      ?.slice(11);
  io.use((s, next) => {
    const token = cookieToken(s.request.headers.cookie);
    const u = resolveSession(db, token);
    if (!u) return next(Error("Требуется авторизация"));
    s.data.userId = u.id;
    s.data.token = token;
    s.data.sessionHash = tokenHash(token!);
    next();
  });
  io.on("connection", (s) => {
    const id = s.data.userId as string;
    sockets.get(id)?.disconnect(true);
    sockets.set(id, s);
    const old = rooms.get(membership.get(id) ?? "");
    if (old) {
      old.players.get(id)!.online = true;
      old.players.get(id)!.sessionHash = s.data.sessionHash;
      broadcast(old);
    }
    const rates = new Map<string, { n: number; until: number }>();
    function on(event: string, max: number, fn: (data: any) => unknown) {
      s.on(event, (data, ack) => {
        if (typeof ack !== "function") ack = () => {};
        try {
          if (sockets.get(id) !== s || !resolveSession(db, s.data.token))
            throw Error("Сессия истекла");
          const now = Date.now();
          let rate = rates.get(event);
          if (!rate || rate.until < now) {
            rate = { n: 0, until: now + 1000 };
            rates.set(event, rate);
          }
          if (++rate.n > max) throw Error("Слишком много действий, подождите");
          const result = fn(data);
          ack({ ok: true, data: result });
        } catch (e) {
          ack({
            ok: false,
            error:
              e instanceof z.ZodError
                ? "Недопустимые данные"
                : (e as Error).message,
          });
        }
      });
    }
    function join(r: Room) {
      const u = userById(db, id)!;
      if (membership.get(id) === r.code) {
        s.emit("room", view(r, id));
        return { code: r.code };
      }
      if (r.players.size >= r.capacity) throw Error("Комната заполнена");
      if (r.game?.phase === "playing") throw Error("Дождитесь окончания игры");
      if ([...r.players.keys()].some((other) => blocked(id, other)))
        throw Error("Комната недоступна");
      if (!membership.has(id) && membership.size >= maxPlayers)
        throw Error("Сервер заполнен");
      leave(id);
      r.players.set(id, {
        id,
        name: u.name,
        avatar: u.avatar,
        ...spawnAt(r.map, r.players.size),
        y: 0,
        rotation: 0,
        emote: "",
        online: true,
        ready: id === r.owner,
        input: { x: 0, z: 0, jump: false },
        lastJump: 0,
        sessionHash: s.data.sessionHash,
        disconnectAt: 0,
      });
      membership.set(id, r.code);
      broadcast(r);
      return { code: r.code };
    }
    on("room:create", 2, (data) => {
      const b = z
        .object({
          name: z.string().trim().min(3).max(40),
          capacity: z.number().int().min(2).max(8),
          private: z.boolean(),
          map: z.enum(MAPS),
        })
        .parse(data);
      if (!b.private)
        throw Error("Only private rooms are available in this release");
      if (rooms.size >= maxRooms) throw Error("Лимит комнат достигнут");
      if (!membership.has(id) && membership.size >= maxPlayers)
        throw Error("Сервер заполнен");
      let code = "";
      do {
        code = Array.from(
          { length: 6 },
          () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[randomInt(32)],
        ).join("");
      } while (rooms.has(code));
      const r: Room = {
        ...b,
        event: null,
        nextEvent: Date.now() + (options.eventMs ?? 90000),
        lobby: {
          activity: "draw",
          drawRounds: 4,
          quizRounds: 5,
          drawSeconds: 60,
          quizSeconds: 20,
        },
        code,
        owner: id,
        players: new Map(),
        messages: [],
        game: null,
        created: Date.now(),
      };
      const result = join(r);
      rooms.set(code, r);
      broadcast(r);
      return result;
    });
    on("room:join", 3, (data) => {
      const code = z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[A-Z2-9]{6}$/)
        .parse(data?.code);
      const r = rooms.get(code);
      if (!r) throw Error("Комната не найдена");
      return join(r);
    });
    on("room:leave", 2, () => leave(id));
    on("room:close", 1, () => {
      const { r } = own(s);
      for (const member of [...r.players.keys()]) leave(member);
    });
    on("room:transfer", 2, (data) => {
      const { r } = own(s);
      const target = z.string().uuid().parse(data?.id);
      if (!r.players.get(target)?.online) throw Error("Игрок недоступен");
      r.owner = target;
      broadcast(r);
    });
    on("room:kick", 2, (data) => {
      const { r } = own(s);
      const target = z.string().uuid().parse(data?.id);
      if (target === id || !r.players.has(target))
        throw Error("Игрок недоступен");
      leave(target);
    });
    on("room:settings", 5, (data) => {
      const { r } = own(s);
      if (r.game?.phase === "playing")
        throw Error("Настройки доступны между играми");
      const b = z
        .object({
          private: z.boolean(),
          capacity: z.number().int().min(2).max(8),
          lobby: z
            .object({
              activity: z.enum([
                "draw",
                "quiz",
                "meeting",
                "office",
                "support",
                "mystery",
                "party",
              ]),
              drawRounds: z.number().int().min(2).max(8),
              quizRounds: z.number().int().min(3).max(8),
              drawSeconds: z.union([
                z.literal(30),
                z.literal(60),
                z.literal(90),
              ]),
              quizSeconds: z.union([
                z.literal(10),
                z.literal(20),
                z.literal(30),
              ]),
            })
            .optional(),
        })
        .parse(data);
      if (!b.private)
        throw Error("Only private rooms are available in this release");
      if (b.capacity < r.players.size) throw Error("В комнате больше игроков");
      const changed =
        b.lobby && JSON.stringify(b.lobby) !== JSON.stringify(r.lobby);
      Object.assign(r, b);
      if (changed)
        for (const member of r.players.values())
          member.ready = member.id === r.owner;
      broadcast(r);
    });
    on("room:ready", 3, (data) => {
      const { r, p } = current(s);
      if (r.game?.phase === "playing") throw Error("Раунд уже начался");
      p.ready = z.boolean().parse(data?.ready);
      broadcast(r);
    });
    on("world:interact", 3, (data) => {
      const { u, r, p } = current(s);
      if (r.game?.phase === "playing" && r.game.order.includes(u.id))
        throw Error("Leave the activity before using objects");
      const target = z
        .enum(["computer", "sofa", "lights", "secret"])
        .parse(data?.target);
      if (target === "computer") {
        if (r.event?.kind === "freeze")
          throw Error("Computer is frozen. Help the team reboot it");
        if (!DESKS[r.map].some(([x, z]) => Math.hypot(p.x - x, p.z - z) < 2.8))
          throw Error("Move closer to a computer");
        return { app: "desktop" };
      }
      if (target === "sofa") {
        if (Math.hypot(p.x + 4, p.z + 3.5) > 3)
          throw Error("Move closer to the sofa");
        p.emote = "sit";
        p.x = -4;
        p.z = -3.5;
        p.y = 0.7;
        broadcast(r);
        return { app: null };
      }
      if (
        (target === "secret" && Math.hypot(p.x + 6.8, p.z + 5) > 2.5) ||
        (target === "lights" && Math.hypot(p.x + 7, p.z + 2) > 2.5)
      )
        throw Error("Move closer to the object");
      r.event = {
        id: randomUUID(),
        kind: target === "secret" ? "secret" : "lights",
        endsAt: Date.now() + 25000,
        votes: [],
      };
      r.nextEvent = Date.now() + (options.eventMs ?? 90000);
      if (target === "secret")
        db.prepare("INSERT OR IGNORE INTO discoveries VALUES(?,?)").run(
          u.id,
          "hidden-terminal",
        );
      broadcast(r);
      return { app: target === "secret" ? "terminal" : null };
    });
    on("event:resolve", 2, () => {
      const { r, u } = current(s);
      if (!r.event) throw Error("No active event");
      if (!r.event.votes.includes(u.id)) r.event.votes.push(u.id);
      if (
        r.event.votes.length >=
        [...r.players.values()].filter((p) => p.online).length
      )
        r.event = null;
      broadcast(r);
    });
    on("game:leave", 1, () => {
      const { r, u } = current(s);
      if (!r.game) throw Error("No activity");
      removePlayer(r.game, u.id);
      record(r);
      r.players.get(u.id)!.ready = false;
      broadcast(r);
    });
    on("move", 16, (data) => {
      const { p } = current(s);
      p.input = z
        .object({
          x: z.number().finite().min(-1).max(1),
          z: z.number().finite().min(-1).max(1),
          jump: z.boolean(),
        })
        .parse(data);
      p.disconnectAt = Date.now();
    });
    on("emote", 3, (data) => {
      const { r, p } = current(s);
      p.emote = z
        .enum(["", "wave", "dance", "sit", "happy"])
        .parse(data?.emote);
      if (p.emote === "sit") {
        if (Math.hypot(p.x + 4, p.z + 3) > 3) {
          p.emote = "";
          throw Error("Подойдите к дивану");
        }
        p.x = -4;
        p.z = -3.5;
        p.y = 0.7;
        p.rotation = 0;
      } else if (p.x > -6.3 && p.x < -2.3 && p.z > -4.7 && p.z < -2.7) {
        p.z = -2.4;
        p.y = 0;
      }
      broadcast(r);
    });
    on("chat", 3, (data) => {
      const { r } = current(s);
      const message = text.parse(data?.text);
      if (r.game && guess(r.game, id, message)) {
        broadcast(r);
        return;
      }
      if (
        r.game?.kind === "draw" &&
        r.game.phase === "playing" &&
        r.game.drawer === id &&
        message.toLowerCase().includes(r.game.word)
      )
        throw Error("Не раскрывайте слово");
      r.messages.push({
        id: randomUUID(),
        userId: id,
        name: userById(db, id)!.name,
        text: clean(message),
        at: Date.now(),
      });
      r.messages = r.messages.slice(-60);
      broadcast(r);
    });
    on("typing", 2, (data) => {
      const { r } = current(s);
      const active = z.boolean().parse(data?.active);
      for (const other of r.players.keys())
        if (other !== id && !blocked(id, other))
          sockets
            .get(other)
            ?.emit("typing", { id, name: userById(db, id)!.name, active });
    });
    on("game:start", 1, (data) => {
      const { r } = own(s);
      const b = z
        .object({
          kind: z.enum([
            "draw",
            "quiz",
            "meeting",
            "office",
            "support",
            "mystery",
            "party",
          ]),
          questions: customQuiz.optional(),
        })
        .parse(data);
      const ids = [...r.players.values()]
        .filter((p) => p.online)
        .map((p) => p.id);
      if (ids.length < 2) throw Error("Для игры нужны минимум два игрока");
      if (r.game?.phase === "playing") throw Error("Игра уже идёт");
      if (ids.some((id) => !r.players.get(id)!.ready))
        throw Error("Дождитесь готовности всех игроков");
      const config = {
        language: userById(db, id)!.settings.language,
        rounds: b.kind === "draw" ? r.lobby.drawRounds : r.lobby.quizRounds,
        seconds: b.kind === "draw" ? r.lobby.drawSeconds : r.lobby.quizSeconds,
      };
      r.lobby.activity = b.kind;
      r.game = createGame(b.kind, ids, b.questions, Date.now(), config);
      if (options.roundMs) r.game.endsAt = Date.now() + options.roundMs;
      broadcast(r);
    });
    on("game:answer", 2, (data) => {
      const { r } = current(s);
      if (!r.game || !r.game.order.includes(id))
        throw Error("Игра не запущена");
      answer(r.game, id, z.number().int().min(0).max(3).parse(data?.choice));
      broadcast(r);
    });
    on("game:stroke", 35, (data) => {
      const { r } = current(s);
      const g = r.game;
      if (
        !g ||
        g.kind !== "draw" ||
        g.phase !== "playing" ||
        Date.now() >= g.endsAt ||
        g.drawer !== id
      )
        throw Error("Сейчас рисует другой игрок");
      const stroke = z
        .object({
          points: z
            .array(
              z.tuple([
                z.number().finite().min(0).max(1),
                z.number().finite().min(0).max(1),
              ]),
            )
            .min(1)
            .max(50),
          color: z.string().regex(/^#[0-9a-f]{6}$/i),
          width: z.number().min(1).max(16),
        })
        .parse(data);
      if (
        g.strokes.length >= 1500 ||
        g.strokes.reduce((n, s) => n + s.points.length, 0) +
          stroke.points.length >
          12000
      )
        throw Error("Холст заполнен");
      g.strokes.push(stroke);
      for (const member of r.players.keys())
        sockets.get(member)?.emit("stroke", stroke);
    });
    on("game:clear", 2, () => {
      const { r } = current(s);
      if (
        r.game?.kind !== "draw" ||
        r.game.drawer !== id ||
        r.game.phase !== "playing"
      )
        throw Error("Доступно рисующему");
      r.game.strokes = [];
      broadcast(r);
    });
    on("game:return", 1, () => {
      const { r } = own(s);
      if (r.game?.phase === "playing") throw Error("Дождитесь завершения игры");
      r.game = null;
      for (const player of r.players.values())
        player.ready = player.id === r.owner;
      broadcast(r);
    });
    s.on("disconnect", () => {
      if (sockets.get(id) !== s) return;
      sockets.delete(id);
      const r = rooms.get(membership.get(id) ?? "");
      if (r) {
        const p = r.players.get(id)!;
        p.online = false;
        p.disconnectAt = Date.now();
        p.input = { x: 0, z: 0, jump: false };
        if (r.owner === id)
          r.owner = [...r.players.values()].find((x) => x.online)?.id ?? id;
        broadcast(r);
      }
    });
  });
  const tick = setInterval(() => {
    const now = Date.now();
    for (const r of rooms.values()) {
      if (r.event && now >= r.event.endsAt) {
        r.event = null;
        broadcast(r);
      }
      if (!r.game && now >= r.nextEvent && r.players.size > 1) {
        const kinds = [
          "freeze",
          "lights",
          "atmosphere",
          "task",
          "secret",
        ] as const;
        r.event = {
          id: randomUUID(),
          kind: kinds[randomInt(kinds.length)],
          endsAt: now + 25000,
          votes: [],
        };
        r.nextEvent = now + (options.eventMs ?? 90000);
        broadcast(r);
      }
      if (r.game?.phase === "playing" && now >= r.game.endsAt) {
        nextRound(r.game);
        if (options.roundMs && r.game.phase === "playing")
          r.game.endsAt = now + options.roundMs;
        record(r);
        broadcast(r);
      }
      for (const p of [...r.players.values()]) {
        if (!p.online && now - p.disconnectAt > 30000) {
          leave(p.id);
          continue;
        }
        if (!p.online) continue;
        if (p.disconnectAt && now - p.disconnectAt > 500)
          p.input = { x: 0, z: 0, jump: false };
        const len = Math.max(1, Math.hypot(p.input.x, p.input.z));
        if ((!r.game || !r.game.order.includes(p.id)) && p.emote !== "sit") {
          const x = p.x + (p.input.x / len) * 0.32,
            z = p.z + (p.input.z / len) * 0.32;
          if (!blockedAt(r.map, x, z)) {
            p.x = Math.max(-7.3, Math.min(7.3, x));
            p.z = Math.max(-5.3, Math.min(5.3, z));
          }
          if (p.input.x || p.input.z)
            p.rotation = Math.atan2(p.input.x, p.input.z);
          if (p.input.jump && now - p.lastJump > 1000) p.lastJump = now;
        }
        const t = (now - p.lastJump) / 700;
        p.y = p.emote === "sit" ? 0.7 : t < 1 ? Math.sin(t * Math.PI) * 1.3 : 0;
      }
      const positions = [...r.players.values()].map((p) => ({
        id: p.id,
        x: p.x,
        z: p.z,
        y: p.y,
        rotation: p.rotation,
        emote: p.emote,
      }));
      for (const p of r.players.values())
        sockets.get(p.id)?.emit("positions", positions);
    }
  }, 100);
  tick.unref();
  const cleanup = setInterval(() => {
    db.prepare("DELETE FROM sessions WHERE expires<?").run(Date.now());
    db.prepare("DELETE FROM mail_send_budget WHERE created<?").run(
      Date.now() - 86400000,
    );
    db.prepare("DELETE FROM email_verifications WHERE expires<?").run(
      Date.now() - 86400000,
    );
    db.prepare("DELETE FROM messages WHERE created<?").run(
      Date.now() - 90 * 86400000,
    );
  }, 3600000);
  cleanup.unref();
  const client = resolve("client/dist");
  if (existsSync(client)) {
    await app.register(staticFiles, { root: client });
    app.setNotFoundHandler((req, reply) =>
      req.url.startsWith("/api/")
        ? reply.code(404).send({ error: "Не найдено" })
        : reply.sendFile("index.html"),
    );
  }
  app.addHook("onClose", async () => {
    mailer.close?.();
    clearInterval(tick);
    clearInterval(cleanup);
    await new Promise<void>((r) => io.close(() => r()));
    db.close();
  });
  return { app, io, db, rooms };
}
