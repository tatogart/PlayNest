import EmailVerification from "./EmailVerification";
import { useEffect, useState } from "react";
import { api, action, safe, useStore } from "./store";
import { useDesktop, type Preferences } from "./desktop";
import { L, useLocale } from "./locale";
import { type UserSettings, type Avatar } from "../../shared/src/types";
import { playSound, SOUND_NAMES, type Sound } from "./sound";
export function RoomsApp({
  intent = "create",
}: {
  intent?: "create" | "join";
}) {
  const user = useStore((s) => s.user);
  const [nickname, setNickname] = useState("");
  const [name, setName] = useState("Private Room");
  const [capacity, setCapacity] = useState(8);
  const [code, setCode] = useState(location.pathname.split("/room/")[1] ?? "");
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState(intent);
  useEffect(() => setMode(intent), [intent]);
  return (
    <div className="rooms-app">
      <div className="tabs">
        <button
          aria-pressed={mode === "create"}
          onClick={() => setMode("create")}
        >
          {L("Создать комнату", "Create Room")}
        </button>
        <button aria-pressed={mode === "join"} onClick={() => setMode("join")}>
          {L("Войти по коду", "Join Room")}
        </button>
      </div>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            let current = useStore.getState().user;
            if (!current) {
              const guest = await api("/auth/guest", "POST", {
                name: nickname,
              });
              const res = await api("/me", "PATCH", {
                settings: useDesktop.getState().preferences,
              });
              useStore.getState().setUser(res.user);
              useStore.getState().connect();
            }
            if (!useStore.getState().connected)
              await new Promise<void>((resolve, reject) => {
                const timeout = setTimeout(() => {
                  unsubscribe();
                  reject(Error("Connection timed out"));
                }, 8000);
                const unsubscribe = useStore.subscribe((s) => {
                  if (s.connected) {
                    clearTimeout(timeout);
                    unsubscribe();
                    resolve();
                  }
                });
              });
            await action(
              mode === "create" ? "room:create" : "room:join",
              mode === "create"
                ? { name, map: "office", capacity, private: true }
                : { code },
            );
          } catch (e) {
            useStore.getState().notify((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {!user && (
          <label>
            {L("Гостевой никнейм", "Guest username")}
            <input
              aria-label="Guest username"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              required
              minLength={3}
              maxLength={20}
            />
          </label>
        )}
        {mode === "create" ? (
          <>
            <label>
              {L("Название комнаты", "Room name")}
              <input
                aria-label="Room name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                minLength={3}
                maxLength={40}
              />
            </label>
            <div className="form-row">
              <label>
                {L("Мест", "Players")}
                <select
                  aria-label="Capacity"
                  value={capacity}
                  onChange={(e) => setCapacity(+e.target.value)}
                >
                  {[2, 3, 4, 5, 6, 7, 8].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
            </div>
          </>
        ) : (
          <label>
            {L("Код приглашения", "Invitation code")}
            <input
              aria-label="Invitation code"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              pattern="[A-Z2-9]{6}"
              minLength={6}
              maxLength={6}
              required
              placeholder="ABC234"
            />
          </label>
        )}
        <p className="notice">
          {L(
            "Только приватные комнаты. Вход по ссылке или коду.",
            "Private rooms only. Join using an invitation link or code.",
          )}
        </p>
        <button className="primary full" disabled={busy}>
          {busy
            ? L("Подключение…", "Connecting…")
            : mode === "create"
              ? L("Создать комнату", "Create Room")
              : L("Присоединиться", "Join Room")}
        </button>
      </form>
    </div>
  );
}
export function SettingsApp() {
  const user = useStore((s) => s.user);
  const { preferences: p, setPreferences } = useDesktop();
  const [sessions, setSessions] = useState<any[]>([]);
  const [sample, setSample] = useState<Sound>("startup");
  const [confirm, setConfirm] = useState("");
  const [password, setPassword] = useState("");
  useEffect(() => {
    if (user) safe(api<any[]>("/sessions").then(setSessions));
  }, [user?.id]);
  const save = (patch: Partial<UserSettings>) => {
    setPreferences(patch as Partial<Preferences>);
    if (patch.language) useLocale.getState().setLanguage(patch.language);
    if (user)
      safe(
        api("/me", "PATCH", { settings: patch }).then(({ user }) =>
          useStore.getState().setUser(user),
        ),
      );
  };
  return (
    <div className="settings-app">
      <h2>{L("Настройки", "Settings")}</h2>
      <div className="settings-grid">
        <label>
          {L("Тема", "Theme")}
          <select
            aria-label="Theme"
            value={p.theme === "light" ? "classic" : p.theme}
            onChange={(e) =>
              save({ theme: e.target.value as UserSettings["theme"] })
            }
          >
            <option value="dark">{L("Тёмная", "Dark")}</option>
            <option value="classic">{L("Светлая", "Light")}</option>
            <option value="system">{L("Как в системе", "System")}</option>
          </select>
        </label>
        <label>
          {L("Язык", "Language")}
          <select
            aria-label="Language"
            value={p.language}
            onChange={(e) => save({ language: e.target.value as "ru" | "en" })}
          >
            <option value="ru">Русский</option>
            <option value="en">English</option>
          </select>
        </label>
        <label>
          {L("Видимость профиля", "Profile visibility")}
          <select
            aria-label="Profile visibility"
            value={user?.settings.profileVisibility ?? "friends"}
            disabled={!user}
            onChange={(e) =>
              save({
                profileVisibility: e.target.value as "friends" | "private",
              })
            }
          >
            <option value="friends">
              {L("Только друзья", "Friends only")}
            </option>
            <option value="private">{L("Только я", "Only me")}</option>
          </select>
        </label>
        <label>
          {L("Обои", "Wallpaper")}
          <select
            aria-label="Wallpaper"
            value={p.wallpaper}
            onChange={(e) =>
              save({ wallpaper: e.target.value as UserSettings["wallpaper"] })
            }
          >
            <option value="plain">{L("Без узора", "Plain")}</option>
            <option value="dusk">{L("Тихий вечер", "Quiet evening")}</option>
            <option value="grid">{L("Сетка", "Grid")}</option>
            <option value="confetti">Confetti</option>
            <option value="mint">Mint</option>
          </select>
        </label>
        <label>
          {L("Цвет окон", "Window accent")}
          <select
            value={p.accent}
            onChange={(e) =>
              save({ accent: e.target.value as UserSettings["accent"] })
            }
          >
            <option value="purple">Purple</option>
            <option value="blue">Blue</option>
            <option value="mint">Mint</option>
          </select>
        </label>
      </div>
      <label className="checkbox">
        <input
          aria-label="CRT"
          type="checkbox"
          checked={p.crt}
          onChange={(e) => save({ crt: e.target.checked })}
        />
        {L("Лёгкий CRT-эффект", "Subtle CRT effect")}
      </label>
      <label className="checkbox">
        <input
          type="checkbox"
          checked={user?.settings.reducedMotion ?? false}
          disabled={!user}
          onChange={(e) => save({ reducedMotion: e.target.checked })}
        />
        {L("Меньше анимаций", "Reduced motion")}
      </label>
      <label className="checkbox">
        <input
          aria-label="Enable sound"
          type="checkbox"
          checked={!p.muted}
          onChange={(e) => save({ muted: !e.target.checked })}
        />
        {L("Включить звуки", "Enable sound")}
      </label>
      <label>
        {L("Громкость", "Volume")} {Math.round(p.volume * 100)}%
        <input
          aria-label="Volume"
          type="range"
          min="0"
          max="100"
          value={p.volume * 100}
          onChange={(e) => {
            setPreferences({ volume: +e.target.value / 100 });
          }}
          onBlur={() =>
            save({ volume: useDesktop.getState().preferences.volume })
          }
          onPointerUp={() =>
            save({ volume: useDesktop.getState().preferences.volume })
          }
          onKeyUp={() =>
            save({ volume: useDesktop.getState().preferences.volume })
          }
        />
      </label>
      <label className="checkbox">
        <input
          aria-label="Keyboard sounds"
          type="checkbox"
          checked={p.typingSounds}
          onChange={(e) => save({ typingSounds: e.target.checked })}
        />
        {L("Звуки клавиш", "Keyboard sounds")}
      </label>
      <div className="sound-preview">
        <label>
          {L("Прослушать звук", "Preview sound")}
          <select
            aria-label="Sound preview"
            value={sample}
            onChange={(e) => setSample(e.target.value as Sound)}
          >
            {(Object.keys(SOUND_NAMES) as Sound[])
              .filter((key) => key !== "typing")
              .map((key) => (
                <option key={key} value={key}>
                  {L(...SOUND_NAMES[key])}
                </option>
              ))}
          </select>
        </label>
        <button
          className="secondary"
          disabled={p.muted || p.volume === 0}
          onClick={() => playSound(sample)}
        >
          {L("Прослушать", "Listen")}
        </button>
      </div>
      {user && !user.guest && <EmailVerification key={user.id} />}
      {user && (
        <>
          <h3>{L("Активные сессии", "Active sessions")}</h3>
          {sessions.map((s) => (
            <div className="session" key={s.id}>
              <span>
                {s.current
                  ? L("Это устройство", "This device")
                  : L("Другое устройство", "Other device")}
              </span>
              <button
                className="text-btn"
                onClick={() =>
                  safe(
                    api("/sessions/" + s.id, "DELETE").then(() => {
                      if (s.current) location.reload();
                      else setSessions((v) => v.filter((x) => x.id !== s.id));
                    }),
                  )
                }
              >
                {L("Завершить", "Revoke")}
              </button>
            </div>
          ))}
          <details className="danger-zone">
            <summary>{L("Удалить аккаунт", "Delete account")}</summary>
            <p>
              {L(
                "Это удалит профиль, прогресс и сообщения. Введите DELETE для подтверждения.",
                "This deletes your profile, progress and messages. Type DELETE to confirm.",
              )}
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                safe(
                  api("/me", "DELETE", { confirm, password }).then(() => {
                    useStore.getState().socket?.disconnect();
                    useStore.getState().setUser(null);
                    location.replace("/");
                  }),
                );
              }}
            >
              <input
                aria-label="Delete confirmation"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                required
                pattern="DELETE"
                placeholder="DELETE"
              />
              {!user.guest && (
                <input
                  aria-label="Confirm deletion password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  placeholder="Password"
                />
              )}
              <button
                className="secondary danger"
                disabled={confirm !== "DELETE"}
              >
                {L("Удалить безвозвратно", "Delete permanently")}
              </button>
            </form>
          </details>
        </>
      )}
    </div>
  );
}
export function ProgressApp({ inventory = false }: { inventory?: boolean }) {
  const user = useStore((s) => s.user);
  const [discoveries, setDiscoveries] = useState<{ secret: string }[]>([]);
  useEffect(() => {
    if (user) safe(api<any[]>("/discoveries").then(setDiscoveries));
  }, [user?.id]);
  if (!user)
    return (
      <p>
        {L(
          "Войдите или создайте приватную комнату, чтобы сохранить прогресс.",
          "Sign in or create a private room to keep your progress.",
        )}
      </p>
    );
  const items: {
    id: string;
    name: string;
    unlocked: boolean;
    patch?: Partial<Avatar>;
  }[] = [
    {
      id: "starter",
      name: L("Гость клуба", "Club member"),
      unlocked: true,
      patch: { clothing: "hoodie" },
    },
    {
      id: "glasses",
      name: L("Первая игра · очки", "First game · glasses"),
      unlocked: user.games >= 1,
      patch: { glasses: true },
    },
    {
      id: "badge",
      name: L("Первая игра · значок", "First game · badge"),
      unlocked: user.games >= 1,
      patch: { accessory: "badge" },
    },
    {
      id: "jacket",
      name: L("Первая победа · куртка", "First win · jacket"),
      unlocked: user.wins >= 1,
      patch: { clothing: "jacket" },
    },
    {
      id: "suit",
      name: L("Три игры · костюм", "Three games · suit"),
      unlocked: user.games >= 3,
      patch: { clothing: "suit" },
    },
    {
      id: "secret",
      name: L("Скрытый терминал", "Hidden terminal"),
      unlocked: discoveries.length > 0,
    },
  ];
  return (
    <div>
      <h2>{inventory ? "Inventory.exe" : "Achievements.exe"}</h2>
      <p className="muted">
        {L("Игр", "Games")}: {user.games} · {L("Побед", "Wins")}: {user.wins}
      </p>
      <div className="earned-items">
        {items.map((item) => (
          <div
            className={"earned-item " + (item.unlocked ? "" : "locked")}
            key={item.id}
          >
            <span>{item.unlocked ? "✦" : "□"}</span>
            <b>{item.name}</b>
            <small>
              {item.unlocked
                ? L("Открыто", "Unlocked")
                : L("Ещё не открыто", "Locked")}
            </small>
            {inventory && item.patch && (
              <button
                className="secondary"
                disabled={!item.unlocked}
                onClick={() =>
                  safe(
                    api("/me", "PATCH", {
                      avatar: { ...user.avatar, ...item.patch },
                    }).then(({ user }) => useStore.getState().setUser(user)),
                  )
                }
              >
                {L("Надеть", "Equip")}
              </button>
            )}
          </div>
        ))}
      </div>
      {inventory && (
        <button
          className="text-btn"
          onClick={() =>
            safe(
              api("/me", "PATCH", {
                avatar: {
                  ...user.avatar,
                  glasses: false,
                  accessory: "none",
                  clothing: "hoodie",
                },
              }).then(({ user }) => useStore.getState().setUser(user)),
            )
          }
        >
          {L("Снять дополнительные предметы", "Reset equipped cosmetics")}
        </button>
      )}
    </div>
  );
}
export function HelpApp() {
  return (
    <article className="help-app">
      <h2>Help.exe</h2>
      <p>
        {L(
          "Создайте приватную комнату или войдите по коду. В Play.exe находятся игроки, чат и запуск активности. Остальные приложения доступны в меню PlayNest.",
          "Create a private room or join with a code. Play.exe contains players, chat and activities. Open other applications from the PlayNest menu.",
        )}
      </p>
      <p>
        {L(
          "Для игры отправьте другу приватную ссылку. В Play.exe выберите активность, отметьте готовность и начните игру. Выйти можно из любой активности.",
          "Invite a friend with a private link. In Play.exe select an activity, mark ready and start. You can leave any activity.",
        )}
      </p>
      <p>
        {L(
          "Chat.exe открывает чат комнаты; личные сообщения доступны между друзьями в Friends.exe. Нажмите на участника чата для блокировки, отключения сообщений или жалобы.",
          "Chat.exe opens room chat; friend-only direct messages are in Friends.exe. Select a participant to block, mute or report.",
        )}
      </p>
      <p>
        {L(
          "Подтвердить почту кодом можно в Settings.exe. Восстановление пароля пока недоступно. Публичные комнаты и голосовой чат отключены.",
          "Verify your email with a code in Settings.exe. Password recovery is not available yet. Public discovery and voice chat are disabled.",
        )}
      </p>
    </article>
  );
}
