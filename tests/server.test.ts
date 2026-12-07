import { test } from "node:test";
import assert from "node:assert/strict";
import { io, type Socket } from "socket.io-client";
import { buildApp } from "../server/src/app.js";
import {
  createGame,
  gameView,
  answer,
  guess,
  nextRound,
} from "../games/src/engine.js";
import type { RoomView } from "../shared/src/types.js";
const origin = "http://localhost:3000";
const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
function emit(s: Socket, event: string, data: unknown = {}): Promise<any> {
  return new Promise((resolve, reject) =>
    s
      .timeout(3000)
      .emit(event, data, (e: any, r: any) => (e ? reject(e) : resolve(r))),
  );
}
async function waitFor(fn: () => boolean) {
  for (let i = 0; i < 100; i++) {
    if (fn()) return;
    await delay(30);
  }
  throw Error("Timed out waiting for state");
}
async function fixture(roundMs?: number, eventMs?: number) {
  const context = await buildApp({
    dbPath: ":memory:",
    origin,
    roundMs,
    eventMs,
  });
  await context.app.listen({ port: 0, host: "127.0.0.1" });
  const address = context.app.server.address() as any;
  const url = "http://127.0.0.1:" + address.port;
  const clients: Socket[] = [];
  async function request(
    path: string,
    body?: unknown,
    cookie?: string,
    method = body ? "POST" : "GET",
  ) {
    return context.app.inject({
      url: "/api" + path,
      method: method as any,
      headers: { origin, ...(cookie ? { cookie } : {}) },
      payload: body as Record<string, unknown> | undefined,
    });
  }
  async function player(name: string) {
    const res = await request("/auth/guest", { name });
    assert.equal(res.statusCode, 200, res.body);
    const cookie = (res.headers["set-cookie"] as string).split(";")[0];
    const user = res.json().user;
    const socket = io(url, {
      extraHeaders: { Origin: origin, Cookie: cookie },
      transports: ["websocket"],
      forceNew: true,
    });
    clients.push(socket);
    let room: RoomView | null = null;
    socket.on("room", (r) => (room = r));
    await new Promise<void>((r, j) => {
      socket.on("connect", r);
      socket.on("connect_error", j);
    });
    return {
      socket,
      cookie,
      user,
      get room() {
        return room;
      },
    };
  }
  return {
    ...context,
    url,
    request,
    player,
    close: async () => {
      clients.forEach((s) => s.disconnect());
      await context.app.close();
    },
  };
}
test("game engine keeps secrets, rejects duplicate/late answers, cycles all rounds", () => {
  const g = createGame("draw", ["a", "b"], undefined, 1000);
  assert.equal(gameView(g, "b").word, undefined);
  assert.equal(gameView(g, "a").word, g.word);
  assert.equal(guess(g, "a", g.word, 1100), false);
  assert.equal(guess(g, "b", g.word, 1100), true);
  assert.equal(guess(g, "b", g.word, 1200), false);
  assert.ok(g.scores.b > 100);
  nextRound(g, 5000);
  assert.equal(g.drawer, "b");
  const q = createGame("quiz", ["a", "b"], undefined, 1000);
  assert.equal((gameView(q, "a").question as any).answer, undefined);
  answer(q, "a", q.questions[0].answer, 1100);
  assert.throws(() => answer(q, "a", 0, 1200));
  assert.throws(() => answer(q, "b", 0, 999999));
  while (q.phase === "playing") nextRound(q, 100000);
  assert.equal(q.round, 5);
});
test("auth, case-insensitive uniqueness, sessions, profile persistence and CSRF", async () => {
  const f = await fixture();
  try {
    const bad = await f.app.inject({
      url: "/api/auth/guest",
      method: "POST",
      payload: { name: "Intruder" },
    });
    assert.equal(bad.statusCode, 403);
    const a = await f.request("/auth/register", {
      name: "StarCat",
      password: "a-long-safe-password42",
      email: "starcat@example.test",
      confirmPassword: "a-long-safe-password42",
    });
    assert.equal(a.statusCode, 200);
    const cookie = (a.headers["set-cookie"] as string).split(";")[0];
    assert.match(a.headers["set-cookie"] as string, /HttpOnly/);
    assert.match(a.headers["set-cookie"] as string, /SameSite=Strict/);
    assert.equal(
      (await f.request("/auth/guest", { name: "starcat" })).statusCode,
      400,
    );
    assert.equal(
      (await f.request("/auth/login", { name: "StarCat", password: "wrong" }))
        .statusCode,
      401,
    );
    const b = await f.request("/auth/login", {
      name: "starCAT",
      password: "a-long-safe-password42",
      email: "starcat@example.test",
      confirmPassword: "a-long-safe-password42",
    });
    assert.equal(b.statusCode, 200);
    await f.request(
      "/me",
      { settings: { theme: "light", reducedMotion: true } },
      cookie,
      "PATCH",
    );
    assert.equal(
      (await f.request("/me", undefined, cookie)).json().user.settings.theme,
      "light",
    );
    const row = f.db
      .prepare("SELECT password FROM users WHERE name=?")
      .get("StarCat") as any;
    assert.ok(!row.password.includes("a-long-safe-password42"));
    assert.equal(
      (await f.request("/sessions", undefined, cookie)).json().length,
      2,
    );
    await f.request("/auth/logout", {}, cookie);
    assert.equal((await f.request("/me", undefined, cookie)).json().user, null);
  } finally {
    await f.close();
  }
});
test("two real socket clients: room ownership, bounds, chat, drawing secrets, reconnect and transfer", async () => {
  const f = await fixture();
  try {
    const a = await f.player("MoonCat"),
      b = await f.player("RiverFox");
    const c = await emit(a.socket, "room:create", {
      name: "Test house",
      capacity: 2,
      private: true,
      map: "house",
    });
    assert.equal(c.ok, true);
    const code = c.data.code;
    assert.equal((await emit(b.socket, "room:join", { code })).ok, true);
    await waitFor(() => a.room?.players.length === 2);
    assert.equal(a.room?.code, b.room?.code);
    assert.equal(
      (await emit(b.socket, "room:kick", { id: a.user.id })).ok,
      false,
    );
    assert.equal(
      (await emit(a.socket, "move", { x: 100, z: 0, jump: false })).ok,
      false,
    );
    const before = f.rooms.get(code)!.players.get(a.user.id)!.x;
    await emit(a.socket, "move", { x: 1, z: 0, jump: false });
    await delay(350);
    assert.ok(f.rooms.get(code)!.players.get(a.user.id)!.x - before < 2);
    await emit(a.socket, "chat", { text: "Привет <script>test</script>" });
    await waitFor(() => b.room!.messages.length === 1);
    assert.equal(b.room!.messages[0].text, "Привет <script>test</script>");
    await emit(b.socket, "room:ready", { ready: true });
    assert.equal(
      (await emit(a.socket, "game:start", { kind: "draw" })).ok,
      true,
    );
    await waitFor(() => b.room?.game?.kind === "draw");
    assert.ok(a.room?.game?.word);
    assert.equal(b.room?.game?.word, undefined);
    assert.equal(
      (
        await emit(b.socket, "game:stroke", {
          points: [[0.2, 0.3]],
          color: "#333333",
          width: 5,
        })
      ).ok,
      false,
    );
    assert.equal(
      (
        await emit(a.socket, "game:stroke", {
          points: [
            [0.2, 0.3],
            [0.4, 0.5],
          ],
          color: "#333333",
          width: 5,
        })
      ).ok,
      true,
    );
    await emit(b.socket, "chat", { text: a.room!.game!.word });
    await waitFor(() => !!a.room?.game?.scores[b.user.id]);
    assert.ok(a.room!.game!.scores[b.user.id] > 100);
    b.socket.disconnect();
    await waitFor(
      () => a.room?.players.find((p) => p.id === b.user.id)?.online === false,
    );
    b.socket.connect();
    await waitFor(
      () => a.room?.players.find((p) => p.id === b.user.id)?.online === true,
    );
    a.socket.disconnect();
    await waitFor(() => b.room?.owner === b.user.id);
    assert.equal((await emit(b.socket, "room:close")).ok, true);
    await waitFor(() => b.room === null);
    assert.equal(f.rooms.size, 0);
  } finally {
    await f.close();
  }
});
test("quiz finishes automatically, records results and returns all players to house", async () => {
  const f = await fixture(100);
  try {
    const a = await f.player("QuizOne"),
      b = await f.player("QuizTwo");
    const c = await emit(a.socket, "room:create", {
      name: "Quiz room",
      capacity: 8,
      private: true,
      map: "house",
    });
    await emit(b.socket, "room:join", { code: c.data.code });
    await emit(b.socket, "room:ready", { ready: true });
    await emit(a.socket, "game:start", { kind: "quiz" });
    const g = f.rooms.get(c.data.code)!.game!;
    await emit(a.socket, "game:answer", { choice: g.questions[0].answer });
    await waitFor(() => a.room?.game?.phase === "results");
    assert.equal(
      (await f.request("/history", undefined, a.cookie)).json().length,
      1,
    );
    assert.equal(
      (await f.request("/me", undefined, a.cookie)).json().user.games,
      1,
    );
    assert.equal((await emit(b.socket, "game:return")).ok, false);
    await emit(a.socket, "game:return");
    await waitFor(() => b.room?.game === null);
  } finally {
    await f.close();
  }
});
test("social permissions, blocks, reports and room limits", async () => {
  const f = await fixture();
  try {
    const a = await f.player("FriendlyCat"),
      b = await f.player("FriendlyDog");
    assert.equal(
      (await f.request("/messages/" + b.user.id, { text: "hello" }, a.cookie))
        .statusCode,
      400,
    );
    await f.request("/friends", { name: "FriendlyDog" }, a.cookie);
    assert.equal(
      (await f.request("/social", undefined, b.cookie)).json().incoming.length,
      1,
    );
    await f.request("/friends", { name: "FriendlyCat" }, b.cookie);
    await f.request("/messages/" + b.user.id, { text: "hello" }, a.cookie);
    assert.equal(
      (await f.request("/messages/" + a.user.id, undefined, b.cookie)).json()[0]
        .text,
      "hello",
    );
    const c = await emit(a.socket, "room:create", {
      name: "Private room",
      capacity: 2,
      private: true,
      map: "house",
    });
    assert.equal(
      (await f.request("/rooms", undefined, b.cookie)).json().length,
      0,
    );
    await f.request("/blocks", { id: b.user.id }, a.cookie);
    assert.equal(
      (await emit(b.socket, "room:join", { code: c.data.code })).ok,
      false,
    );
    assert.equal(
      (await f.request("/messages/" + b.user.id, { text: "blocked" }, a.cookie))
        .statusCode,
      400,
    );
    assert.equal(
      (
        await f.request(
          "/reports",
          { id: b.user.id, reason: "Test moderation report" },
          a.cookie,
        )
      ).statusCode,
      200,
    );
    assert.equal(
      (f.db.prepare("SELECT count(*) n FROM reports").get() as any).n,
      1,
    );
  } finally {
    await f.close();
  }
});
test("draw completes all timed rounds and persists a single result per participant", async () => {
  const f = await fixture(100);
  try {
    const a = await f.player("DrawOne"),
      b = await f.player("DrawTwo");
    const c = await emit(a.socket, "room:create", {
      name: "Draw ending",
      capacity: 8,
      private: true,
      map: "house",
    });
    await emit(b.socket, "room:join", { code: c.data.code });
    await emit(b.socket, "room:ready", { ready: true });
    await emit(a.socket, "game:start", { kind: "draw" });
    await waitFor(() => a.room?.game?.phase === "results");
    assert.equal(a.room!.game!.round, 4);
    assert.equal(
      (await f.request("/history", undefined, a.cookie)).json().length,
      1,
    );
    await delay(200);
    assert.equal(
      (await f.request("/history", undefined, a.cookie)).json().length,
      1,
    );
    await emit(a.socket, "game:return");
    await waitFor(() => b.room?.game === null);
  } finally {
    await f.close();
  }
});
test("socket origin, unauthenticated access, malformed packets and hard capacity are rejected", async () => {
  const f = await fixture();
  try {
    const rejected = io(f.url, {
      extraHeaders: { Origin: "https://wrong.example" },
      transports: ["websocket"],
      reconnection: false,
    });
    await new Promise<void>((r) =>
      rejected.on("connect_error", () => {
        rejected.disconnect();
        r();
      }),
    );
    const a = await f.player("LimitOne"),
      b = await f.player("LimitTwo"),
      c = await f.player("LimitThree");
    const res = await emit(a.socket, "room:create", {
      name: "Two only",
      capacity: 2,
      private: true,
      map: "house",
    });
    await emit(b.socket, "room:join", { code: res.data.code });
    assert.equal(
      (await emit(c.socket, "room:join", { code: res.data.code })).ok,
      false,
    );
    assert.equal(
      (await emit(c.socket, "chat", { text: "not a member" })).ok,
      false,
    );
    assert.equal(
      (await emit(a.socket, "move", { x: null, z: 0, jump: "bad" })).ok,
      false,
    );
    assert.equal(
      (await emit(a.socket, "room:settings", { capacity: 1, private: true }))
        .ok,
      false,
    );
  } finally {
    await f.close();
  }
});

test("SQLite users and sessions survive closing and reopening the database", async () => {
  const { mkdtemp, rm } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { openDB, createUser, session, resolveSession } =
    await import("../server/src/db.js");
  const dir = await mkdtemp(join(tmpdir(), "playnest-durable-"));
  try {
    const path = join(dir, "store.db");
    const first = openDB(path);
    const user = await createUser(first, "PersistentCat", "safe-long-password");
    const token = session(first, user.id);
    first.close();
    const second = openDB(path);
    try {
      const restored = resolveSession(second, token);
      assert.equal(restored?.id, user.id);
      assert.equal(restored?.name, "PersistentCat");
      assert.equal(restored?.guest, false);
    } finally {
      second.close();
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("lobby readiness is authoritative and round settings are validated without changing the database", async () => {
  const f = await fixture();
  try {
    const a = await f.player("RetroHost"),
      b = await f.player("RetroFriend");
    const c = await emit(a.socket, "room:create", {
      name: "Retro Party",
      capacity: 8,
      private: true,
      map: "house",
    });
    await emit(b.socket, "room:join", { code: c.data.code });
    assert.equal(b.room!.players.find((p) => p.id === b.user.id)?.ready, false);
    assert.equal(
      (await emit(a.socket, "game:start", { kind: "draw" })).ok,
      false,
    );
    await delay(1050);
    const lobby = {
      activity: "draw",
      drawRounds: 2,
      quizRounds: 3,
      drawSeconds: 30,
      quizSeconds: 10,
    };
    assert.equal(
      (
        await emit(b.socket, "room:settings", {
          capacity: 8,
          private: true,
          lobby,
        })
      ).ok,
      false,
    );
    assert.equal(
      (
        await emit(a.socket, "room:settings", {
          capacity: 8,
          private: true,
          lobby: { ...lobby, drawRounds: 999 },
        })
      ).ok,
      false,
    );
    await emit(b.socket, "room:ready", { ready: true });
    assert.equal(
      (
        await emit(a.socket, "room:settings", {
          capacity: 8,
          private: true,
          lobby,
        })
      ).ok,
      true,
    );
    await waitFor(() => b.room!.lobby.drawRounds === 2);
    assert.equal(b.room!.players.find((p) => p.id === b.user.id)?.ready, false);
    await emit(b.socket, "room:ready", { ready: true });
    assert.equal(
      (await emit(a.socket, "game:start", { kind: "draw" })).ok,
      true,
    );
    await waitFor(() => a.room?.game?.kind === "draw");
    assert.equal(a.room!.game!.rounds, 2);
    assert.ok(a.room!.game!.endsAt - Date.now() <= 30000);
    assert.ok(a.room!.game!.endsAt - Date.now() > 28000);
    assert.equal(
      (await emit(b.socket, "room:ready", { ready: false })).ok,
      false,
    );
  } finally {
    await f.close();
  }
});

test("account upgrade preserves id, progress and settings; email login, recovery, visibility and deletion are real", async () => {
  const f = await fixture();
  try {
    const guest = await f.player("UpgradeUser");
    f.db
      .prepare("UPDATE users SET games=3,wins=1 WHERE id=?")
      .run(guest.user.id);
    const invalid = await f.request("/auth/register", {
      name: "BadUser",
      email: "not-email",
      password: "onlyletters",
      confirmPassword: "different",
    });
    assert.equal(invalid.statusCode, 400);
    await f.request(
      "/me",
      {
        settings: {
          theme: "system",
          language: "en",
          quality: "low",
          crt: true,
          profileVisibility: "private",
        },
      },
      guest.cookie,
      "PATCH",
    );
    const upgrade = await f.request(
      "/auth/upgrade",
      {
        name: "UpgradeUser",
        email: "UPGRADE@example.test",
        password: "New-safe-password42",
        confirmPassword: "New-safe-password42",
      },
      guest.cookie,
    );
    assert.equal(upgrade.statusCode, 200, upgrade.body);
    assert.equal(upgrade.json().user.id, guest.user.id);
    assert.equal(upgrade.json().user.games, 3);
    assert.equal(upgrade.json().user.settings.theme, "system");
    assert.equal(
      (await f.request("/me", undefined, guest.cookie)).json().user,
      null,
    );
    const login = await f.request("/auth/login", {
      identifier: "upgrade@EXAMPLE.test",
      password: "New-safe-password42",
      remember: false,
    });
    assert.equal(login.statusCode, 200, login.body);
    assert.ok(!(login.headers["set-cookie"] as string).includes("Max-Age"));
    const cookie = (login.headers["set-cookie"] as string).split(";")[0];
    const duplicate = await f.request("/auth/register", {
      name: "AnotherUser",
      email: "upgrade@example.test",
      password: "Other-password42",
      confirmPassword: "Other-password42",
    });
    assert.equal(duplicate.statusCode, 400);
    assert.equal(
      (await f.request("/auth/recover", { email: "upgrade@example.test" }))
        .statusCode,
      503,
    );
    assert.equal((await f.request("/auth/recovery")).json().available, false);
    const another = await f.player("PrivateReader");
    assert.equal(
      (await f.request("/profiles/" + guest.user.id, undefined, another.cookie))
        .statusCode,
      400,
    );
    assert.equal(
      (
        await f.request(
          "/me",
          { confirm: "DELETE", password: "wrong" },
          cookie,
          "DELETE",
        )
      ).statusCode,
      400,
    );
    assert.equal(
      (
        await f.request(
          "/me",
          { confirm: "DELETE", password: "New-safe-password42" },
          cookie,
          "DELETE",
        )
      ).statusCode,
      200,
    );
    assert.equal((await f.request("/me", undefined, cookie)).json().user, null);
    assert.equal(
      f.db.prepare("SELECT id FROM users WHERE id=?").get(guest.user.id),
      undefined,
    );
  } finally {
    await f.close();
  }
});

test("private-only rooms, mute filtering, nearby computer authorization, shared events and earned cosmetics", async () => {
  const f = await fixture(undefined, 350);
  try {
    const a = await f.player("SocialOne"),
      b = await f.player("SocialTwo");
    assert.equal(
      (
        await emit(a.socket, "room:create", {
          name: "Public denied",
          capacity: 8,
          private: false,
          map: "office",
        })
      ).ok,
      false,
    );
    const c = await emit(a.socket, "room:create", {
      name: "Private club",
      capacity: 8,
      private: true,
      map: "club",
    });
    await emit(b.socket, "room:join", { code: c.data.code });
    assert.deepEqual(
      (await f.request("/rooms", undefined, a.cookie)).json(),
      [],
    );
    assert.equal(
      (await emit(a.socket, "world:interact", { target: "computer" })).ok,
      true,
    );
    assert.equal(
      (await emit(a.socket, "world:interact", { target: "secret" })).ok,
      false,
    );
    await f.request("/mutes", { id: b.user.id, muted: true }, a.cookie);
    await emit(b.socket, "chat", { text: "muted text" });
    await delay(60);
    assert.equal(
      a.room!.messages.some((m) => m.text === "muted text"),
      false,
    );
    await waitFor(() => !!a.room?.event);
    assert.equal(a.room!.event!.id, b.room!.event!.id);
    await emit(a.socket, "event:resolve");
    await emit(b.socket, "event:resolve");
    await waitFor(() => a.room?.event === null);
    const member = f.rooms.get(c.data.code)!.players.get(a.user.id)!;
    member.x = -6.8;
    member.z = -5;
    assert.equal(
      (await emit(a.socket, "world:interact", { target: "secret" })).ok,
      true,
    );
    assert.equal(
      (await f.request("/discoveries", undefined, a.cookie)).json().length,
      1,
    );
    const avatar = { ...a.user.avatar, glasses: true };
    assert.equal(
      (await f.request("/me", { avatar }, a.cookie, "PATCH")).statusCode,
      400,
    );
    f.db.prepare("UPDATE users SET games=1 WHERE id=?").run(a.user.id);
    assert.equal(
      (await f.request("/me", { avatar }, a.cookie, "PATCH")).statusCode,
      200,
    );
  } finally {
    await f.close();
  }
});

test("all new question-based activities have server clocks, scoring, results and participant leave handling", () => {
  for (const kind of [
    "meeting",
    "office",
    "support",
    "mystery",
    "party",
  ] as const) {
    const g = createGame(kind, ["a", "b", "c"], undefined, 1000, {
      rounds: 3,
      seconds: 10,
    });
    assert.equal(gameView(g, "a").kind, kind);
    assert.equal(g.endsAt, 11000);
    assert.equal((gameView(g, "a").question as any).answer, undefined);
    answer(g, "a", g.questions[0].answer, 1100);
    assert.ok(g.scores.a > 0);
    while (g.phase === "playing") nextRound(g, 12000);
    assert.equal(g.round, 3);
    assert.equal(gameView(g, "a").phase, "results");
  }
});

test("additive email migration preserves a legacy user, password, stats and settings", async () => {
  const { DatabaseSync } = await import("node:sqlite");
  const { openDB, userById, hashPassword } =
    await import("../server/src/db.js");
  const { mkdtemp, rm } = await import("node:fs/promises");
  const { join } = await import("node:path");
  const { tmpdir } = await import("node:os");
  const dir = await mkdtemp(join(tmpdir(), "playnest-legacy-"));
  try {
    const path = join(dir, "legacy.db");
    const old = new DatabaseSync(path);
    old.exec(
      "CREATE TABLE users(id TEXT PRIMARY KEY,name TEXT NOT NULL,name_key TEXT UNIQUE NOT NULL,password TEXT,guest INTEGER NOT NULL,avatar TEXT NOT NULL,settings TEXT NOT NULL,wins INTEGER DEFAULT 0,games INTEGER DEFAULT 0,created INTEGER NOT NULL)",
    );
    const hash = await hashPassword("Legacy-safe-pass42");
    old
      .prepare("INSERT INTO users VALUES(?,?,?,?,?,?,?,?,?,?)")
      .run(
        "legacy-id",
        "LegacyUser",
        "legacyuser",
        hash,
        0,
        JSON.stringify({ color: "#9b8cff", hair: "tuft", hat: false }),
        JSON.stringify({ theme: "light", reducedMotion: true }),
        2,
        7,
        100,
      );
    old.close();
    const migrated = openDB(path);
    const u = userById(migrated, "legacy-id")!;
    assert.equal(u.games, 7);
    assert.equal(u.wins, 2);
    assert.equal(u.settings.theme, "light");
    assert.equal(u.settings.reducedMotion, true);
    assert.equal(u.settings.language, "ru");
    assert.equal(
      (
        migrated
          .prepare("SELECT password FROM users WHERE id=?")
          .get("legacy-id") as any
      ).password,
      hash,
    );
    migrated.close();
    const again = openDB(path);
    assert.equal(userById(again, "legacy-id")?.games, 7);
    again.close();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("a participant can leave an activity without leaving the room or submitting more answers", async () => {
  const f = await fixture();
  try {
    const a = await f.player("LeaveHost"),
      b = await f.player("LeavePlayer"),
      c = await f.player("StayPlayer");
    const r = await emit(a.socket, "room:create", {
      name: "Activity leave",
      capacity: 8,
      private: true,
      map: "studio",
    });
    await emit(b.socket, "room:join", { code: r.data.code });
    await emit(c.socket, "room:join", { code: r.data.code });
    await emit(b.socket, "room:ready", { ready: true });
    await emit(c.socket, "room:ready", { ready: true });
    await emit(a.socket, "game:start", { kind: "meeting" });
    await waitFor(() => b.room?.game?.kind === "meeting");
    assert.equal((await emit(b.socket, "game:leave")).ok, true);
    await waitFor(() => b.room?.game?.participating === false);
    assert.equal(b.room!.players.length, 3);
    assert.equal(a.room!.game!.phase, "playing");
    assert.equal(
      (await emit(b.socket, "game:answer", { choice: 0 })).ok,
      false,
    );
    const player = f.rooms.get(r.data.code)!.players.get(b.user.id)!;
    const before = player.x;
    await emit(b.socket, "move", { x: 1, z: 0, jump: false });
    await delay(200);
    assert.ok(player.x > before);
    player.x = -5;
    player.z = 4;
    assert.equal(
      (await emit(b.socket, "world:interact", { target: "computer" })).ok,
      true,
    );
  } finally {
    await f.close();
  }
});
