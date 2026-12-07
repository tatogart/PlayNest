import { GAME_APPS } from "./apps";
import { t } from "./locale";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, Clock3, Eraser, Trophy } from "lucide-react";
import { action, safe, useStore } from "./store";
import type { Stroke } from "../../shared/src/types";
function paint(ctx: CanvasRenderingContext2D, s: Stroke) {
  ctx.strokeStyle = s.color;
  ctx.fillStyle = s.color;
  ctx.lineWidth = s.width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  s.points.forEach(([x, y], i) =>
    i ? ctx.lineTo(x * 900, y * 540) : ctx.moveTo(x * 900, y * 540),
  );
  if (s.points.length === 1) {
    ctx.arc(
      s.points[0][0] * 900,
      s.points[0][1] * 540,
      s.width / 2,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  } else ctx.stroke();
}
export default function Game() {
  const room = useStore((s) => s.room)!;
  const user = useStore((s) => s.user)!;
  const g = room.game!;
  const [now, setNow] = useState(Date.now());
  const [intro, setIntro] = useState(true);
  const [selected, setSelected] = useState<number | null>(null);
  useEffect(() => {
    setSelected(null);
    setIntro(g.phase === "playing");
    const timer = setTimeout(() => setIntro(false), 1400);
    return () => clearTimeout(timer);
  }, [g.round, g.kind, g.phase]);
  const [color, setColor] = useState("#33314d");
  const [width, setWidth] = useState(5);
  const ref = useRef<HTMLCanvasElement>(null);
  const active = useRef(false);
  const previous = useRef<[number, number]>([0, 0]);
  const pending = useRef<[number, number][]>([]);
  const drawer = g.drawer === user.id;
  const owner = room.owner === user.id;
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#fffdf8";
    ctx.fillRect(0, 0, 900, 540);
    g.strokes?.forEach((s) => paint(ctx, s));
  }, [g.strokes, g.round]);
  useEffect(() => {
    const t = setInterval(() => {
      if (pending.current.length && drawer) {
        const points = pending.current.splice(0, 49);
        pending.current = [points[points.length - 1], ...pending.current];
        if (points.length > 1)
          safe(action("game:stroke", { points, color, width }));
      }
    }, 50);
    return () => {
      clearInterval(t);
      pending.current = [];
      active.current = false;
    };
  }, [drawer, color, width, g.round]);
  const point = (
    e: React.PointerEvent<HTMLCanvasElement>,
  ): [number, number] => {
    const r = e.currentTarget.getBoundingClientRect();
    return [
      Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
      Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)),
    ];
  };
  const ranking = Object.entries(g.scores).sort((a, b) => b[1] - a[1]);
  return (
    <div className={"game-area game-" + g.kind}>
      {intro && g.phase === "playing" && (
        <div className="round-announcement" aria-live="polite">
          {t(" ✦ Раунд ")}
          {g.round} ·{" "}
          {g.kind === "draw" ? t("Кисти наготове!") : t("Вы в эфире!")} ✦
        </div>
      )}
      <div className="game-heading">
        <div>
          <span className="eyebrow">
            {g.kind === "draw"
              ? "PAINT.EXE / PLAYNEST EDITION"
              : "LIVE FROM THE PLAYNEST STUDIO"}
          </span>
          <h2>{GAME_APPS.find((a) => a.id === g.kind)?.name}</h2>
        </div>
        <div
          className={
            "timer " +
            (g.phase === "playing" && g.endsAt - now < 10000 ? "urgent" : "")
          }
        >
          <Clock3 size={17} />
          {Math.max(0, Math.ceil((g.endsAt - now) / 1000))}
          {t(" с ")}
        </div>
        <span className="chip">
          {t(" Раунд ")}
          {g.round} / {g.rounds}
        </span>
      </div>
      {g.phase === "results" ? (
        <div className="results">
          <Trophy size={54} />
          <h2>{t("Отличная игра!")}</h2>
          <p>
            {(g.notice ? t(g.notice) : null) ||
              t("Ещё один повод собраться вместе.")}
          </p>
          {ranking.map(([id, score], i) => (
            <div className="ranking" key={id}>
              <b>{i + 1}</b>
              <span>
                {room.players.find((p) => p.id === id)?.name ??
                  t("Игрок вышел")}
              </span>
              <strong>
                {score}
                {t(" очков")}
              </strong>
            </div>
          ))}
          {owner ? (
            <button
              className="primary"
              onClick={() => safe(action("game:return"))}
            >
              <ArrowLeft size={17} />
              {t(" Вернуться в лобби ")}
            </button>
          ) : (
            <p>{t("Владелец вернёт всех в лобби")}</p>
          )}
        </div>
      ) : g.kind === "draw" ? (
        <>
          <div className="editor-toolbar">
            <span>{t("✎ Кисть")}</span>
            <span>playdraw.bmp · 900 × 540 px</span>
          </div>
          <div className="draw-word">
            {drawer ? (
              <>
                {t(" Ваше слово: ")}
                <strong data-testid="secret-word">{g.word}</strong>
                <small>{t("Нарисуйте его, не используя буквы")}</small>
              </>
            ) : (
              <>
                {t(" Угадайте слово: ")}
                <strong className="word-mask">{g.mask}</strong>
                <small>{t("Напишите ответ в чат комнаты")}</small>
              </>
            )}
          </div>
          <canvas
            ref={ref}
            width={900}
            height={540}
            className={"draw-canvas " + (drawer ? "can-draw" : "")}
            aria-label={t("Холст PlayDraw")}
            onPointerDown={(e) => {
              if (!drawer || now >= g.endsAt) return;
              active.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
              const p = point(e);
              previous.current = p;
              pending.current = [p];
              safe(action("game:stroke", { points: [p], color, width }));
            }}
            onPointerMove={(e) => {
              if (!active.current || !drawer) return;
              const p = point(e);
              const ctx = ref.current!.getContext("2d")!;
              paint(ctx, { points: [previous.current, p], color, width });
              previous.current = p;
              pending.current.push(p);
            }}
            onPointerUp={() => {
              active.current = false;
              if (pending.current.length > 1)
                safe(
                  action("game:stroke", {
                    points: pending.current.splice(0, 50),
                    color,
                    width,
                  }),
                );
              pending.current = [];
            }}
            onPointerCancel={() => {
              active.current = false;
              pending.current = [];
            }}
          />
          {drawer && (
            <div className="draw-tools">
              {[
                "#33314d",
                "#9b8cff",
                "#65d7c3",
                "#f390b3",
                "#ffbd74",
                "#73b9ff",
                "#fffdf8",
              ].map((c) => (
                <button
                  key={c}
                  aria-label={t("Цвет ") + c}
                  className={color === c ? "selected" : ""}
                  style={{ background: c }}
                  onClick={() => setColor(c)}
                />
              ))}
              <input
                aria-label={t("Толщина кисти")}
                type="range"
                min="2"
                max="16"
                value={width}
                onChange={(e) => setWidth(+e.target.value)}
              />
              <button
                className="clear"
                onClick={() => safe(action("game:clear"))}
              >
                <Eraser size={17} />
                {t(" Очистить ")}
              </button>
            </div>
          )}
          <p className="game-notice">
            {g.guessed?.includes(user.id)
              ? t("✨ Вы угадали!")
              : g.notice || t("Каждый рисунок — маленькая история")}
          </p>
        </>
      ) : (
        <div className="quiz-panel">
          <span className="eyebrow">{t("ПОДУМАЕМ ВМЕСТЕ")}</span>
          <h2>{g.question ? t(g.question.prompt) : null}</h2>
          <div className="quiz-answers">
            {g.question?.options.map((option, i) => (
              <button
                key={i}
                className={selected === i ? "is-selected" : ""}
                aria-pressed={selected === i}
                disabled={
                  !g.participating ||
                  g.answered?.includes(user.id) ||
                  now >= g.endsAt
                }
                onClick={() =>
                  safe(
                    action("game:answer", { choice: i }).then(() =>
                      setSelected(i),
                    ),
                  )
                }
              >
                <b>{"ABCD"[i]}</b>
                {t(option)}
                {selected === i && <Check size={16} />}
              </button>
            ))}
          </div>
          <p>
            {g.answered?.includes(user.id)
              ? t("Ответ принят. Ждём остальных…")
              : t("Выберите один ответ. Чем быстрее, тем больше очков.")}
          </p>
          <small>
            {t(" Ответили: ")}
            {g.answered?.length ?? 0} /{" "}
            {room.players.filter((p) => p.id in g.scores).length}
          </small>
        </div>
      )}
      {g.phase === "playing" && g.participating && (
        <button
          className="text-btn leave-activity"
          onClick={() => safe(action("game:leave"))}
        >
          {t("Покинуть активность")}
        </button>
      )}
      <div className="score-strip">
        {ranking.map(([id, score]) => (
          <span key={id}>
            {room.players.find((p) => p.id === id)?.name ?? t("Игрок")}{" "}
            <b>{score}</b>
          </span>
        ))}
      </div>
    </div>
  );
}
