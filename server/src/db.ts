import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import {
  randomBytes,
  randomUUID,
  scrypt as scryptCallback,
  timingSafeEqual,
  createHash,
} from "node:crypto";
import { promisify } from "node:util";
import { DEFAULT_SETTINGS, type User } from "../../shared/src/types.js";
const scrypt = promisify(scryptCallback);
export function openDB(path: string) {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,name TEXT NOT NULL,name_key TEXT UNIQUE NOT NULL,password TEXT,guest INTEGER NOT NULL,avatar TEXT NOT NULL,settings TEXT NOT NULL,wins INTEGER DEFAULT 0,games INTEGER DEFAULT 0,created INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,expires INTEGER NOT NULL,created INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS friends(a TEXT NOT NULL REFERENCES users(id),b TEXT NOT NULL REFERENCES users(id),accepted INTEGER DEFAULT 0,PRIMARY KEY(a,b));
 CREATE TABLE IF NOT EXISTS blocks(a TEXT NOT NULL,b TEXT NOT NULL,PRIMARY KEY(a,b));
 CREATE TABLE IF NOT EXISTS reports(id TEXT PRIMARY KEY,reporter TEXT NOT NULL,target TEXT NOT NULL,reason TEXT NOT NULL,created INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS messages(id TEXT PRIMARY KEY,sender TEXT NOT NULL,recipient TEXT NOT NULL,text TEXT NOT NULL,created INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS message_pair ON messages(sender,recipient,created);
 CREATE TABLE IF NOT EXISTS history(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,kind TEXT NOT NULL,score INTEGER NOT NULL,won INTEGER NOT NULL,created INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS session_user ON sessions(user_id);`);
  // Additive and idempotent: existing accounts, settings and scores remain intact.
  const columns = db.prepare("PRAGMA table_info(users)").all() as {
    name: string;
  }[];
  if (!columns.some((c) => c.name === "email"))
    db.exec("ALTER TABLE users ADD COLUMN email TEXT");
  if (!columns.some((c) => c.name === "email_verified"))
    db.exec(
      "ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 0",
    );
  db.exec(`CREATE TABLE IF NOT EXISTS email_verifications(user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,email TEXT NOT NULL,code_hash TEXT NOT NULL,expires INTEGER NOT NULL,attempts INTEGER NOT NULL,last_attempt INTEGER NOT NULL,sent INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS mail_send_budget(id INTEGER PRIMARY KEY,recipient TEXT NOT NULL,created INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS mail_budget_time ON mail_send_budget(created);`);
  db.exec(
    "CREATE UNIQUE INDEX IF NOT EXISTS user_email ON users(email) WHERE email IS NOT NULL; CREATE TABLE IF NOT EXISTS mutes(a TEXT NOT NULL,b TEXT NOT NULL,PRIMARY KEY(a,b));CREATE TABLE IF NOT EXISTS discoveries(user_id TEXT NOT NULL,secret TEXT NOT NULL,PRIMARY KEY(user_id,secret));",
  );
  return db;
}
export type DB = ReturnType<typeof openDB>;
export function userById(db: DB, id: string): User | undefined {
  const row = db.prepare("SELECT * FROM users WHERE id=?").get(id) as any;
  if (!row) return;
  return {
    id: row.id,
    name: row.name,
    guest: !!row.guest,
    avatar: JSON.parse(row.avatar),
    settings: { ...DEFAULT_SETTINGS, ...JSON.parse(row.settings) },
    email: row.email ?? undefined,
    emailVerified: !!row.email_verified,
    wins: row.wins,
    games: row.games,
  };
}
export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const key = (await scrypt(password, salt, 64)) as Buffer;
  return `${salt}:${key.toString("hex")}`;
}
export async function verifyPassword(password: string, stored: string) {
  const [salt, hex] = stored.split(":");
  const key = (await scrypt(password, salt, 64)) as Buffer;
  const expected = Buffer.from(hex, "hex");
  return key.length === expected.length && timingSafeEqual(key, expected);
}
export function tokenHash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
export function session(db: DB, userId: string, remember = true) {
  const token = randomBytes(32).toString("base64url");
  db.prepare("INSERT INTO sessions VALUES(?,?,?,?)").run(
    tokenHash(token),
    userId,
    Date.now() + (remember ? 30 * 86400000 : 12 * 3600000),
    Date.now(),
  );
  return token;
}
export function resolveSession(db: DB, token?: string) {
  if (!token) return;
  const row = db
    .prepare("SELECT user_id FROM sessions WHERE hash=? AND expires>?")
    .get(tokenHash(token), Date.now()) as any;
  return row ? userById(db, row.user_id) : undefined;
}
export async function createUser(
  db: DB,
  name: string,
  password?: string,
  email?: string,
): Promise<User> {
  const id = randomUUID();
  const avatar = { color: "#9b8cff", hair: "tuft", hat: false };
  const settings = DEFAULT_SETTINGS;
  const hash = password ? await hashPassword(password) : null;
  try {
    db.prepare(
      "INSERT INTO users(id,name,name_key,password,guest,avatar,settings,created,email) VALUES(?,?,?,?,?,?,?,?,?)",
    ).run(
      id,
      name,
      name.toLowerCase(),
      hash,
      password ? 0 : 1,
      JSON.stringify(avatar),
      JSON.stringify(settings),
      Date.now(),
      email ?? null,
    );
  } catch {
    throw Error("Этот никнейм уже занят");
  }
  return userById(db, id)!;
}
