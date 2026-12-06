import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { api, action, safe, useStore } from "./store";
import { useDesktop, WINDOW_TITLES, type WindowId } from "./desktop";
import { L, useLocale, t } from "./locale";
import { PixelIcon, type IconKind } from "./PixelIcon";
import SoundBridge from "./Events";
import { playSound } from "./sound";
import { WORLD_NAMES } from "../../shared/src/world";
import type { GameKind, Social } from "../../shared/src/types";
const Terminal = lazy(() => import("./Terminal"));
const World = lazy(() => import("./World"));
const OSWindow = lazy(() => import("./OSWindow"));
const Features = () => import("./Features");
const Profile = lazy(() => Features().then((m) => ({ default: m.Profile })));
const Room = lazy(() => Features().then((m) => ({ default: m.Room })));
const SocialPanel = lazy(() =>
  Features().then((m) => ({ default: m.SocialPanel })),
);
const Accounts = lazy(() =>
  import("./Accounts").then((m) => ({ default: m.Accounts })),
);
const RoomsApp = lazy(() =>
  import("./SocialApps").then((m) => ({ default: m.RoomsApp })),
);
const SettingsApp = lazy(() =>
  import("./SocialApps").then((m) => ({ default: m.SettingsApp })),
);
const ProgressApp = lazy(() =>
  import("./SocialApps").then((m) => ({ default: m.ProgressApp })),
);
const HelpApp = lazy(() =>
  import("./SocialApps").then((m) => ({ default: m.HelpApp })),
);
import { GAME_APPS } from "./apps";
const APPS: { id: WindowId; icon: IconKind }[] = [
  { id: "room", icon: "play" },
  { id: "rooms", icon: "network" },
  { id: "friends", icon: "friends" },
  { id: "chat", icon: "news" },
  { id: "activities", icon: "games" },
  { id: "character", icon: "character" },
  { id: "profile", icon: "character" },
  { id: "settings", icon: "settings" },
  { id: "news", icon: "news" },
  { id: "achievements", icon: "star" },
  { id: "inventory", icon: "create" },
  { id: "help", icon: "network" },
  { id: "login", icon: "join" },
  { id: "register", icon: "create" },
];
function AppIcon({ id, size = 32 }: { id: string; size?: number }) {
  const base = APPS.find((a) => a.id === id)?.icon ?? "games";
  const seed =
    ([...APPS.map((a) => a.id), ...GAME_APPS.map((g) => g.id)].findIndex(
      (name) => name === id,
    ) +
      1) *
    13;
  return (
    <span className="app-icon" style={{ width: size, height: size }}>
      <PixelIcon kind={base} size={size} />
      <svg
        aria-hidden="true"
        viewBox="0 0 8 8"
        width={size * 0.35}
        height={size * 0.35}
        className="icon-signature"
        shapeRendering="crispEdges"
      >
        <rect
          width="8"
          height="8"
          fill={["#a78bfa", "#8fcdb8", "#e0ba85", "#8aaacb"][seed % 4]}
        />
        {[0, 1, 2, 3]
          .filter((i) => seed & (1 << i))
          .map((i) => (
            <rect
              key={i}
              x={1 + (i % 2) * 3}
              y={1 + Math.floor(i / 2) * 3}
              width="2"
              height="2"
              fill="#292929"
            />
          ))}
      </svg>
    </span>
  );
}
function Clock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <time>
      {now.toLocaleTimeString(
        useLocale.getState().language === "ru" ? "ru-RU" : "en-GB",
        {
          hour: "2-digit",
          minute: "2-digit",
        },
      )}
    </time>
  );
}
export default function App() {
  const { user, room, connected, toast } = useStore();
  const {
    windows,
    active,
    open,
    close,
    focus,
    minimize,
    preferences,
    arrange,
    setPreferences,
  } = useDesktop();
  const language = useLocale((s) => s.language);
  const [os, setOS] = useState(false);
  const [menu, setMenu] = useState(false);
  const [intent, setIntent] = useState<"create" | "join">("create");
  const [loaded, setLoaded] = useState(false);
  const [context, setContext] = useState<{ x: number; y: number } | null>(null);
  const [online, setOnline] = useState(0);
  const [notifications, setNotifications] = useState<string[]>([]);
  const [systemDark, setSystemDark] = useState(
    matchMedia("(prefers-color-scheme: dark)").matches,
  );
  const pendingInvite = useRef(
    location.pathname.match(/^\/room\/([A-Z2-9]{6})$/)?.[1] ?? "",
  );
  const previousRoom = useRef<string | null>(null);
  const openApp = (id: WindowId) => {
    setOS(true);
    setMenu(false);
    setContext(null);
    open(id);
    playSound("open");
  };
  const create = () => {
    setIntent("create");
    openApp("rooms");
  };
  const join = () => {
    setIntent("join");
    openApp("rooms");
  };
  useEffect(() => {
    void api("/me")
      .then(({ user }) => {
        if (!useStore.getState().user) {
          useStore.getState().setUser(user);
          if (user) useStore.getState().connect();
        }
      })
      .catch((e) => useStore.getState().notify(t(e.message)))
      .finally(() => setLoaded(true));
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const listener = () => setSystemDark(mq.matches);
    mq.addEventListener("change", listener);
    const resize = () => arrange();
    window.addEventListener("resize", resize);
    return () => {
      mq.removeEventListener("change", listener);
      window.removeEventListener("resize", resize);
    };
  }, []);
  useEffect(() => {
    if (!user) return;
    setPreferences({
      ...user.settings,
      theme: user.settings.theme === "light" ? "classic" : user.settings.theme,
    });
    useLocale.getState().setLanguage(user.settings.language);
  }, [user?.id, user?.settings]);
  useEffect(() => {
    const theme =
      preferences.theme === "system"
        ? systemDark
          ? "dark"
          : "light"
        : preferences.theme === "classic"
          ? "light"
          : preferences.theme;
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.wallpaper = preferences.wallpaper;
    document.documentElement.dataset.accent = preferences.accent;
    document.documentElement.dataset.crt = preferences.crt ? "true" : "false";
    document.documentElement.dataset.motion = user?.settings.reducedMotion
      ? "reduced"
      : "full";
    document.documentElement.lang = language;
  }, [preferences, systemDark, language, user?.settings.reducedMotion]);
  useEffect(() => {
    if (connected && pendingInvite.current) {
      const code = pendingInvite.current;
      pendingInvite.current = "";
      safe(action("room:join", { code }));
    } else if (loaded && !user && pendingInvite.current) {
      setIntent("join");
      openApp("rooms");
    }
  }, [connected, loaded, user?.id]);
  useEffect(() => {
    if (room?.code && room.code !== previousRoom.current) {
      setOS(false);
      close("rooms");
      close("welcome");
    }
    if (!room && previousRoom.current) {
      close("room");
      close("chat");
      setOS(false);
    }
    previousRoom.current = room?.code ?? null;
  }, [room?.code]);
  useEffect(() => {
    if (room?.game?.participating) {
      openApp("room");
      if (room.game.phase === "results")
        safe(api("/me").then(({ user }) => useStore.getState().setUser(user)));
    } else if (room?.game && !room.game.participating) {
      close("room");
      setOS(false);
    }
  }, [room?.game?.kind, room?.game?.phase, room?.game?.participating]);
  useEffect(() => {
    const computer = (e: Event) => {
      const app = (e as CustomEvent).detail;
      openApp(
        app === "terminal"
          ? "terminal"
          : app === "help"
            ? "help"
            : "activities",
      );
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector('[role="dialog"]')) {
        setOS((v) => !v);
        setMenu(false);
        setContext(null);
      }
    };
    window.addEventListener("playnest:computer", computer);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("playnest:computer", computer);
      window.removeEventListener("keydown", key);
    };
  }, []);
  useEffect(() => {
    if (toast) setNotifications((v) => [toast, ...v].slice(0, 20));
  }, [toast]);
  useEffect(() => {
    if (!user) {
      for (const id of [
        "friends",
        "chat",
        "profile",
        "character",
        "inventory",
        "achievements",
      ] as WindowId[])
        close(id);
      setNotifications([]);
    }
  }, [user?.id]);
  useEffect(() => {
    if (!user) {
      setOnline(0);
      return;
    }
    const load = () =>
      safe(
        api<Social>("/social").then((s) =>
          setOnline(s.friends.filter((f) => f.online).length),
        ),
      );
    load();
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, [user?.id]);
  const requireAuth = (fn: () => void) => (user ? fn() : openApp("login"));
  const selectGame = (kind: GameKind) => {
    if (!room) {
      create();
      return;
    }
    if (room.owner !== user?.id) {
      openApp("room");
      return;
    }
    safe(
      action("room:settings", {
        capacity: room.capacity,
        private: true,
        lobby: { ...room.lobby, activity: kind },
      }).then(() => openApp("room")),
    );
  };
  const content = (id: WindowId): ReactNode => {
    switch (id) {
      case "terminal":
        return <Terminal />;
      case "welcome":
      case "room":
        return room ? <Room openJoin={join} /> : <RoomsApp intent={intent} />;
      case "rooms":
        return <RoomsApp intent={intent} />;
      case "login":
      case "register":
        return (
          <Accounts
            mode={id}
            onMode={(mode) => {
              close(id);
              openApp(mode);
            }}
            onDone={() => {
              close(id);
              if (!room) create();
            }}
          />
        );
      case "character":
      case "profile":
        return user ? (
          <Profile tab={id} />
        ) : (
          <Accounts mode="login" onMode={openApp} onDone={() => close(id)} />
        );
      case "settings":
        return <SettingsApp />;
      case "friends":
        return <SocialPanel requireAuth={requireAuth} />;
      case "chat":
        return room ? (
          <div className="chat-only">
            <Room openJoin={join} />
          </div>
        ) : (
          <SocialPanel requireAuth={requireAuth} />
        );
      case "activities":
        return (
          <div className="game-directory">
            <h2>Games.exe</h2>
            {GAME_APPS.map((g, i) => (
              <div className="game-entry" key={g.id}>
                <AppIcon id={g.id} />
                <div>
                  <b>{g.name}</b>
                  <small>
                    {g.ready
                      ? L(
                          g.id === "draw"
                            ? "Рисование"
                            : g.id === "quiz"
                              ? "Викторина"
                              : "Совместные задания и головоломки",
                          g.id === "draw"
                            ? "Drawing"
                            : g.id === "quiz"
                              ? "Quiz"
                              : "Shared tasks and puzzles",
                        )
                      : L("В дорожной карте", "On the roadmap")}
                  </small>
                </div>
                {g.ready && (
                  <button
                    className="secondary"
                    onClick={() => selectGame(g.id as GameKind)}
                  >
                    {L("Выбрать", "Select")}
                  </button>
                )}
              </div>
            ))}
            <p className="fine">
              {L(
                "Офисные активности — совместные раунды с вопросами и задачами, не симулятор работы.",
                "Office activities are shared question and puzzle rounds, not a work simulator.",
              )}
            </p>
          </div>
        );
      case "achievements":
        return <ProgressApp />;
      case "inventory":
        return <ProgressApp inventory />;
      case "help":
        return <HelpApp />;
      case "news":
        return (
          <article>
            <h2>News.exe</h2>
            <h3>Retro Social</h3>
            <p>
              {L(
                "Виртуальные пространства, компьютеры с PlayNest OS, приватные комнаты и совместные задания.",
                "Virtual spaces, computers running PlayNest OS, private rooms and shared tasks.",
              )}
            </p>
            <p>
              {L(
                "Race.exe, Hide.exe и Board.exe ещё не реализованы. Голос и публичные комнаты отключены.",
                "Race.exe, Hide.exe and Board.exe are not implemented yet. Voice and public discovery are disabled.",
              )}
            </p>
            <a
              className="text-link"
              href="https://github.com/tatogart/PlayNest"
              target="_blank"
              rel="noreferrer"
            >
              GitHub ↗
            </a>
          </article>
        );
      case "notifications":
        return (
          <>
            <h2>Notifications.exe</h2>
            <button className="text-btn" onClick={() => setNotifications([])}>
              {L("Очистить", "Clear")}
            </button>
            {notifications.length ? (
              notifications.map((n, i) => (
                <p className="notice" key={i}>
                  {t(n)}
                </p>
              ))
            ) : (
              <p>{L("Нет уведомлений", "No notifications")}</p>
            )}
          </>
        );
    }
  };
  const eventName = room?.event
    ? {
        freeze: L("Компьютер завис", "Computer froze"),
        lights: L("Отключилось освещение", "Lights out"),
        secret: L("Обнаружен секретный терминал", "A secret terminal appeared"),
        atmosphere: L("Смена атмосферы", "Atmosphere shift"),
        task: L("Совместная перезагрузка", "Shared reboot"),
      }[room.event.kind]
    : "";
  return (
    <div
      className={"retro-social " + (os ? "os-visible" : "")}
      data-language={language}
    >
      <SoundBridge />
      <div className="social-world">
        <Suspense
          fallback={
            <div className="scene-loading">
              PlayNest <span>▰ ▰ ▰</span>
            </div>
          }
        >
          <World menu={!room} active={!os && !room?.game?.participating} />
        </Suspense>
      </div>
      <div className="scene-vignette" />
      {!room && !os && (
        <main className="title-menu">
          <div className="social-logo">
            <PixelIcon kind="logo" size={45} />
            <h1>PlayNest</h1>
          </div>
          <nav aria-label="Main menu">
            <button
              className="menu-play"
              aria-label="Play"
              onClick={() => (user ? create() : openApp("rooms"))}
            >
              {L("Играть", "Play")} <span>↵</span>
            </button>
            <button aria-label="Create Room" onClick={create}>
              {L("Создать комнату", "Create Room")}
            </button>
            <button aria-label="Join Room" onClick={join}>
              {L("Войти в комнату", "Join Room")}
            </button>
            <button aria-label="Character" onClick={() => openApp("character")}>
              {L("Персонаж", "Character")}
            </button>
            <button aria-label="Settings" onClick={() => openApp("settings")}>
              {L("Настройки", "Settings")}
            </button>
            <div className="menu-separator" />
            {user ? (
              <>
                <button onClick={() => openApp("profile")}>{user.name}</button>
                <button onClick={() => safe(useStore.getState().logout())}>
                  {L("Выйти", "Sign Out")}
                </button>
                {user.guest && (
                  <button onClick={() => openApp("register")}>
                    Register.exe
                  </button>
                )}
              </>
            ) : (
              <div className="account-menu">
                <button onClick={() => openApp("login")}>
                  {L("Войти", "Sign In")}
                </button>
                <span>/</span>
                <button onClick={() => openApp("register")}>
                  {L("Регистрация", "Sign Up")}
                </button>
              </div>
            )}
          </nav>
        </main>
      )}
      {!os && (
        <>
          <header className="world-topbar">
            <button
              onClick={() => {
                setOS(true);
                setMenu(true);
              }}
            >
              <PixelIcon kind="logo" size={19} />
              PlayNest OS
            </button>
            <span>{room ? WORLD_NAMES[room.map] : "Retro Office"}</span>
            <button
              className="language-switch"
              onClick={() => {
                const lang = language === "ru" ? "en" : "ru";
                useLocale.getState().setLanguage(lang);
                setPreferences({ language: lang });
                if (user)
                  safe(
                    api("/me", "PATCH", { settings: { language: lang } }).then(
                      ({ user }) => useStore.getState().setUser(user),
                    ),
                  );
              }}
            >
              {language.toUpperCase()}
            </button>
          </header>
          {room && (
            <>
              <div className="world-room-tools">
                <button onClick={() => openApp("room")}>Play.exe</button>
                <button onClick={() => openApp("chat")}>Chat.exe</button>
                <button
                  onClick={() =>
                    safe(
                      navigator.clipboard
                        .writeText(location.origin + "/room/" + room.code)
                        .then(() =>
                          useStore
                            .getState()
                            .notify(
                              L("Ссылка скопирована", "Invitation copied"),
                            ),
                        ),
                    )
                  }
                >
                  {room.code} ⧉
                </button>
                <button onClick={() => safe(action("room:leave"))}>
                  {L("Выйти из комнаты", "Leave Room")}
                </button>
              </div>
              {room.event && (
                <div className="shared-event" role="status">
                  <b>{eventName}</b>
                  <span>
                    {L(
                      "Событие общее для всей комнаты",
                      "This event is shared with the entire room",
                    )}
                  </span>
                  <button
                    onClick={() => safe(action("event:resolve"))}
                    disabled={room.event.votes.includes(user?.id ?? "")}
                  >
                    {room.event.votes.includes(user?.id ?? "")
                      ? L("Готово", "Ready")
                      : L("Помочь команде", "Help the team")}{" "}
                    {room.event.votes.length}/
                    {room.players.filter((p) => p.online).length}
                  </button>
                </div>
              )}
              {room.game && (
                <button
                  className="return-activity"
                  onClick={() => openApp("room")}
                >
                  {GAME_APPS.find((g) => g.id === room.game!.kind)?.name} ↗
                </button>
              )}
            </>
          )}
        </>
      )}
      {os && (
        <div
          className="social-os"
          onContextMenu={(e) => {
            e.preventDefault();
            setContext({
              x: Math.min(e.clientX, innerWidth - 220),
              y: Math.min(e.clientY, innerHeight - 180),
            });
          }}
        >
          <header className="desktop-top">
            <span>
              <PixelIcon kind="logo" size={18} />
              PlayNest OS
            </span>
            <button
              className="back-world"
              onClick={() => {
                setOS(false);
                setMenu(false);
              }}
            >
              {L("Вернуться в мир", "Back to world")} ×
            </button>
          </header>
          <main className="os-desktop">
            <div className="social-shortcuts">
              {APPS.filter((a) =>
                user
                  ? !["login"].includes(a.id)
                  : !["profile", "inventory", "achievements"].includes(a.id),
              ).map((a) => (
                <button key={a.id} onClick={() => openApp(a.id)}>
                  <AppIcon id={a.id} size={34} />
                  <span>{WINDOW_TITLES[a.id]}</span>
                </button>
              ))}
            </div>
            <Suspense
              fallback={
                <div className="app-loading">
                  {L("Загрузка приложения…", "Loading application…")}
                </div>
              }
            >
              {loaded &&
                windows.map((w) => (
                  <OSWindow key={w.id} window={w}>
                    {content(w.id)}
                  </OSWindow>
                ))}
            </Suspense>
          </main>
          <footer className="taskbar">
            <button
              className="start-button"
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              <PixelIcon kind="logo" size={22} />
              PlayNest
            </button>
            <div className="task-buttons">
              {windows.map((w) => (
                <button
                  key={w.id}
                  className={active === w.id && !w.minimized ? "selected" : ""}
                  aria-label={"Open " + WINDOW_TITLES[w.id]}
                  onClick={() =>
                    active === w.id && !w.minimized
                      ? minimize(w.id)
                      : focus(w.id)
                  }
                >
                  {WINDOW_TITLES[w.id]}
                </button>
              ))}
            </div>
            <div className="system-tray">
              <button
                aria-label="Online friends"
                onClick={() => openApp("friends")}
              >
                <PixelIcon kind="friends" size={18} />
                {online}
              </button>
              <button
                aria-label="Notifications"
                onClick={() => openApp("notifications")}
              >
                ▤ {notifications.length}
              </button>
              <button
                aria-label="Sound settings"
                onClick={() => openApp("settings")}
              >
                {preferences.muted ? "♩×" : "♩"}
              </button>
              <span
                className={
                  "connection-indicator " + (connected ? "online" : "")
                }
                title={
                  connected
                    ? L("Подключено", "Connected")
                    : L("Не подключено", "Offline")
                }
              >
                ▥
              </span>
              <Clock />
            </div>
          </footer>
          {menu && (
            <>
              <button
                className="menu-dismiss"
                aria-label="Close menu"
                onClick={() => setMenu(false)}
              />
              <div className="start-menu">
                <div className="start-items">
                  {APPS.map((a) => (
                    <button key={a.id} onClick={() => openApp(a.id)}>
                      <AppIcon id={a.id} size={22} />
                      {WINDOW_TITLES[a.id]}
                    </button>
                  ))}
                  <button
                    onClick={() => {
                      setOS(false);
                      setMenu(false);
                    }}
                  >
                    {L("Вернуться в мир", "Back to world")}
                  </button>
                </div>
              </div>
            </>
          )}
          {context && (
            <>
              <button
                className="context-dismiss"
                aria-label="Close context menu"
                onClick={() => setContext(null)}
              />
              <div
                className="context-menu"
                style={{ left: context.x, top: context.y }}
              >
                <button
                  onClick={() => {
                    arrange();
                    setContext(null);
                  }}
                >
                  {L("Упорядочить окна", "Arrange windows")}
                </button>
                <button onClick={() => openApp("settings")}>
                  Settings.exe
                </button>
                <button
                  onClick={() => {
                    setOS(false);
                    setContext(null);
                  }}
                >
                  {L("Вернуться в мир", "Back to world")}
                </button>
              </div>
            </>
          )}
        </div>
      )}
      {toast && (
        <div className="toast" role="status">
          <span>{t(toast)}</span>
          <button
            aria-label="Dismiss"
            onClick={() => useStore.getState().notify("")}
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}
