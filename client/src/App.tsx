import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ArrowDownLeft,
  ArrowRight,
  Bell,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Copy,
  DoorOpen,
  Gamepad2,
  Home,
  LayoutGrid,
  LogOut,
  Menu,
  MessageCircle,
  Moon,
  MoreHorizontal,
  Paintbrush,
  Plus,
  Search,
  Send,
  Settings,
  Shield,
  Sparkles,
  Sun,
  Trophy,
  UserRound,
  Users,
  Volume2,
  X,
  Zap,
} from "lucide-react";
import { api, action, safe, useStore } from "./store";
import Game from "./Game";
import type { RoomListing, Social, User } from "../../shared/src/types";
import { COLORS } from "../../shared/src/types";
const World = lazy(() => import("./World"));
const sections = [
  ["home", "Главная", Home],
  ["play", "Играть", Gamepad2],
  ["friends", "Друзья", Users],
  ["rooms", "Комнаты", DoorOpen],
  ["activities", "Активности", Zap],
  ["character", "Персонаж", UserRound],
] as const;
function AvatarBadge({
  user,
  size = 36,
}: {
  user: Pick<User, "name" | "avatar">;
  size?: number;
}) {
  return (
    <span
      className="avatar-badge"
      style={{
        width: size,
        height: size,
        background: user.avatar.color + "24",
        color: user.avatar.color,
      }}
    >
      {user.name.slice(0, 2).toUpperCase()}
    </span>
  );
}
function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement;
    ref.current?.querySelector<HTMLElement>("input,button")?.focus();
    const handle = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      if (e.key === "Tab") {
        const items = ref.current?.querySelectorAll<HTMLElement>(
          "button:not(:disabled),input,select,textarea,a[href]",
        );
        if (!items?.length) return;
        const first = items[0],
          last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", handle);
    return () => {
      window.removeEventListener("keydown", handle);
      previous?.focus();
    };
  }, [close]);
  return (
    <div className="modal-backdrop" onClick={close}>
      <div
        className="modal"
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-title">
          <h2>{title}</h2>
          <button className="icon-btn" aria-label="Закрыть" onClick={close}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
function Auth({ close, onDone }: { close: () => void; onDone: () => void }) {
  const [mode, setMode] = useState<"guest" | "login" | "register">("guest");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <Modal title="Твоё место уже ждёт" close={close}>
      <p className="muted">Только никнейм. Никаких настоящих имён.</p>
      <div className="tabs">
        {[
          ["guest", "Гость"],
          ["login", "Вход"],
          ["register", "Регистрация"],
        ].map(([m, t]) => (
          <button
            key={m}
            className={mode === m ? "active" : ""}
            onClick={() => {
              setMode(m as typeof mode);
              setError("");
            }}
          >
            {t}
          </button>
        ))}
      </div>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            const { user } = await api("/auth/" + mode, "POST", {
              name,
              ...(mode !== "guest" ? { password } : {}),
            });
            useStore.getState().setUser(user);
            useStore.getState().connect();
            onDone();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Никнейм
          <input
            autoComplete="username"
            required
            minLength={3}
            maxLength={20}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Например, MoonRaccoon"
          />
        </label>
        {mode !== "guest" && (
          <label>
            Пароль
            <input
              autoComplete={
                mode === "login" ? "current-password" : "new-password"
              }
              type="password"
              required
              minLength={mode === "register" ? 10 : 1}
              maxLength={128}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="От 10 символов"
            />
          </label>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button disabled={busy} className="primary full" type="submit">
          {busy
            ? "Подключаемся…"
            : mode === "guest"
              ? "Войти гостем"
              : mode === "login"
                ? "Войти"
                : "Создать аккаунт"}
          <ArrowRight size={17} />
        </button>
      </form>
      {mode === "guest" && (
        <p className="fine">
          Гостевой прогресс доступен в этом браузере, пока сохранена сессия. Для
          входа с других устройств создайте аккаунт.
        </p>
      )}
    </Modal>
  );
}
function CreateRoom({ close }: { close: () => void }) {
  const [name, setName] = useState("Уютный вечер");
  const [capacity, setCapacity] = useState(8);
  const [priv, setPriv] = useState(true);
  const [map, setMap] = useState("house");
  const [busy, setBusy] = useState(false);
  return (
    <Modal title="Соберём друзей?" close={close}>
      <p className="muted">Создай маленький мир для вашей большой компании.</p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await action("room:create", { name, capacity, private: priv, map });
            close();
          } catch (e) {
            useStore.getState().notify((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Название комнаты
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            minLength={3}
            maxLength={40}
            required
          />
        </label>
        <div className="form-row">
          <label>
            Мест
            <select
              value={capacity}
              onChange={(e) => setCapacity(+e.target.value)}
            >
              {[2, 3, 4, 5, 6, 7, 8].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <label>
            Карта
            <select value={map} onChange={(e) => setMap(e.target.value)}>
              <option value="house">PlayNest House</option>
              <option value="garden">Garden House</option>
            </select>
          </label>
        </div>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={priv}
            onChange={(e) => setPriv(e.target.checked)}
          />
          Приватная — только по ссылке или коду
        </label>
        <button className="primary full" disabled={busy}>
          {busy ? "Создаём…" : "Создать комнату"}
          <Plus size={17} />
        </button>
      </form>
    </Modal>
  );
}
function JoinRoom({
  close,
  initial = "",
}: {
  close: () => void;
  initial?: string;
}) {
  const [code, setCode] = useState(initial);
  const [busy, setBusy] = useState(false);
  return (
    <Modal title="Присоединиться к друзьям" close={close}>
      <p className="muted">Введите шестизначный код комнаты.</p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await action("room:join", { code });
            close();
          } catch (e) {
            useStore.getState().notify((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Код комнаты
          <input
            className="code-input"
            aria-label="Код комнаты"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="ABC234"
            minLength={6}
            maxLength={6}
            required
          />
        </label>
        <button className="primary full" disabled={busy}>
          Войти в комнату
          <ArrowRight size={17} />
        </button>
      </form>
    </Modal>
  );
}
function ActivityArt({ kind }: { kind: "draw" | "quiz" | "board" }) {
  return (
    <div className={"activity-art " + kind}>
      {kind === "draw" ? (
        <>
          <div className="paper">
            <span>✦</span>
            <i />
            <b>〰</b>
          </div>
          <div className="pencil" />
          <span className="art-dot one" />
          <span className="art-dot two" />
        </>
      ) : kind === "quiz" ? (
        <>
          <div className="quiz-tile back">!</div>
          <div className="quiz-tile">?</div>
          <span className="quiz-spark">✦</span>
        </>
      ) : (
        <>
          <div className="board-grid">
            {["×", "", "○", "", "×", "", "○", "", "×"].map((v, i) => (
              <span key={i}>{v}</span>
            ))}
          </div>
          <span className="board-piece">○</span>
        </>
      )}
    </div>
  );
}
const activities = [
  {
    kind: "draw",
    title: "PlayDraw",
    desc: "Рисуй, угадывай, удивляй.",
    tag: "Творчество",
    players: "2–8 игроков",
    color: "purple",
  },
  {
    kind: "quiz",
    title: "PlayQuiz",
    desc: "Любопытство объединяет.",
    tag: "Викторина",
    players: "2–8 игроков",
    color: "mint",
  },
  {
    kind: "board",
    title: "PlayBoard",
    desc: "Знакомые игры, новые истории.",
    tag: "Настольные",
    players: "Скоро",
    color: "peach",
  },
] as const;
function Activities({ play }: { play: (kind: "draw" | "quiz") => void }) {
  return (
    <div className="activity-grid">
      {activities.map((a) => (
        <article key={a.kind} className="activity-card">
          <ActivityArt kind={a.kind} />
          <div className="activity-info">
            <span className={"mini-tag " + a.color}>{a.tag}</span>
            <h3>{a.title}</h3>
            <p>{a.desc}</p>
            <div className="activity-bottom">
              <span>
                <Users size={13} />
                {a.players}
              </span>
              {a.kind === "board" ? (
                <span className="soon">В разработке</span>
              ) : (
                <button
                  aria-label={"Играть в " + a.title}
                  onClick={() => play(a.kind as "draw" | "quiz")}
                >
                  <ArrowRight size={19} />
                </button>
              )}
            </div>
          </div>
        </article>
      ))}
    </div>
  );
}
function SocialPanel({
  requireAuth,
}: {
  requireAuth: (fn: () => void) => void;
}) {
  const user = useStore((s) => s.user);
  const [data, setData] = useState<Social | null>(null);
  const [name, setName] = useState("");
  const [dm, setDm] = useState<{ id: string; name: string } | null>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [draft, setDraft] = useState("");
  const refresh = () => {
    if (user) safe(api<Social>("/social").then(setData));
  };
  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 5000);
    return () => clearInterval(t);
  }, [user?.id]);
  useEffect(() => {
    if (!dm) return;
    const load = () => safe(api<any[]>("/messages/" + dm.id).then(setMessages));
    load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [dm?.id]);
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">ВАША КОМПАНИЯ</span>
          <h1>Друзья</h1>
          <p>Хорошие игры начинаются с хорошей компании.</p>
        </div>
      </div>
      <div className="panel social-panel">
        <h3>Найти друга</h3>
        <form
          className="inline-form"
          onSubmit={(e) => {
            e.preventDefault();
            requireAuth(() =>
              safe(
                api("/friends", "POST", { name }).then(() => {
                  setName("");
                  refresh();
                  useStore.getState().notify("Заявка отправлена или принята");
                }),
              ),
            );
          }}
        >
          <input
            aria-label="Никнейм друга"
            placeholder="Никнейм друга"
            value={name}
            onChange={(e) => setName(e.target.value)}
            minLength={3}
            maxLength={20}
            required
          />
          <button className="primary">Добавить</button>
        </form>
        {data?.incoming.map((f) => (
          <div className="friend-row" key={f.id}>
            <span>{f.name} хочет подружиться</span>
            <button
              className="secondary"
              onClick={() =>
                safe(api("/friends", "POST", { name: f.name }).then(refresh))
              }
            >
              Принять
            </button>
            <button
              className="icon-btn"
              aria-label="Отклонить"
              onClick={() =>
                safe(api("/friends/" + f.id, "DELETE").then(refresh))
              }
            >
              <X size={16} />
            </button>
          </div>
        ))}
        {data?.outgoing.map((f) => (
          <div className="friend-row" key={f.id}>
            <span>Заявка для {f.name} отправлена</span>
            <button
              className="text-btn"
              onClick={() =>
                safe(api("/friends/" + f.id, "DELETE").then(refresh))
              }
            >
              Отменить
            </button>
          </div>
        ))}
        {data?.friends.length ? (
          data.friends.map((f) => (
            <div className="friend-row" key={f.id}>
              <AvatarBadge user={f} />
              <div>
                <b>{f.name}</b>
                <small>{f.online ? "В сети" : "Не в сети"}</small>
              </div>
              <button className="secondary" onClick={() => setDm(f)}>
                <MessageCircle size={16} />
                Написать
              </button>
              <button
                className="text-btn"
                onClick={() =>
                  safe(api("/friends/" + f.id, "DELETE").then(refresh))
                }
              >
                Удалить
              </button>
            </div>
          ))
        ) : (
          <div className="empty">
            <Users size={34} />
            <h3>Всё начинается с «привет»</h3>
            <p>Добавьте друга по никнейму и пригласите его в комнату.</p>
          </div>
        )}
        {data?.blocked.map((f) => (
          <div className="friend-row" key={f.id}>
            <span>{f.name} заблокирован</span>
            <button
              className="text-btn"
              onClick={() =>
                safe(api("/blocks/" + f.id, "DELETE").then(refresh))
              }
            >
              Разблокировать
            </button>
          </div>
        ))}
      </div>
      {dm && (
        <Modal title={"Сообщения · " + dm.name} close={() => setDm(null)}>
          <div className="dm-messages">
            {messages.length ? (
              messages.map((m) => (
                <p key={m.id} className={m.sender === user?.id ? "mine" : ""}>
                  <b>{m.sender === user?.id ? "Вы" : dm.name}</b>
                  {m.text}
                </p>
              ))
            ) : (
              <p className="muted">Напишите первое сообщение.</p>
            )}
          </div>
          <form
            className="inline-form"
            onSubmit={(e) => {
              e.preventDefault();
              safe(
                api("/messages/" + dm.id, "POST", { text: draft })
                  .then(() => {
                    setDraft("");
                    return api<any[]>("/messages/" + dm.id);
                  })
                  .then(setMessages),
              );
            }}
          >
            <input
              aria-label="Личное сообщение"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              required
              maxLength={400}
            />
            <button className="primary" aria-label="Отправить сообщение">
              <Send size={17} />
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}
function Profile({ tab }: { tab: "profile" | "character" | "settings" }) {
  const user = useStore((s) => s.user)!;
  const [historyRows, setHistory] = useState<any[]>([]);
  const [sessions, setSessions] = useState<any[]>([]);
  useEffect(() => {
    safe(api<any[]>("/history").then(setHistory));
    safe(api<any[]>("/sessions").then(setSessions));
  }, [tab]);
  const save = (body: unknown) =>
    safe(
      api("/me", "PATCH", body).then(({ user }) => {
        useStore.getState().setUser(user);
        useStore.getState().notify("Сохранено");
      }),
    );
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">ПРОСТО БУДЬ СОБОЙ</span>
          <h1>
            {tab === "character"
              ? "Твой персонаж"
              : tab === "settings"
                ? "Настройки"
                : "Твой профиль"}
          </h1>
        </div>
      </div>
      <div className="profile-grid">
        <div className="panel profile-card">
          <div
            className="avatar-large"
            style={{ background: user.avatar.color + "22" }}
          >
            <div
              className="pixel-person"
              style={{ "--avatar": user.avatar.color } as React.CSSProperties}
            >
              <span className={user.avatar.hair} />
              <i />
              <b />
              <em />
              {user.avatar.hat && <strong>▰</strong>}
            </div>
          </div>
          <h2>{user.name}</h2>
          <span className="chip">
            {user.guest ? "Гостевой аккаунт" : "Житель PlayNest"}
          </span>
          <div className="stats">
            <span>
              <b>{user.games}</b>игр
            </span>
            <span>
              <b>{user.wins}</b>побед
            </span>
          </div>
          {user.wins > 0 && <p>🏆 Первая победа</p>}
        </div>
        <div className="panel">
          {tab === "character" ? (
            <>
              <h3>Создай своё настроение</h3>
              <label>Любимый цвет</label>
              <div className="color-options">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    aria-label={"Цвет " + c}
                    style={{ background: c }}
                    className={user.avatar.color === c ? "selected" : ""}
                    onClick={() =>
                      save({ avatar: { ...user.avatar, color: c } })
                    }
                  >
                    {user.avatar.color === c && <Check size={18} />}
                  </button>
                ))}
              </div>
              <label>
                Причёска
                <select
                  value={user.avatar.hair}
                  onChange={(e) =>
                    save({ avatar: { ...user.avatar, hair: e.target.value } })
                  }
                >
                  <option value="tuft">Непослушный чуб</option>
                  <option value="short">Короткая</option>
                  <option value="none">Без волос</option>
                </select>
              </label>
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={user.avatar.hat}
                  onChange={(e) =>
                    save({ avatar: { ...user.avatar, hat: e.target.checked } })
                  }
                />
                Добавить шляпу
              </label>
            </>
          ) : tab === "settings" ? (
            <>
              <h3>Уютно по-твоему</h3>
              <label>
                Тема
                <select
                  value={user.settings.theme}
                  onChange={(e) =>
                    save({
                      settings: { ...user.settings, theme: e.target.value },
                    })
                  }
                >
                  <option value="dark">Тёмный вечер</option>
                  <option value="light">Светлое утро</option>
                </select>
              </label>
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={user.settings.reducedMotion}
                  onChange={(e) =>
                    save({
                      settings: {
                        ...user.settings,
                        reducedMotion: e.target.checked,
                      },
                    })
                  }
                />
                Меньше анимаций
              </label>
              <h3>Активные сессии</h3>
              {sessions.map((s) => (
                <div className="session" key={s.id}>
                  <div>
                    {s.current ? "Это устройство" : "Другое устройство"}
                    <small>
                      {new Date(s.created).toLocaleDateString("ru")}
                    </small>
                  </div>
                  <button
                    className="text-btn"
                    onClick={() =>
                      safe(
                        api("/sessions/" + s.id, "DELETE").then(() => {
                          if (s.current)
                            return useStore
                              .getState()
                              .logout()
                              .catch(() => {
                                location.reload();
                              });
                          setSessions((x) => x.filter((v) => v.id !== s.id));
                        }),
                      )
                    }
                  >
                    Завершить
                  </button>
                </div>
              ))}
            </>
          ) : (
            <>
              <h3>Твои игровые истории</h3>
              {historyRows.length ? (
                historyRows.map((r, i) => (
                  <div className="session" key={i}>
                    <span>
                      {r.kind === "draw" ? "🎨 PlayDraw" : "💡 PlayQuiz"}
                      <small>
                        {new Date(r.created).toLocaleDateString("ru")}
                      </small>
                    </span>
                    <b>
                      {r.score} очков {r.won ? "🏆" : ""}
                    </b>
                  </div>
                ))
              ) : (
                <div className="empty">
                  <Trophy size={34} />
                  <p>Первая игровая история ещё впереди.</p>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}
function Room({ openJoin }: { openJoin: () => void }) {
  const room = useStore((s) => s.room)!;
  const user = useStore((s) => s.user)!;
  const connected = useStore((s) => s.connected);
  const typing = useStore((s) => s.typing);
  const [draft, setDraft] = useState("");
  const [manage, setManage] = useState(false);
  const [report, setReport] = useState<{ id: string; name: string } | null>(
    null,
  );
  const [reason, setReason] = useState("");
  const [custom, setCustom] = useState(false);
  const [questions, setQuestions] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const lastTyped = useRef(0);
  const owner = room.owner === user.id;
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [room.messages.length]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setManage((v) => !v);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const start = (kind: "draw" | "quiz") => safe(action("game:start", { kind }));
  return (
    <>
      <div className="room-heading">
        <div>
          <span className="eyebrow">
            <span className="live-dot" />
            {connected ? "ВЫ В КОМНАТЕ" : "ВОССТАНАВЛИВАЕМ СВЯЗЬ"}
          </span>
          <h1>{room.name}</h1>
        </div>
        <span className="chip">
          <Users size={14} />
          {room.players.length}/{room.capacity}
        </span>
        <button
          className="secondary invite"
          onClick={() =>
            safe(
              navigator.clipboard
                .writeText(location.origin + "/room/" + room.code)
                .then(() => useStore.getState().notify("Ссылка скопирована")),
            )
          }
        >
          <Copy size={15} />
          <span>Пригласить</span> {room.code}
        </button>
        <button
          className="icon-btn"
          aria-label="Управление комнатой"
          onClick={() => setManage(true)}
        >
          <MoreHorizontal />
        </button>
        <button className="text-btn" onClick={() => safe(action("room:leave"))}>
          Выйти
        </button>
      </div>
      <div className="room-layout">
        <div className="room-main">
          {room.game ? (
            <Game />
          ) : (
            <>
              <Suspense
                fallback={
                  <div className="world-loading">Готовим уютный дом…</div>
                }
              >
                <World />
              </Suspense>
              <div className="room-activity-bar">
                <span>
                  <Sparkles size={18} /> Чем займёмся?
                </span>
                <button
                  className="secondary"
                  disabled={!owner}
                  onClick={() => start("draw")}
                >
                  <Paintbrush size={16} />
                  PlayDraw
                </button>
                <button
                  className="secondary"
                  disabled={!owner}
                  onClick={() => start("quiz")}
                >
                  <Zap size={16} />
                  PlayQuiz
                </button>
                {owner && (
                  <button className="text-btn" onClick={() => setCustom(true)}>
                    Своя викторина
                  </button>
                )}
                {!owner && <small>Игру выбирает владелец</small>}
              </div>
            </>
          )}
        </div>
        <aside className="room-chat panel">
          <div className="chat-header">
            <h3>
              Ваша компания <span>{room.players.length}</span>
            </h3>
          </div>
          <div className="participants">
            {room.players.map((p) => (
              <button
                className={"participant " + (!p.online ? "offline" : "")}
                key={p.id}
                aria-label={p.name}
                onClick={() =>
                  p.id !== user.id && setReport({ id: p.id, name: p.name })
                }
                title={
                  p.id === room.owner
                    ? "Владелец комнаты"
                    : p.online
                      ? "В сети"
                      : "Переподключается"
                }
              >
                <AvatarBadge user={p} />
                <span>
                  {p.name}
                  {p.id === room.owner ? " ♛" : ""}
                </span>
              </button>
            ))}
          </div>
          <div className="chat-divider">
            <MessageCircle size={14} /> Чат комнаты
          </div>
          <div className="chat-messages" aria-live="polite">
            {!room.messages.length && (
              <div className="chat-welcome">
                <span>👋</span>
                <b>Здесь начинается общение</b>
                <p>Скажите «привет» своей компании!</p>
              </div>
            )}
            {room.messages.map((m) => (
              <div
                key={m.id}
                className={
                  "chat-message " + (m.userId === user.id ? "own" : "")
                }
              >
                <div>
                  <b>{m.name}</b>
                  <time>
                    {new Date(m.at).toLocaleTimeString("ru", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </time>
                </div>
                <p>{m.text}</p>
              </div>
            ))}
            <div ref={end} />
          </div>
          <div className="typing">{typing ? typing + " печатает…" : " "}</div>
          <form
            className="chat-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (!draft.trim()) return;
              safe(
                action("chat", { text: draft }).then(() => {
                  setDraft("");
                  return action("typing", { active: false });
                }),
              );
            }}
          >
            <input
              aria-label="Сообщение в комнату"
              placeholder={
                room.game?.kind === "draw"
                  ? "Ответ или сообщение…"
                  : "Написать сообщение…"
              }
              maxLength={400}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                if (Date.now() - lastTyped.current > 1000) {
                  lastTyped.current = Date.now();
                  safe(action("typing", { active: true }));
                }
              }}
            />
            <button
              aria-label="Отправить"
              disabled={!connected || !draft.trim()}
            >
              <Send size={17} />
            </button>
          </form>
          <div className="quick-reactions">
            {["👋", "✨", "😂", "💜", "👏"].map((v) => (
              <button key={v} onClick={() => safe(action("chat", { text: v }))}>
                {v}
              </button>
            ))}
          </div>
        </aside>
      </div>
      {manage && (
        <Modal title="Ваша комната" close={() => setManage(false)}>
          <p className="muted">
            Код приглашения: <b>{room.code}</b>. Восстановление соединения — до
            30 секунд.
          </p>
          {owner && (
            <>
              <label className="checkbox">
                <input
                  type="checkbox"
                  checked={room.private}
                  onChange={(e) =>
                    safe(
                      action("room:settings", {
                        private: e.target.checked,
                        capacity: room.capacity,
                      }),
                    )
                  }
                />
                Приватная комната
              </label>
              <label>
                Количество мест
                <select
                  value={room.capacity}
                  onChange={(e) =>
                    safe(
                      action("room:settings", {
                        private: room.private,
                        capacity: +e.target.value,
                      }),
                    )
                  }
                >
                  {[2, 3, 4, 5, 6, 7, 8].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              {room.players
                .filter((p) => p.id !== user.id)
                .map((p) => (
                  <div className="friend-row" key={p.id}>
                    <span>{p.name}</span>
                    <button
                      className="text-btn"
                      onClick={() =>
                        safe(action("room:transfer", { id: p.id }))
                      }
                    >
                      Передать права
                    </button>
                    <button
                      className="text-btn danger"
                      onClick={() => safe(action("room:kick", { id: p.id }))}
                    >
                      Исключить
                    </button>
                  </div>
                ))}
              <button
                className="secondary danger full"
                onClick={() =>
                  safe(action("room:close").then(() => setManage(false)))
                }
              >
                Закрыть комнату для всех
              </button>
            </>
          )}
          <button
            className="secondary full"
            onClick={() =>
              safe(action("room:leave").then(() => setManage(false)))
            }
          >
            Покинуть комнату
          </button>
        </Modal>
      )}
      {report && (
        <Modal title={report.name} close={() => setReport(null)}>
          <button
            className="secondary full"
            onClick={() =>
              safe(
                api("/friends", "POST", { name: report.name }).then(() =>
                  useStore.getState().notify("Заявка отправлена"),
                ),
              )
            }
          >
            Добавить в друзья
          </button>
          <button
            className="secondary danger full"
            onClick={() =>
              safe(
                api("/blocks", "POST", { id: report.id }).then(() => {
                  setReport(null);
                  useStore.getState().notify("Игрок заблокирован");
                }),
              )
            }
          >
            Заблокировать игрока
          </button>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              safe(
                api("/reports", "POST", { id: report.id, reason }).then(() => {
                  setReport(null);
                  useStore.getState().notify("Жалоба сохранена для модерации");
                }),
              );
            }}
          >
            <label>
              Причина жалобы
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
                minLength={5}
                maxLength={1000}
              />
            </label>
            <button className="primary full">Отправить жалобу</button>
          </form>
        </Modal>
      )}
      {custom && (
        <Modal title="Своя викторина" close={() => setCustom(false)}>
          <p className="muted">
            От 3 до 20 вопросов. Формат строки: вопрос | вариант 1 | вариант 2 |
            вариант 3 | вариант 4 | номер правильного ответа (1–4).
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const parsed = questions
                .trim()
                .split("\n")
                .map((line) => {
                  const [prompt, ...parts] = line
                    .split("|")
                    .map((v) => v.trim());
                  return {
                    prompt,
                    options: parts.slice(0, 4),
                    answer: Number(parts[4]) - 1,
                  };
                });
              safe(
                action("game:start", { kind: "quiz", questions: parsed }).then(
                  () => setCustom(false),
                ),
              );
            }}
          >
            <textarea
              aria-label="Вопросы викторины"
              rows={9}
              value={questions}
              onChange={(e) => setQuestions(e.target.value)}
              required
              placeholder="Сколько будет 2 + 2? | 3 | 4 | 5 | 6 | 2"
            />
            <button className="primary full">Запустить</button>
          </form>
        </Modal>
      )}
    </>
  );
}
export default function App() {
  const { user, room, toast, connected } = useStore();
  const [page, setPage] = useState("home");
  const [modal, setModal] = useState<"auth" | "create" | "join" | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [menu, setMenu] = useState(false);
  const [list, setList] = useState<RoomListing[]>([]);
  const [social, setSocial] = useState<Social | null>(null);
  const [query, setQuery] = useState("");
  const pending = useRef<(() => void) | null>(null);
  const invite = useRef(
    location.pathname.match(/^\/room\/([A-Z2-9]{6})$/)?.[1] ?? "",
  );
  const requireAuth = (fn: () => void) => {
    if (user) fn();
    else {
      pending.current = fn;
      setModal("auth");
    }
  };
  const create = () => requireAuth(() => setModal("create"));
  const join = () => requireAuth(() => setModal("join"));
  useEffect(() => {
    void api("/me")
      .then(({ user }) => {
        useStore.getState().setUser(user);
        if (user) useStore.getState().connect();
      })
      .catch((e) => useStore.getState().notify(e.message))
      .finally(() => setLoaded(true));
  }, []);
  useEffect(() => {
    if (!connected || !invite.current) return;
    safe(action("room:join", { code: invite.current }));
    invite.current = "";
  }, [connected]);
  useEffect(() => {
    if (!connected || !pending.current || modal === "auth") return;
    const fn = pending.current;
    pending.current = null;
    fn();
  }, [connected, modal]);
  useEffect(() => {
    setPage((prev) => (room ? "room" : prev === "room" ? "home" : prev));
  }, [room?.code]);
  useEffect(() => {
    document.documentElement.dataset.theme = user?.settings.theme ?? "dark";
    document.documentElement.dataset.motion = user?.settings.reducedMotion
      ? "reduced"
      : "full";
  }, [user?.settings]);
  const refresh = () => {
    if (user) {
      safe(api<RoomListing[]>("/rooms").then(setList));
      safe(api<Social>("/social").then(setSocial));
    }
  };
  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 7000);
    return () => clearInterval(t);
  }, [user?.id, page, room?.code]);
  const nav = (p: string) => {
    setPage(p);
    setMenu(false);
  };
  const play = (kind: "draw" | "quiz") =>
    requireAuth(() => {
      if (!room) setModal("create");
      else {
        setPage("room");
        safe(action("game:start", { kind }));
      }
    });
  return (
    <div className={"app " + (menu ? "menu-open" : "")}>
      <aside className="sidebar">
        <a
          href="/"
          className="brand"
          onClick={(e) => {
            e.preventDefault();
            nav("home");
          }}
        >
          <span className="brand-icon">
            <Gamepad2 size={26} />
          </span>
          PlayNest<span className="alpha">ALPHA</span>
        </a>
        <span className="nav-caption">ТВОЁ ПРОСТРАНСТВО</span>
        <nav>
          {sections.map(([key, title, Icon]) => (
            <button
              key={key}
              className={page === key ? "active" : ""}
              onClick={() => nav(key)}
            >
              <Icon size={19} />
              {title}
              {key === "play" && <span className="nav-new">NEW</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="invite-card">
            <div className="invite-card-icon">✦</div>
            <b>Вместе — лучше</b>
            <p>
              Собери свою компанию.
              <br />
              Остальное уже здесь.
            </p>
            <button onClick={create}>
              Создать комнату
              <Plus size={15} />
            </button>
          </div>
          <button
            className={page === "settings" ? "utility active" : "utility"}
            onClick={() => requireAuth(() => nav("settings"))}
          >
            <Settings size={18} />
            Настройки
          </button>
          <button className="utility" onClick={() => nav("news")}>
            <CircleHelp size={18} />О проекте <span className="tiny-dot" />
          </button>
          <div className="sidebar-footer">
            <span className="live-dot" />
            PlayNest v0.1 Alpha
          </div>
        </div>
      </aside>
      <div className="app-body">
        <header className="topbar">
          <button
            className="icon-btn mobile-menu"
            aria-label="Меню"
            onClick={() => setMenu(!menu)}
          >
            <Menu />
          </button>
          <div className="breadcrumb">
            Твоё место для хороших моментов<span>/</span>
            <b>
              {room && page === "room"
                ? "Комната"
                : (sections.find((s) => s[0] === page)?.[1] ?? "PlayNest")}
            </b>
          </div>
          <div className="topbar-right">
            {room && page !== "room" && (
              <button className="secondary" onClick={() => nav("room")}>
                В комнату
              </button>
            )}
            <span className="alpha-status">
              <span className="live-dot" />
              {user
                ? connected
                  ? "На связи"
                  : "Подключение…"
                : "Сделано для друзей"}
            </span>
            <button
              className="icon-btn"
              aria-label="Новости"
              onClick={() => nav("news")}
            >
              <Bell size={18} />
              <i className="notification-dot" />
            </button>
            <span className="topbar-divider" />
            {user ? (
              <>
                <button className="account" onClick={() => nav("profile")}>
                  <AvatarBadge user={user} />
                  <span>
                    {user.name}
                    <small>{user.guest ? "В гостях" : "В сети"}</small>
                  </span>
                  <ChevronDown size={14} />
                </button>
                <button
                  className="icon-btn logout"
                  aria-label="Выйти из аккаунта"
                  onClick={() => safe(useStore.getState().logout())}
                >
                  <LogOut size={17} />
                </button>
              </>
            ) : (
              <button
                className="secondary login"
                onClick={() => setModal("auth")}
              >
                Войти <ArrowRight size={15} />
              </button>
            )}
          </div>
        </header>
        <main>
          {!loaded ? (
            <div className="loading">Устраиваемся поудобнее…</div>
          ) : room && page === "room" ? (
            <Room openJoin={join} />
          ) : page === "friends" ? (
            <SocialPanel requireAuth={requireAuth} />
          ) : ["profile", "character", "settings"].includes(page) ? (
            user ? (
              <Profile tab={page as "profile" | "character" | "settings"} />
            ) : (
              <div className="empty panel">
                <UserRound size={40} />
                <h2>Покажи свой характер</h2>
                <p>Войди, чтобы настроить персонажа и сохранять результаты.</p>
                <button className="primary" onClick={() => setModal("auth")}>
                  Присоединиться
                </button>
              </div>
            )
          ) : page === "rooms" ? (
            <>
              <div className="page-heading">
                <div>
                  <span className="eyebrow">ВСТРЕТИМСЯ ЗДЕСЬ</span>
                  <h1>Комнаты</h1>
                  <p>Найди компанию или создай свой уютный уголок.</p>
                </div>
                <button className="primary" onClick={create}>
                  <Plus size={17} />
                  Создать комнату
                </button>
              </div>
              <div className="room-search">
                <Search size={18} />
                <input
                  aria-label="Найти комнату"
                  placeholder="Найти комнату…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <button className="secondary" onClick={join}>
                  Войти по коду
                </button>
              </div>
              <div className="public-rooms">
                {list
                  .filter((r) =>
                    r.name.toLowerCase().includes(query.toLowerCase()),
                  )
                  .map((r) => (
                    <div className="panel room-listing" key={r.code}>
                      <span className="room-icon">🏠</span>
                      <div>
                        <h3>{r.name}</h3>
                        <small>
                          {r.count}/{r.capacity} игроков ·{" "}
                          {r.activity === "house"
                            ? "В доме"
                            : r.activity === "draw"
                              ? "PlayDraw"
                              : "PlayQuiz"}
                        </small>
                      </div>
                      <button
                        className="secondary"
                        disabled={
                          r.count >= r.capacity || r.activity !== "house"
                        }
                        onClick={() =>
                          requireAuth(() =>
                            safe(action("room:join", { code: r.code })),
                          )
                        }
                      >
                        Войти
                        <ArrowRight size={15} />
                      </button>
                    </div>
                  ))}
              </div>
              {!list.length && (
                <div className="empty panel">
                  <DoorOpen size={36} />
                  <h3>
                    {user ? "Первый дом ждёт хозяев" : "Найдём твою компанию"}
                  </h3>
                  <p>
                    {user
                      ? "Публичных комнат пока нет. Создайте свою или войдите по коду."
                      : "Войдите, чтобы увидеть публичные комнаты."}
                  </p>
                  <button
                    className="primary"
                    onClick={user ? create : () => setModal("auth")}
                  >
                    {user ? "Создать комнату" : "Войти"}
                  </button>
                </div>
              )}
            </>
          ) : page === "news" ? (
            <>
              <div className="page-heading">
                <div>
                  <span className="eyebrow">МАЛЕНЬКИЕ ШАГИ, БОЛЬШОЙ МИР</span>
                  <h1>Привет, это PlayNest</h1>
                  <p>Your Place to Play.</p>
                </div>
              </div>
              <article className="panel news-article">
                <span className="chip">5 декабря 2026 · v0.1 Alpha</span>
                <h2>Место, где хочется остаться</h2>
                <p>
                  PlayNest — браузерный дом для друзей. Создайте комнату,
                  поделитесь ссылкой и играйте вместе. Здесь работают общий
                  3D-дом, текстовый чат, рисование и викторины.
                </p>
                <h3>Что важно знать об Alpha</h3>
                <p>
                  Комнаты живут в памяти сервера; перезапуск завершает их.
                  Аккаунты, настройки и результаты сохраняются в SQLite. Гостю
                  нужна текущая сессия для доступа к своему профилю. Голосовой
                  чат ещё не включён.
                </p>
                <h3>Забота о компании</h3>
                <p>
                  Не публикуйте личные данные в чате. Нажмите на участника,
                  чтобы заблокировать его или оставить жалобу. Жалобы
                  сохраняются для ручной модерации владельцем сервера;
                  мгновенного ответа модератора нет.
                </p>
                <h3>Дальше — больше</h3>
                <p>
                  PlayBoard, гонки, прятки, групповые активности и расширенная
                  кастомизация находятся в дорожной карте.
                </p>
                <a
                  className="text-link"
                  href="https://github.com/tatogart/PlayNest"
                  target="_blank"
                  rel="noreferrer"
                >
                  Проект на GitHub <ArrowRight size={15} />
                </a>
              </article>
            </>
          ) : (
            <>
              <div className="page-heading">
                <div>
                  <span className="eyebrow">ХОРОШИЙ ДЕНЬ, ЧТОБЫ ПОИГРАТЬ</span>
                  <h1>
                    {page === "home" ? (
                      <>
                        Привет{user ? ", " + user.name : ""}
                        <span className="hello-hand"> ✌️</span>
                      </>
                    ) : page === "activities" ? (
                      "Маленькие игры. Большие эмоции."
                    ) : (
                      "Во что поиграем?"
                    )}
                  </h1>
                  <p>Твои друзья. Твой мир. Ваши истории.</p>
                </div>
                <span className="date-chip">
                  <span className="live-dot" />
                  Твоя уютная игровая вселенная
                </span>
              </div>
              {page === "home" && (
                <>
                  <section className="hero">
                    <div className="hero-copy">
                      <span className="hero-pill">
                        <Sparkles size={13} />
                        ДАЛЬШЕ — ТОЛЬКО ВМЕСТЕ
                      </span>
                      <h2>
                        Хорошие моменты
                        <br />
                        начинаются <em>здесь.</em>
                      </h2>
                      <p>
                        Место, где можно быть собой, собирать друзей
                        <br className="desktop-break" /> и превращать обычный
                        вечер в маленькое приключение.
                      </p>
                      <div className="hero-actions">
                        <button className="primary" onClick={create}>
                          <Plus size={18} />
                          Создать комнату
                        </button>
                        <button className="hero-secondary" onClick={join}>
                          Войти по коду
                          <ArrowRight size={16} />
                        </button>
                      </div>
                      <div className="hero-footnote">
                        <span className="mini-avatars">
                          <i>☺</i>
                          <i>✦</i>
                          <i>◡</i>
                        </span>
                        <span>До 8 друзей. Один уютный дом.</span>
                      </div>
                    </div>
                    <div className="hero-visual">
                      <img
                        src="/house.svg"
                        alt="Уютный изометрический дом PlayNest с диваном, игровым столом и друзьями"
                      />
                      <div className="floating-label label-top">
                        <span>🏠</span>Ваш дом вдали от дома
                      </div>
                      <div className="floating-label label-bottom">
                        <span className="live-dot" />
                        Здесь хорошо быть вместе
                      </div>
                    </div>
                    <span className="hero-orbit" />
                  </section>
                  <div className="quick-grid">
                    <button className="quick-card" onClick={create}>
                      <span className="quick-icon purple">
                        <Plus size={23} />
                      </span>
                      <span>
                        <b>Своя комната</b>
                        <small>Ваши правила. Ваша компания.</small>
                      </span>
                      <ChevronRight size={18} />
                    </button>
                    <button className="quick-card" onClick={join}>
                      <span className="quick-icon mint">
                        <ArrowDownLeft size={23} />
                      </span>
                      <span>
                        <b>Уже ждут друзья?</b>
                        <small>Присоединяйся по коду комнаты.</small>
                      </span>
                      <ChevronRight size={18} />
                    </button>
                  </div>
                </>
              )}
              <div className="dashboard-grid">
                <div>
                  <div className="section-heading">
                    <h2>
                      Выбирай настроение <span>✦</span>
                    </h2>
                    {page === "home" && (
                      <button
                        className="text-btn"
                        onClick={() => nav("activities")}
                      >
                        Все активности
                        <ArrowRight size={15} />
                      </button>
                    )}
                  </div>
                  <Activities play={play} />
                  {page === "home" && (
                    <div className="update-banner">
                      <span className="update-icon">
                        <Sparkles size={22} />
                      </span>
                      <div>
                        <span className="eyebrow">МЫ ТОЛЬКО НАЧИНАЕМ</span>
                        <h3>Маленький мир становится больше</h3>
                        <p>
                          Знакомьтесь с PlayNest Alpha — и создавайте первые
                          истории.
                        </p>
                      </div>
                      <button className="secondary" onClick={() => nav("news")}>
                        Что нового
                        <ArrowRight size={15} />
                      </button>
                    </div>
                  )}
                </div>
                <aside className="friends-widget panel">
                  <div className="section-heading">
                    <h3>
                      Друзья рядом{" "}
                      <span className="count">
                        {social?.friends.filter((f) => f.online).length ?? 0}
                      </span>
                    </h3>
                    <button
                      className="icon-btn"
                      aria-label="Добавить друзей"
                      onClick={() => nav("friends")}
                    >
                      <Plus size={17} />
                    </button>
                  </div>
                  {social?.friends.filter((f) => f.online).length ? (
                    <div className="widget-friends">
                      {social.friends
                        .filter((f) => f.online)
                        .slice(0, 4)
                        .map((f) => (
                          <button key={f.id} onClick={() => nav("friends")}>
                            <AvatarBadge user={f} />
                            <span>
                              {f.name}
                              <small>
                                <span className="live-dot" />В сети
                              </small>
                            </span>
                            <MessageCircle size={16} />
                          </button>
                        ))}
                    </div>
                  ) : (
                    <div className="friends-empty">
                      <div className="friends-orbit">
                        <Users size={30} />
                        <span>✦</span>
                      </div>
                      <b>Твоя компания — рядом</b>
                      <p>
                        Добавь друзей, чтобы видеть,
                        <br />
                        кто готов к приключениям.
                      </p>
                      <button
                        className="secondary full"
                        onClick={() => requireAuth(() => nav("friends"))}
                      >
                        <Plus size={15} />
                        Пригласить друзей
                      </button>
                    </div>
                  )}
                  <div className="friend-tip">
                    <Shield size={17} />
                    <span>
                      Своя компания.
                      <br />
                      Без лишнего шума.
                    </span>
                  </div>
                </aside>
              </div>
            </>
          )}
          {!room && (
            <footer className="main-footer">
              <span>Сделано для тех, кому хорошо вместе.</span>
              <span>
                YOUR PLACE TO PLAY <i>✦</i>
              </span>
            </footer>
          )}
        </main>
      </div>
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
      {modal === "join" && (
        <JoinRoom close={() => setModal(null)} initial={invite.current} />
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
          <button
            aria-label="Скрыть уведомление"
            onClick={() => useStore.getState().notify("")}
          >
            <X size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
