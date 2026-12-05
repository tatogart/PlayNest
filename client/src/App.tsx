import { useEffect, useRef, useState, type ReactNode } from "react";
import { api, action, safe, useStore } from "./store";
import {
  Activities,
  Auth,
  CreateRoom,
  Modal,
  Profile,
  Room,
  SocialPanel,
} from "./Features";
import OSWindow from "./OSWindow";
import { PixelIcon, type IconKind } from "./PixelIcon";
import { useDesktop, WINDOW_TITLES, type WindowId } from "./desktop";
import { playSound, unlockSound, type Sound } from "./sound";
import type { RoomListing, Social } from "../../shared/src/types";
const shortcuts: {
  id: WindowId | "create" | "join";
  label: string;
  icon: IconKind;
  hint: string;
}[] = [
  {
    id: "welcome",
    label: "Играть",
    icon: "play",
    hint: "Ваша следующая отличная партия",
  },
  {
    id: "create",
    label: "Создать комнату",
    icon: "create",
    hint: "Собрать свою компанию",
  },
  { id: "join", label: "Войти по коду", icon: "join", hint: "Друзья уже ждут" },
  {
    id: "friends",
    label: "Друзья",
    icon: "friends",
    hint: "Кто сегодня в сети?",
  },
  {
    id: "activities",
    label: "Мини-игры",
    icon: "games",
    hint: "Папка с хорошим настроением",
  },
  {
    id: "character",
    label: "Персонаж",
    icon: "character",
    hint: "Это я, только пиксельный",
  },
  {
    id: "settings",
    label: "Настройки",
    icon: "settings",
    hint: "Всё по-твоему",
  },
  { id: "news", label: "Новости", icon: "news", hint: "Записки разработчиков" },
];
async function waitConnected() {
  if (useStore.getState().connected) return;
  await new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => {
      unsub();
      reject(Error("Не удалось подключиться. Попробуйте ещё раз."));
    }, 8000);
    const unsub = useStore.subscribe((s) => {
      if (s.connected) {
        clearTimeout(timeout);
        unsub();
        resolve();
      }
    });
  });
}
function Clock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <time title={now.toLocaleDateString("ru")}>
      {now.toLocaleTimeString("ru", { hour: "2-digit", minute: "2-digit" })}
    </time>
  );
}
function SoundBridge() {
  const user = useStore((s) => s.user);
  const room = useStore((s) => s.room);
  const toast = useStore((s) => s.toast);
  const previous = useRef<{
    code?: string;
    ids: string[];
    message?: string;
    round?: string;
    phase?: string;
  }>({ ids: [] });
  useEffect(() => {
    const unlock = () => unlockSound();
    const click = (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest("button")) playSound("click");
    };
    document.addEventListener("pointerdown", unlock, { once: true });
    document.addEventListener("keydown", unlock, { once: true });
    document.addEventListener("click", click);
    return () => {
      document.removeEventListener("pointerdown", unlock);
      document.removeEventListener("keydown", unlock);
      document.removeEventListener("click", click);
    };
  }, []);
  useEffect(() => {
    const old = previous.current;
    const ids = room?.players.map((p) => p.id) ?? [];
    const message = room?.messages.at(-1);
    const round = room?.game ? room.game.kind + room.game.round : undefined;
    if (old.code === room?.code && ids.some((id) => !old.ids.includes(id)))
      playSound("friend");
    if (message && old.message !== message.id && message.userId !== user?.id)
      playSound("message");
    if (round && old.round !== round && room?.game?.phase === "playing")
      playSound("round");
    if (room?.game?.phase === "results" && old.phase !== "results") {
      const best = Math.max(...Object.values(room.game.scores));
      playSound(
        best > 0 && room.game.scores[user?.id ?? ""] === best
          ? "win"
          : "finish",
      );
    }
    previous.current = {
      code: room?.code,
      ids,
      message: message?.id,
      round,
      phase: room?.game?.phase,
    };
  }, [
    room?.code,
    room?.players.map((p) => p.id).join(","),
    room?.messages.at(-1)?.id,
    room?.game?.round,
    room?.game?.kind,
    room?.game?.phase,
    user?.id,
  ]);
  useEffect(() => {
    if (toast && /не|ошиб|дожд|проверь|заполн|недоступ|слишком/i.test(toast))
      playSound("error");
  }, [toast]);
  return null;
}
function Preferences() {
  const { preferences: p, setPreferences } = useDesktop();
  const user = useStore((s) => s.user);
  return (
    <div className="os-preferences">
      <div className="page-heading">
        <div>
          <span className="eyebrow">CONTROL PANEL</span>
          <h1>Уютно по-твоему</h1>
          <p>Этот компьютер работает на хорошем настроении.</p>
        </div>
        <PixelIcon kind="settings" size={48} />
      </div>
      <fieldset>
        <legend>Рабочий стол</legend>
        <div className="preference-group">
          <span>Обои</span>
          <div className="wallpaper-picker">
            {(["confetti", "grid", "mint"] as const).map((w, i) => (
              <button
                key={w}
                aria-label={"Обои " + ["Конфетти", "Клетка", "Мятный вечер"][i]}
                aria-pressed={p.wallpaper === w}
                className={"wallpaper-swatch wallpaper-" + w}
                onClick={() => setPreferences({ wallpaper: w })}
              >
                {["Конфетти", "Клетка", "Мятный вечер"][i]}
                {p.wallpaper === w ? " ✓" : ""}
              </button>
            ))}
          </div>
        </div>
        <div className="preference-group">
          <span>Цвет заголовков</span>
          <div className="accent-picker">
            {(["purple", "blue", "mint"] as const).map((accent, i) => (
              <button
                key={accent}
                aria-label={
                  ["Фиолетовые окна", "Голубые окна", "Мятные окна"][i]
                }
                aria-pressed={p.accent === accent}
                data-accent={accent}
                onClick={() => setPreferences({ accent })}
              >
                {p.accent === accent ? "✓" : " "}
              </button>
            ))}
          </div>
        </div>
        <label>
          Тема
          <select
            aria-label="Тема PlayNest OS"
            value={p.theme}
            onChange={(e) => {
              const theme = e.target.value as "light" | "dark";
              setPreferences({ theme });
              if (user)
                safe(
                  api("/me", "PATCH", {
                    settings: { ...user.settings, theme },
                  }).then(({ user }) => useStore.getState().setUser(user)),
                );
            }}
          >
            <option value="light">Светлая классика</option>
            <option value="dark">Тёмное ретро</option>
          </select>
        </label>
      </fieldset>
      <fieldset>
        <legend>Звук / PC SPEAKER</legend>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={!p.muted}
            onChange={(e) => setPreferences({ muted: !e.target.checked })}
          />
          Включить звуки PlayNest
        </label>
        <label>
          Громкость · {Math.round(p.volume * 100)}%
          <input
            aria-label="Громкость звука"
            type="range"
            min="0"
            max="100"
            value={Math.round(p.volume * 100)}
            onChange={(e) => setPreferences({ volume: +e.target.value / 100 })}
          />
        </label>
        <button
          className="secondary"
          disabled={p.muted || p.volume === 0}
          onClick={() => playSound("startup")}
        >
          ▶ Проверить звук
        </button>
        <details className="sound-library">
          <summary>Все системные мелодии</summary>
          <div>
            {(
              [
                "startup",
                "open",
                "click",
                "friend",
                "message",
                "round",
                "finish",
                "win",
                "error",
              ] as Sound[]
            ).map((s, i) => (
              <button
                key={s}
                disabled={p.muted || p.volume === 0}
                onClick={() => playSound(s)}
              >
                {
                  [
                    "Запуск",
                    "Окно",
                    "Кнопка",
                    "Друг",
                    "Сообщение",
                    "Раунд",
                    "Финиш",
                    "Победа",
                    "Ошибка",
                  ][i]
                }
              </button>
            ))}
          </div>
        </details>
        <p className="fine">
          Оригинальные синтезированные мелодии. Звук начинает работать после
          первого нажатия.
        </p>
      </fieldset>
      {user && <Profile tab="settings" />}
    </div>
  );
}
function News() {
  return (
    <article className="news-article">
      <span className="sticker small">PLAYNEST OS • RETRO PARTY</span>
      <h1>
        Новая оболочка.
        <br />
        Та же ваша компания.
      </h1>
      <div className="news-mascot">
        <PixelIcon kind="logo" size={100} />
        <span>hey, player!</span>
      </div>
      <p>
        Мы переехали на свой маленький игровой рабочий стол. Таскайте окна за
        заголовки, сворачивайте дела на панель задач и приглашайте друзей в
        комнату.
      </p>
      <h3>Вечерняя программа</h3>
      <p>
        PlayDraw рисует настроение, PlayQuiz проверяет ваши большие мозги.
        3D-дом, чат, аккаунты и друзья остались с нами. Теперь перед началом
        каждый может отметить готовность.
      </p>
      <h3>Следующие дискеты</h3>
      <p>
        PlayBoard, PlayRace, PlayHide и PlayParty пока в разработке. Голосовой
        чат ещё не включён. Существующие игры работают по сети.
      </p>
      <h3>Играем бережно</h3>
      <p>
        Не делитесь личными данными. Нажмите на участника в чате, чтобы
        заблокировать его или оставить жалобу. Жалобы сохраняются для ручной
        модерации владельцем сервера.
      </p>
      <a
        className="text-link"
        href="https://github.com/tatogart/PlayNest"
        target="_blank"
        rel="noreferrer"
      >
        Исходники и дорожная карта ↗
      </a>
    </article>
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
  } = useDesktop();
  const [loaded, setLoaded] = useState(false);
  const [boot, setBoot] = useState(true);
  const [menu, setMenu] = useState(false);
  const [tray, setTray] = useState<"sound" | null>(null);
  const [modal, setModal] = useState<"auth" | "create" | "leave" | null>(null);
  const [name, setName] = useState("");
  const [code, setCode] = useState(
    location.pathname.match(/^\/room\/([A-Z2-9]{6})$/)?.[1] ?? "",
  );
  const [busy, setBusy] = useState(false);
  const [social, setSocial] = useState<Social | null>(null);
  const [rooms, setRooms] = useState<RoomListing[]>([]);
  const [notifications, setNotifications] = useState<
    { id: number; text: string }[]
  >([]);
  const [easter, setEaster] = useState(false);
  const nickname = useRef<HTMLInputElement>(null);
  const codeInput = useRef<HTMLInputElement>(null);
  const invite = useRef(code);
  const pending = useRef<(() => void) | null>(null);
  const selectedGame = useRef<"draw" | "quiz">("draw");
  const openWindow = (id: WindowId) => {
    open(id);
    setMenu(false);
    setTray(null);
    playSound("open");
  };
  const requireAuth = (fn: () => void) => {
    if (user) fn();
    else {
      pending.current = fn;
      setModal("auth");
    }
  };
  useEffect(() => {
    void api("/me")
      .then(({ user }) => {
        useStore.getState().setUser(user);
        if (user) useStore.getState().connect();
      })
      .catch((e) => useStore.getState().notify(e.message))
      .finally(() => setLoaded(true));
    const timer = setTimeout(() => setBoot(false), 700);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    const resize = () => arrange();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [arrange]);
  useEffect(() => {
    document.documentElement.dataset.theme = preferences.theme;
    document.documentElement.dataset.wallpaper = preferences.wallpaper;
    document.documentElement.dataset.accent = preferences.accent;
    document.documentElement.dataset.motion = user?.settings.reducedMotion
      ? "reduced"
      : "full";
  }, [
    preferences.theme,
    preferences.wallpaper,
    preferences.accent,
    user?.settings.reducedMotion,
  ]);
  useEffect(() => {
    if (!connected) return;
    if (invite.current) {
      const joining = invite.current;
      invite.current = "";
      safe(action("room:join", { code: joining }));
    }
    if (pending.current && modal !== "auth") {
      const fn = pending.current;
      pending.current = null;
      fn();
    }
  }, [connected, modal]);
  useEffect(() => {
    if (room) {
      open("room");
      close("welcome");
    } else {
      close("room");
      open("welcome");
    }
  }, [room?.code]);
  useEffect(() => {
    if (!toast) return;
    setNotifications((n) =>
      [{ id: Date.now(), text: toast }, ...n].slice(0, 20),
    );
  }, [toast]);
  useEffect(() => {
    if (!user) {
      setSocial(null);
      setRooms([]);
      return;
    }
    const load = () => {
      safe(api<Social>("/social").then(setSocial));
      if (windows.some((w) => w.id === "rooms" && !w.minimized))
        safe(api<RoomListing[]>("/rooms").then(setRooms));
    };
    load();
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, [user?.id, windows.some((w) => w.id === "rooms" && !w.minimized)]);
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenu(false);
        setTray(null);
      }
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, []);
  useEffect(() => {
    const seq: string[] = [];
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).matches("input,textarea,select")) return;
      seq.push(e.key.toLowerCase());
      if (seq.length > 4) seq.shift();
      if (seq.join("") === "nest") {
        setEaster((v) => !v);
        playSound("win");
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, []);
  const shortcut = (id: WindowId | "create" | "join") => {
    if (id === "create") {
      if (user) setModal("create");
      else {
        openWindow("welcome");
        requestAnimationFrame(() => nickname.current?.focus());
      }
    } else if (id === "join") {
      openWindow("welcome");
      requestAnimationFrame(() => codeInput.current?.focus());
    } else if (id === "welcome") {
      openWindow(room ? "room" : "welcome");
    } else openWindow(id);
    setMenu(false);
  };
  const begin = async (intent: "create" | "join") => {
    if (busy) return;
    setBusy(true);
    try {
      if (intent === "join") invite.current = "";
      let current = useStore.getState().user;
      if (!current) {
        const res = await api("/auth/guest", "POST", { name });
        current = res.user;
        useStore.getState().setUser(current);
        useStore.getState().connect();
      }
      await waitConnected();
      if (intent === "join") await action("room:join", { code });
      else {
        await action("room:create", {
          name: (current!.name + " и компания").slice(0, 40),
          capacity: 8,
          private: true,
          map: "house",
        });
        if (selectedGame.current === "quiz") {
          const r = useStore.getState().room;
          if (r)
            await action("room:settings", {
              capacity: r.capacity,
              private: r.private,
              lobby: { ...r.lobby, activity: "quiz" },
            });
        }
      }
    } catch (e) {
      useStore.getState().notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const play = (kind: "draw" | "quiz") => {
    selectedGame.current = kind;
    if (room) {
      openWindow("room");
      if (room.owner === user?.id)
        safe(
          action("room:settings", {
            capacity: room.capacity,
            private: room.private,
            lobby: { ...room.lobby, activity: kind },
          }),
        );
    } else {
      openWindow("welcome");
      requestAnimationFrame(() => nickname.current?.focus());
    }
  };
  const welcome = (
    <div className="welcome-app">
      <div className="welcome-logo">
        <PixelIcon kind="logo" size={66} />
        <div>
          <h1>
            PlayNest<span>OS</span>
          </h1>
          <p>Your Place to Play.</p>
        </div>
        <span className="version-label">
          PARTY
          <br />
          EDITION
        </span>
      </div>
      <div className="welcome-scene" aria-hidden="true">
        <div className="scene-tile tile-purple">✦</div>
        <div className="scene-tile tile-mint">✳</div>
        <div className="party-character one">
          <i />
          <b />
          <span>hey!</span>
        </div>
        <div className="party-character two">
          <i />
          <b />
          <span>let’s play</span>
        </div>
        <div className="scene-star">✧</div>
        <div className="scene-speech">
          Вечер свободен?
          <br />
          <b>Теперь занят.</b>
        </div>
      </div>
      <div className="welcome-caption">
        <span>01</span>
        <h2>Собирай друзей. Будь собой.</h2>
        <p>Одна комната — миллион поводов посмеяться.</p>
      </div>
      <form
        className="quick-start"
        onSubmit={(e) => {
          e.preventDefault();
          void begin("create");
        }}
      >
        <label htmlFor="guest-nickname">
          {user ? "ИГРОК В СИСТЕМЕ" : "КАК ТЕБЯ НАЗЫВАТЬ?"}
          <span>{user ? "● ONLINE" : "без регистрации"}</span>
        </label>
        {user ? (
          <div className="signed-player">
            <PixelIcon kind="character" size={26} />
            <b>{user.name}</b>
            <button
              type="button"
              className="text-btn"
              onClick={() => openWindow("profile")}
            >
              Мой профиль ↗
            </button>
          </div>
        ) : (
          <input
            id="guest-nickname"
            aria-label="Никнейм гостя"
            ref={nickname}
            placeholder="Твой никнейм"
            value={name}
            onChange={(e) => setName(e.target.value)}
            minLength={3}
            maxLength={20}
            autoComplete="username"
            required
          />
        )}
        <button
          className="primary create-main"
          disabled={busy || (!!user && !connected)}
        >
          <PixelIcon kind="create" size={24} />
          {busy ? "Подключаем компанию…" : "Создать комнату"}
          <span>→</span>
        </button>
        <div className="join-divider">
          <span />
          или друзья уже ждут
          <span />
        </div>
        <div className="join-controls">
          <input
            ref={codeInput}
            aria-label="Код приглашения"
            placeholder="КОД КОМНАТЫ"
            value={code}
            onChange={(e) =>
              setCode(e.target.value.toUpperCase().replace(/[^A-Z2-9]/g, ""))
            }
            maxLength={6}
          />
          <button
            type="button"
            className="secondary"
            disabled={busy || code.length !== 6 || (!!user && !connected)}
            onClick={() => {
              if (!user && !nickname.current?.reportValidity()) return;
              void begin("join");
            }}
          >
            Присоединиться <span>↵</span>
          </button>
        </div>
      </form>
      <div className="welcome-footer">
        <span>
          <span className="live-dot" />
          До 8 друзей в одной комнате
        </span>
        {user ? (
          <button
            className="text-btn"
            onClick={() => safe(useStore.getState().logout())}
          >
            Выйти из аккаунта
          </button>
        ) : (
          <button className="text-btn" onClick={() => setModal("auth")}>
            Уже есть аккаунт? Войти ↗
          </button>
        )}
      </div>
    </div>
  );
  const content = (id: WindowId): ReactNode => {
    switch (id) {
      case "welcome":
        return welcome;
      case "room":
        return room ? (
          <Room openJoin={() => shortcut("join")} />
        ) : (
          <p>Комната закрыта.</p>
        );
      case "friends":
        return <SocialPanel requireAuth={requireAuth} />;
      case "activities":
        return (
          <>
            <div className="page-heading">
              <div>
                <span className="eyebrow">GAMES DIRECTORY / 2 READY</span>
                <h1>Счастье в папке «Игры»</h1>
                <p>Выбирай, чем запомнится этот вечер.</p>
              </div>
              <PixelIcon kind="games" size={48} />
            </div>
            <Activities play={play} />
            <div className="coming-games">
              {[
                ["PlayRace", "Ретро-аркада", "🏁"],
                ["PlayHide", "Трёхмерные прятки", "👀"],
                ["PlayParty", "Социальные игры", "🎉"],
              ].map(([n, t, icon]) => (
                <div key={n}>
                  <span>{icon}</span>
                  <b>{n}</b>
                  <small>{t} · в разработке</small>
                </div>
              ))}
            </div>
            <p className="fine">
              В Alpha доступны PlayDraw и PlayQuiz. Остальные дискеты ещё
              записываются.
            </p>
          </>
        );
      case "character":
      case "profile":
        return user ? (
          <Profile tab={id} />
        ) : (
          <div className="empty">
            <PixelIcon kind="character" size={64} />
            <h2>Покажи свой характер</h2>
            <p>Войди или начни игру гостем, чтобы настроить своего героя.</p>
            <button className="primary" onClick={() => setModal("auth")}>
              Войти
            </button>
          </div>
        );
      case "settings":
        return <Preferences />;
      case "news":
        return <News />;
      case "notifications":
        return (
          <>
            <div className="page-heading">
              <h1>Входящие пиксели</h1>
              <button
                className="secondary"
                disabled={!notifications.length}
                onClick={() => setNotifications([])}
              >
                Очистить
              </button>
            </div>
            {notifications.length ? (
              notifications.map((n) => (
                <div className="notification-entry" key={n.id}>
                  <PixelIcon kind="news" size={28} />
                  <p>{n.text}</p>
                  <time>
                    {new Date(n.id).toLocaleTimeString("ru", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </time>
                </div>
              ))
            ) : (
              <div className="empty">
                <PixelIcon kind="news" size={58} />
                <h3>Почтовый голубь отдыхает</h3>
                <p>Новые уведомления появятся здесь.</p>
              </div>
            )}
          </>
        );
      case "rooms":
        return (
          <>
            <div className="page-heading">
              <div>
                <h1>Сетевое окружение</h1>
                <p>Публичные комнаты вашей маленькой вселенной.</p>
              </div>
              <button className="primary" onClick={() => shortcut("create")}>
                + Создать
              </button>
            </div>
            {rooms.length ? (
              rooms.map((r) => (
                <div className="room-listing panel" key={r.code}>
                  <PixelIcon kind="network" size={38} />
                  <div>
                    <h3>{r.name}</h3>
                    <small>
                      {r.count}/{r.capacity} игроков ·{" "}
                      {r.activity === "house" ? "Собираются" : r.activity}
                    </small>
                  </div>
                  <button
                    className="secondary"
                    disabled={r.count >= r.capacity || r.activity !== "house"}
                    onClick={() =>
                      requireAuth(() =>
                        safe(action("room:join", { code: r.code })),
                      )
                    }
                  >
                    Войти →
                  </button>
                </div>
              ))
            ) : (
              <div className="empty">
                <PixelIcon kind="network" size={58} />
                <h3>
                  {user ? "Пока тихо. Слишком тихо." : "Сначала познакомимся?"}
                </h3>
                <p>
                  {user
                    ? "Создайте публичную комнату или присоединитесь по коду."
                    : "Войдите, чтобы увидеть публичные комнаты."}
                </p>
                <button
                  className="secondary"
                  onClick={() => (user ? shortcut("join") : setModal("auth"))}
                >
                  {user ? "У меня есть код" : "Войти"}
                </button>
              </div>
            )}
          </>
        );
    }
  };
  return (
    <div className={"playnest-os " + (easter ? "party-mode" : "")}>
      <SoundBridge />
      {boot && (
        <div className="os-boot" aria-label="Загрузка PlayNest OS">
          <PixelIcon kind="logo" size={72} />
          <h1>PlayNest OS</h1>
          <p>Загружаем хорошие моменты…</p>
          <div className="boot-progress">
            <i />
            <i />
            <i />
            <i />
            <i />
          </div>
          <small>NO BORING EVENINGS FOUND</small>
        </div>
      )}
      <header className="desktop-top">
        <span>
          <PixelIcon kind="logo" size={17} />
          <b>PlayNest OS</b>
          <i>/</i> Your Place to Play.
        </span>
        <span className="desktop-top-right">
          PARTY EDITION <b>v0.1</b>
          <span>✦</span>
        </span>
      </header>
      <main className="os-desktop" aria-label="Рабочий стол PlayNest">
        <div className="desktop-shortcuts">
          {shortcuts.map((s) => (
            <button
              key={s.id}
              aria-label={s.label}
              className="desktop-shortcut"
              title={s.hint}
              onClick={() => shortcut(s.id)}
            >
              <span className="shortcut-image">
                <PixelIcon kind={s.icon} size={39} />
                <i>↗</i>
              </span>
              <span>{s.label}</span>
            </button>
          ))}
        </div>
        <div className="desktop-decoration" aria-hidden="true">
          <div className="desktop-wordmark">
            play
            <br />
            <span>together.</span>
          </div>
          <span className="desktop-sticker sticker">
            100% FRIEND
            <br />
            POWERED
          </span>
          <div className="desktop-doodle">
            ✦<span>☺</span>✧
          </div>
          <div className="desktop-note">
            LESS SCROLLING.
            <br />
            MORE PLAYING.<span>↙</span>
          </div>
          <span className="desktop-copyright">
            © PLAYNEST CLUB — ALL FRIENDS WELCOME
          </span>
        </div>
        {loaded ? (
          windows.map((w) => (
            <OSWindow
              key={w.id}
              window={w}
              onClose={w.id === "room" ? () => setModal("leave") : undefined}
            >
              {content(w.id)}
            </OSWindow>
          ))
        ) : (
          <div className="desktop-loading">Минуточку, вставляем дискету…</div>
        )}
      </main>
      {menu && (
        <>
          <button
            className="menu-dismiss"
            aria-label="Закрыть меню PlayNest"
            onClick={() => setMenu(false)}
          />
          <div className="start-menu">
            <div className="start-rail">
              PlayNest <b>OS</b>
            </div>
            <div className="start-items">
              <div className="start-user">
                <PixelIcon kind="character" size={34} />
                <span>
                  {user?.name ?? "Привет, будущий друг!"}
                  <small>
                    {user ? "Житель PlayNest" : "Your Place to Play."}
                  </small>
                </span>
              </div>
              {shortcuts.map((s) => (
                <button
                  key={s.id}
                  aria-label={s.label}
                  onClick={() => shortcut(s.id)}
                >
                  <PixelIcon kind={s.icon} size={23} />
                  {s.label}
                  <span>›</span>
                </button>
              ))}
              <hr />
              <button onClick={() => openWindow("rooms")}>
                <PixelIcon kind="network" size={23} />
                Комнаты
              </button>
              {user ? (
                <button
                  onClick={() => {
                    setMenu(false);
                    safe(useStore.getState().logout());
                  }}
                >
                  ↪ Выйти из аккаунта
                </button>
              ) : (
                <button
                  onClick={() => {
                    setMenu(false);
                    setModal("auth");
                  }}
                >
                  ↪ Войти / регистрация
                </button>
              )}
            </div>
          </div>
        </>
      )}
      {tray === "sound" && (
        <div className="sound-tray">
          <b>
            <PixelIcon kind="sound" size={22} />
            Маленький оркестр
          </b>
          <label>
            Громкость · {Math.round(preferences.volume * 100)}%
            <input
              aria-label="Громкость на панели задач"
              type="range"
              min="0"
              max="100"
              value={preferences.volume * 100}
              onChange={(e) =>
                useDesktop
                  .getState()
                  .setPreferences({ volume: +e.target.value / 100 })
              }
            />
          </label>
          <button
            className="secondary"
            onClick={() =>
              useDesktop
                .getState()
                .setPreferences({ muted: !preferences.muted })
            }
          >
            {preferences.muted ? "Включить звуки" : "Выключить звуки"}
          </button>
          <button className="text-btn" onClick={() => openWindow("settings")}>
            Все настройки звука →
          </button>
        </div>
      )}
      <footer className="taskbar">
        <button
          className={"start-button " + (menu ? "pressed" : "")}
          aria-expanded={menu}
          onClick={() => {
            setMenu(!menu);
            setTray(null);
          }}
        >
          <PixelIcon kind="logo" size={24} />
          <b>PlayNest</b>
        </button>
        <span className="taskbar-grip" />
        <div className="task-buttons">
          {windows.map((w) => (
            <button
              key={w.id}
              className={active === w.id && !w.minimized ? "selected" : ""}
              aria-label={"Открыть " + WINDOW_TITLES[w.id]}
              onClick={() =>
                w.id === active && !w.minimized ? minimize(w.id) : focus(w.id)
              }
            >
              <PixelIcon
                kind={
                  w.id === "room"
                    ? "friends"
                    : w.id === "settings"
                      ? "settings"
                      : w.id === "activities"
                        ? "games"
                        : "network"
                }
                size={18}
              />
              <span>{WINDOW_TITLES[w.id]}</span>
            </button>
          ))}
        </div>
        <div className="system-tray">
          <button
            className="tray-friends"
            aria-label="Друзья онлайн"
            onClick={() => openWindow("friends")}
          >
            <PixelIcon kind="friends" size={20} />
            <span>{social?.friends.filter((f) => f.online).length ?? 0}</span>
          </button>
          <button
            className="tray-notifications"
            aria-label="Уведомления"
            onClick={() => openWindow("notifications")}
          >
            <PixelIcon kind="news" size={18} />
            {notifications.length > 0 && <i>{notifications.length}</i>}
          </button>
          <button
            className="tray-sound"
            aria-label="Настройки звука"
            aria-expanded={tray === "sound"}
            onClick={() => {
              setTray(tray === "sound" ? null : "sound");
              setMenu(false);
            }}
          >
            <PixelIcon kind="sound" size={19} />
            {preferences.muted && <i>×</i>}
          </button>
          <span
            className={"connection-indicator " + (connected ? "online" : "")}
            title={
              user
                ? connected
                  ? "Подключено к серверу"
                  : "Переподключение к серверу"
                : "Войдите для подключения"
            }
            aria-label={
              user
                ? connected
                  ? "Подключено к серверу"
                  : "Нет соединения"
                : "Гостевой рабочий стол"
            }
          >
            ▥
          </span>
          <Clock />
        </div>
      </footer>
      {toast && (
        <div className="toast" role="status">
          <PixelIcon kind="news" size={23} />
          <span>
            {/не удалось|ошиб|дождитесь|недоступ|слишком|проверь|заполнен/i.test(
              toast,
            ) && <b className="toast-heading">Ой, пиксель споткнулся.</b>}
            {toast}
          </span>
          <button
            aria-label="Скрыть уведомление"
            onClick={() => useStore.getState().notify("")}
          >
            ×
          </button>
        </div>
      )}
      {modal === "auth" && (
        <Auth
          close={() => {
            pending.current = null;
            setModal(null);
          }}
          onDone={() => setModal(null)}
        />
      )}
      {modal === "create" && <CreateRoom close={() => setModal(null)} />}
      {modal === "leave" && (
        <Modal title="Уйти с вечеринки?" close={() => setModal(null)}>
          <p className="muted">
            Закрытие окна покинет комнату. Сворачивание оставит вас с друзьями.
          </p>
          <div className="dialog-buttons">
            <button
              className="secondary"
              onClick={() => {
                minimize("room");
                setModal(null);
              }}
            >
              Просто свернуть
            </button>
            <button
              className="primary"
              onClick={() =>
                safe(action("room:leave").then(() => setModal(null)))
              }
            >
              Покинуть комнату
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
