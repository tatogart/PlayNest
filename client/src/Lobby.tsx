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
          Компания собирается<span className="waiting-dots">...</span>
        </h2>
        <p>Занимайте места. Сейчас будет весело.</p>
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
                  ? "Переподключается"
                  : p.ready
                    ? "✓ Готов к игре"
                    : "Выбирает носки…"}
              </small>
            </div>
          ) : (
            <div className="lobby-seat empty-seat" key={i}>
              <div className="empty-avatar">+</div>
              <b>Место для друга</b>
              <small>Пока свободно</small>
            </div>
          );
        })}
      </div>
      <div className="lobby-controls">
        <div className="lobby-game-select">
          <label>Сегодня в программе</label>
          <div className="activity-select">
            {(["draw", "quiz"] as const).map((kind) => (
              <button
                key={kind}
                aria-label={
                  kind === "draw" ? "Выбрать PlayDraw" : "Выбрать PlayQuiz"
                }
                aria-pressed={settings.activity === kind}
                disabled={!owner}
                onClick={() => update({ activity: kind })}
              >
                <PixelIcon kind={kind === "draw" ? "news" : "star"} size={30} />
                <span>
                  <b>{kind === "draw" ? "PlayDraw" : "PlayQuiz"}</b>
                  <small>
                    {kind === "draw"
                      ? "Рисуем что-то гениальное"
                      : "Включаем большие мозги"}
                  </small>
                </span>
                {settings.activity === kind && <strong>✓</strong>}
              </button>
            ))}
          </div>
        </div>
        <div className="round-settings">
          <label>
            Раундов
            <select
              aria-label="Количество раундов"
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
            На раунд
            <select
              aria-label="Время раунда"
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
                    {n} сек.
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
            {me.ready ? "✓ Я готов!" : "Я готов к игре"}
          </button>
          {owner ? (
            <button
              className="primary start-game"
              disabled={!canStart}
              onClick={() =>
                safe(action("game:start", { kind: settings.activity }))
              }
            >
              Начать игру <span>▶</span>
            </button>
          ) : (
            <p>Владелец нажмёт «Начать», когда все будут готовы.</p>
          )}
        </div>
        <p className="lobby-hint">
          {online.length < 2
            ? "Пригласите хотя бы одного друга — игры лучше вдвоём."
            : online.every((p) => p.ready)
              ? "Все в сборе. Время нажимать большую кнопку!"
              : "Ждём зелёных галочек у вашей компании."}
        </p>
        {owner && (
          <button className="text-btn custom-quiz" onClick={custom}>
            + Загрузить свои вопросы для PlayQuiz
          </button>
        )}
      </div>
    </section>
  );
}
