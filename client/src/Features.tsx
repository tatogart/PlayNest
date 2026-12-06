import { GAME_APPS } from "./apps";
import { t, useLocale } from "./locale";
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
import { PixelIcon } from "./PixelIcon";
import { Lobby } from "./Lobby";
import { useDesktop } from "./desktop";
import type { RoomListing, Social, User } from "../../shared/src/types";
import { COLORS } from "../../shared/src/types";
const World = lazy(() => import("./World"));
export function AvatarBadge({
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
      <span className="pixel-face">
        <i />
        <b />
      </span>
    </span>
  );
}
export function Modal({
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
          <button
            className="icon-btn"
            aria-label={t("Закрыть")}
            onClick={close}
          >
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
export function SocialPanel({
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
          <span className="eyebrow">{t("ВАША КОМПАНИЯ")}</span>
          <h1>{t("Друзья")}</h1>
          <p>{t("Хорошие игры начинаются с хорошей компании.")}</p>
        </div>
      </div>
      <div className="panel social-panel">
        <h3>{t("Найти друга")}</h3>
        <form
          className="inline-form"
          onSubmit={(e) => {
            e.preventDefault();
            requireAuth(() =>
              safe(
                api("/friends", "POST", { name }).then(() => {
                  setName("");
                  refresh();
                  useStore
                    .getState()
                    .notify(t("Заявка отправлена или принята"));
                }),
              ),
            );
          }}
        >
          <input
            aria-label={t("Никнейм друга")}
            placeholder={t("Никнейм друга")}
            value={name}
            onChange={(e) => setName(e.target.value)}
            minLength={3}
            maxLength={20}
            required
          />
          <button className="primary">{t("Добавить")}</button>
        </form>
        {data?.incoming.map((f) => (
          <div className="friend-row" key={f.id}>
            <span>
              {f.name}
              {t(" хочет подружиться")}
            </span>
            <button
              className="secondary"
              onClick={() =>
                safe(api("/friends", "POST", { name: f.name }).then(refresh))
              }
            >
              {t(" Принять ")}
            </button>
            <button
              className="icon-btn"
              aria-label={t("Отклонить")}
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
            <span>
              {t("Заявка для ")}
              {f.name}
              {t(" отправлена")}
            </span>
            <button
              className="text-btn"
              onClick={() =>
                safe(api("/friends/" + f.id, "DELETE").then(refresh))
              }
            >
              {t(" Отменить ")}
            </button>
          </div>
        ))}
        {data?.friends.length ? (
          data.friends.map((f) => (
            <div className="friend-row" key={f.id}>
              <AvatarBadge user={f} />
              <div>
                <b>{f.name}</b>
                <small>{f.online ? t("В сети") : t("Не в сети")}</small>
              </div>
              <button className="secondary" onClick={() => setDm(f)}>
                <MessageCircle size={16} />
                {t(" Написать ")}
              </button>
              <button
                className="text-btn"
                onClick={() =>
                  safe(api("/friends/" + f.id, "DELETE").then(refresh))
                }
              >
                {t(" Удалить ")}
              </button>
            </div>
          ))
        ) : (
          <div className="empty">
            <Users size={34} />
            <h3>{t("Всё начинается с «привет»")}</h3>
            <p>{t("Добавьте друга по никнейму и пригласите его в комнату.")}</p>
          </div>
        )}
        {data?.blocked.map((f) => (
          <div className="friend-row" key={f.id}>
            <span>
              {f.name}
              {t(" заблокирован")}
            </span>
            <button
              className="text-btn"
              onClick={() =>
                safe(api("/blocks/" + f.id, "DELETE").then(refresh))
              }
            >
              {t(" Разблокировать ")}
            </button>
          </div>
        ))}
      </div>
      {dm && (
        <Modal title={t("Сообщения · ") + dm.name} close={() => setDm(null)}>
          <div className="dm-messages">
            {messages.length ? (
              messages.map((m) => (
                <p key={m.id} className={m.sender === user?.id ? "mine" : ""}>
                  <b>{m.sender === user?.id ? t("Вы") : dm.name}</b>
                  {m.text}
                </p>
              ))
            ) : (
              <p className="muted">{t("Напишите первое сообщение.")}</p>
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
              aria-label={t("Личное сообщение")}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              required
              maxLength={400}
            />
            <button className="primary" aria-label={t("Отправить сообщение")}>
              <Send size={17} />
            </button>
          </form>
        </Modal>
      )}
    </>
  );
}
export function Profile({
  tab,
}: {
  tab: "profile" | "character" | "settings";
}) {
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
        useStore.getState().notify(t("Сохранено"));
      }),
    );
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">{t("ПРОСТО БУДЬ СОБОЙ")}</span>
          <h1>
            {tab === "character"
              ? t("Твой персонаж")
              : tab === "settings"
                ? t("Настройки")
                : t("Твой профиль")}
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
            {user.guest ? t("Гостевой аккаунт") : t("Житель PlayNest")}
          </span>
          <div className="stats">
            <span>
              <b>{user.games}</b>
              {t("игр ")}
            </span>
            <span>
              <b>{user.wins}</b>
              {t("побед ")}
            </span>
          </div>
          {user.wins > 0 && <p>{t("🏆 Первая победа")}</p>}
        </div>
        <div className="panel">
          {tab === "character" ? (
            <>
              <h3>{t("Создай своё настроение")}</h3>
              <label>{t("Любимый цвет")}</label>
              <div className="color-options">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    aria-label={t("Цвет ") + c}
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
                {t(" Причёска ")}
                <select
                  value={user.avatar.hair}
                  onChange={(e) =>
                    save({ avatar: { ...user.avatar, hair: e.target.value } })
                  }
                >
                  <option value="tuft">{t("Непослушный чуб")}</option>
                  <option value="short">{t("Короткая")}</option>
                  <option value="none">{t("Без волос")}</option>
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
                {t(" Добавить шляпу ")}
              </label>
            </>
          ) : tab === "settings" ? (
            <>
              <h3>{t("Уютно по-твоему")}</h3>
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
                {t(" Меньше анимаций ")}
              </label>
              <h3>{t("Активные сессии")}</h3>
              {sessions.map((s) => (
                <div className="session" key={s.id}>
                  <div>
                    {s.current ? t("Это устройство") : t("Другое устройство")}
                    <small>
                      {new Date(s.created).toLocaleDateString(
                        useLocale.getState().language,
                      )}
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
                    {t(" Завершить ")}
                  </button>
                </div>
              ))}
            </>
          ) : (
            <>
              <h3>{t("Твои игровые истории")}</h3>
              {historyRows.length ? (
                historyRows.map((r, i) => (
                  <div className="session" key={i}>
                    <span>
                      {GAME_APPS.find((g) => g.id === r.kind)?.name ?? r.kind}
                      <small>
                        {new Date(r.created).toLocaleDateString(
                          useLocale.getState().language,
                        )}
                      </small>
                    </span>
                    <b>
                      {r.score}
                      {t(" очков ")}
                      {r.won ? "🏆" : ""}
                    </b>
                  </div>
                ))
              ) : (
                <div className="empty">
                  <Trophy size={34} />
                  <p>{t("Первая игровая история ещё впереди.")}</p>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}
export function Room({ openJoin }: { openJoin: () => void }) {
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
      if (
        e.key === "Escape" &&
        useDesktop.getState().active === "room" &&
        !document.querySelector('[role="dialog"],.start-menu,.sound-tray')
      )
        setManage((v) => !v);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  return (
    <>
      <div className="room-heading">
        <div>
          <span className="eyebrow">
            <span className="live-dot" />
            {connected ? t("ВЫ В КОМНАТЕ") : t("ВОССТАНАВЛИВАЕМ СВЯЗЬ")}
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
                .then(() =>
                  useStore.getState().notify(t("Ссылка скопирована")),
                ),
            )
          }
        >
          <Copy size={15} />
          <span>{t("Пригласить")}</span> {room.code}
        </button>
        <button
          className="icon-btn"
          aria-label={t("Управление комнатой")}
          onClick={() => setManage(true)}
        >
          <MoreHorizontal />
        </button>
        <button className="text-btn" onClick={() => safe(action("room:leave"))}>
          {t(" Выйти ")}
        </button>
      </div>
      <div className="room-layout">
        <div className="room-main">
          {room.game ? (
            <Game />
          ) : (
            <>
              <Lobby custom={() => setCustom(true)} />
            </>
          )}
        </div>
        <aside className="room-chat panel">
          <div className="chat-header">
            <h3>
              {t(" Ваша компания ")}
              <span>{room.players.length}</span>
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
                    ? t("Владелец комнаты")
                    : p.online
                      ? t("В сети")
                      : t("Переподключается")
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
            <MessageCircle size={14} />
            {t(" Чат комнаты ")}
          </div>
          <div className="chat-messages" aria-live="polite">
            {!room.messages.length && (
              <div className="chat-welcome">
                <span>👋</span>
                <b>{t("Здесь начинается общение")}</b>
                <p>{t("Скажите «привет» своей компании!")}</p>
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
                    {new Date(m.at).toLocaleTimeString(
                      useLocale.getState().language,
                      {
                        hour: "2-digit",
                        minute: "2-digit",
                      },
                    )}
                  </time>
                </div>
                <p>{m.text}</p>
              </div>
            ))}
            <div ref={end} />
          </div>
          <div className="typing">
            {typing ? typing + t(" печатает…") : " "}
          </div>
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
              aria-label={t("Сообщение в комнату")}
              placeholder={
                room.game?.kind === "draw"
                  ? t("Ответ или сообщение…")
                  : t("Написать сообщение…")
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
              aria-label={t("Отправить")}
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
        <Modal title={t("Ваша комната")} close={() => setManage(false)}>
          <p className="muted">
            {t(" Код приглашения: ")}
            <b>{room.code}</b>
            {t(". Восстановление соединения — до 30 секунд. ")}
          </p>
          {owner && (
            <>
              <p className="muted">
                {t("Приватная комната · доступ только по приглашению")}
              </p>
              <label>
                {t(" Количество мест ")}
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
                      {t(" Передать права ")}
                    </button>
                    <button
                      className="text-btn danger"
                      onClick={() => safe(action("room:kick", { id: p.id }))}
                    >
                      {t(" Исключить ")}
                    </button>
                  </div>
                ))}
              <button
                className="secondary danger full"
                onClick={() =>
                  safe(action("room:close").then(() => setManage(false)))
                }
              >
                {t(" Закрыть комнату для всех ")}
              </button>
            </>
          )}
          <button
            className="secondary full"
            onClick={() =>
              safe(action("room:leave").then(() => setManage(false)))
            }
          >
            {t(" Покинуть комнату ")}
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
                  useStore.getState().notify(t("Заявка отправлена")),
                ),
              )
            }
          >
            {t(" Добавить в друзья ")}
          </button>
          <button
            className="secondary full"
            onClick={() =>
              safe(
                api<any[]>("/mutes")
                  .then((list) =>
                    api("/mutes", "POST", {
                      id: report.id,
                      muted: !list.some((m) => m.id === report.id),
                    }),
                  )
                  .then(() =>
                    useStore
                      .getState()
                      .notify(t("Настройка сообщений обновлена")),
                  ),
              )
            }
          >
            {t("Отключить / включить сообщения")}
          </button>
          <button
            className="secondary danger full"
            onClick={() =>
              safe(
                api("/blocks", "POST", { id: report.id }).then(() => {
                  setReport(null);
                  useStore.getState().notify(t("Игрок заблокирован"));
                }),
              )
            }
          >
            {t(" Заблокировать игрока ")}
          </button>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              safe(
                api("/reports", "POST", { id: report.id, reason }).then(() => {
                  setReport(null);
                  useStore
                    .getState()
                    .notify(t("Жалоба сохранена для модерации"));
                }),
              );
            }}
          >
            <label>
              {t(" Причина жалобы ")}
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
                minLength={5}
                maxLength={1000}
              />
            </label>
            <button className="primary full">{t("Отправить жалобу")}</button>
          </form>
        </Modal>
      )}
      {custom && (
        <Modal title={t("Своя викторина")} close={() => setCustom(false)}>
          <p className="muted">
            {t(
              " От 3 до 20 вопросов. Формат строки: вопрос | вариант 1 | вариант 2 | вариант 3 | вариант 4 | номер правильного ответа (1–4). ",
            )}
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
              aria-label={t("Вопросы викторины")}
              rows={9}
              value={questions}
              onChange={(e) => setQuestions(e.target.value)}
              required
              placeholder={t("Сколько будет 2 + 2? | 3 | 4 | 5 | 6 | 2")}
            />
            <button className="primary full">{t("Запустить")}</button>
          </form>
        </Modal>
      )}
    </>
  );
}
