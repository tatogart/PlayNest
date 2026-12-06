import { L, t } from "./locale";
import { GAME_APPS } from "./apps";
import { useStore, action, safe } from "./store";
import { PixelIcon } from "./PixelIcon";
import type { LobbySettings } from "../../shared/src/types";
export function Lobby({ custom }: { custom: () => void }) {
  const room = useStore((s) => s.room)!;
  const user = useStore((s) => s.user)!;
  const owner = room.owner === user.id;
  const me = room.players.find((p) => p.id === user.id)!;
  const online = room.players.filter((p) => p.online);
  const canStart = owner && online.length >= 2 && online.every((p) => p.ready);
  const settings = room.lobby;
  const update = (lobby: Partial<LobbySettings>) =>
    safe(
      action("room:settings", {
        capacity: room.capacity,
        private: room.private,
        lobby: { ...settings, ...lobby },
      }),
    );
  return (
    <section className="party-lobby">
      <div className="lobby-intro">
        <span className="sticker small">MULTIPLAYER CLUB</span>
        <h2>
          {t(" Компания собирается")}
          <span className="waiting-dots">...</span>
        </h2>
        <p>{t("Занимайте места. Сейчас будет весело.")}</p>
      </div>
      <div className="lobby-seats">
        {Array.from({ length: room.capacity }, (_, i) => {
          const p = room.players[i];
          return p ? (
            <div
              className={"lobby-seat " + (p.ready ? "is-ready" : "")}
              key={p.id}
            >
              <div
                className="lobby-avatar"
                style={{ "--avatar": p.avatar.color } as React.CSSProperties}
              >
                <span className={"pixel-body hair-" + p.avatar.hair}>
                  <i />
                  <b />
                  <em />
                  {p.avatar.hat && <strong>▰</strong>}
                </span>
                <span className="seat-decoration">
                  {p.id === room.owner ? "♛" : p.ready ? "✓" : "?"}
                </span>
              </div>
              <b>{p.name}</b>
              <small>
                {!p.online
                  ? t("Переподключается")
                  : p.ready
                    ? t("✓ Готов к игре")
                    : t("Выбирает носки…")}
              </small>
            </div>
          ) : (
            <div className="lobby-seat empty-seat" key={i}>
              <div className="empty-avatar">+</div>
              <b>{t("Место для друга")}</b>
              <small>{t("Пока свободно")}</small>
            </div>
          );
        })}
      </div>
      <div className="lobby-controls">
        <div className="lobby-game-select">
          <label>{t("Сегодня в программе")}</label>
          <div className="activity-select">
            {(["draw", "quiz"] as const).map((kind) => (
              <button
                key={kind}
                aria-label={
                  kind === "draw"
                    ? t("Выбрать PlayDraw")
                    : t("Выбрать PlayQuiz")
                }
                aria-pressed={settings.activity === kind}
                disabled={!owner}
                onClick={() => update({ activity: kind })}
              >
                <PixelIcon kind={kind === "draw" ? "news" : "star"} size={30} />
                <span>
                  <b>{kind === "draw" ? "Draw.exe" : "Quiz.exe"}</b>
                  <small>
                    {kind === "draw"
                      ? t("Рисуем что-то гениальное")
                      : t("Включаем большие мозги")}
                  </small>
                </span>
                {settings.activity === kind && <strong>✓</strong>}
              </button>
            ))}
          </div>
        </div>
        <label>
          {L("Активность", "Activity")}
          <select
            aria-label="Activity"
            value={settings.activity}
            disabled={!owner}
            onChange={(e) =>
              update({ activity: e.target.value as typeof settings.activity })
            }
          >
            {GAME_APPS.filter((g) => g.ready).map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
        <div className="round-settings">
          <label>
            {t(" Раундов ")}
            <select
              aria-label={t("Количество раундов")}
              disabled={!owner}
              value={
                settings.activity === "draw"
                  ? settings.drawRounds
                  : settings.quizRounds
              }
              onChange={(e) =>
                update(
                  settings.activity === "draw"
                    ? { drawRounds: +e.target.value }
                    : { quizRounds: +e.target.value },
                )
              }
            >
              {(settings.activity === "draw"
                ? [2, 3, 4, 5, 6, 7, 8]
                : [3, 4, 5, 6, 7, 8]
              ).map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <label>
            {t(" На раунд ")}
            <select
              aria-label={t("Время раунда")}
              disabled={!owner}
              value={
                settings.activity === "draw"
                  ? settings.drawSeconds
                  : settings.quizSeconds
              }
              onChange={(e) =>
                update(
                  settings.activity === "draw"
                    ? { drawSeconds: +e.target.value }
                    : { quizSeconds: +e.target.value },
                )
              }
            >
              {(settings.activity === "draw" ? [30, 60, 90] : [10, 20, 30]).map(
                (n) => (
                  <option key={n} value={n}>
                    {n}
                    {t(" сек. ")}
                  </option>
                ),
              )}
            </select>
          </label>
        </div>
        <div className="lobby-launch">
          <button
            className={"ready-button " + (me.ready ? "checked" : "")}
            onClick={() => safe(action("room:ready", { ready: !me.ready }))}
          >
            {me.ready ? t("✓ Я готов!") : t("Я готов к игре")}
          </button>
          {owner ? (
            <button
              className="primary start-game"
              disabled={!canStart}
              onClick={() =>
                safe(action("game:start", { kind: settings.activity }))
              }
            >
              {t(" Начать игру ")}
              <span>▶</span>
            </button>
          ) : (
            <p>{t("Владелец нажмёт «Начать», когда все будут готовы.")}</p>
          )}
        </div>
        <p className="lobby-hint">
          {online.length < 2
            ? t("Пригласите хотя бы одного друга — игры лучше вдвоём.")
            : online.every((p) => p.ready)
              ? t("Все в сборе. Время нажимать большую кнопку!")
              : t("Ждём зелёных галочек у вашей компании.")}
        </p>
        {owner && (
          <button className="text-btn custom-quiz" onClick={custom}>
            {t(" + Загрузить свои вопросы для PlayQuiz ")}
          </button>
        )}
      </div>
    </section>
  );
}
