import { playSound } from "./sound";
import { useStore } from "./store";
import { GAME_APPS } from "./apps";
import { L, t } from "./locale";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  useDesktop,
  constrainWindow,
  WINDOW_TITLES,
  type DesktopWindow,
} from "./desktop";
import { PixelIcon } from "./PixelIcon";
export default function OSWindow({
  window: w,
  children,
  onClose,
}: {
  window: DesktopWindow;
  children: ReactNode;
  onClose?: () => void;
}) {
  const { active, focus, minimize, close, move } = useDesktop();
  const kind = useStore((s) => s.room?.game?.kind);
  const phase = useStore((s) => s.room?.game?.phase);
  const connected = useStore((s) => s.connected);
  const title =
    w.id === "room" && kind
      ? (GAME_APPS.find((a) => a.id === kind)?.name ?? WINDOW_TITLES[w.id])
      : WINDOW_TITLES[w.id];
  const drag = useRef<{
    pointer: number;
    startX: number;
    startY: number;
    x: number;
    y: number;
  } | null>(null);
  const [position, setPosition] = useState<{ x: number; y: number } | null>(
    null,
  );
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (w.id === "room")
      ref.current?.querySelector(".window-content")?.scrollTo({ top: 0 });
  }, [w.id, kind, phase]);
  const current = position ?? w;
  return (
    <section
      ref={ref}
      role="region"
      aria-label={title}
      data-window={w.id}
      className={
        "os-window " +
        (active === w.id ? "is-active" : "is-inactive") +
        " window-" +
        w.id
      }
      hidden={w.minimized}
      style={{
        left: current.x,
        top: current.y,
        width: w.width,
        height: w.height,
        zIndex: 10 + w.order,
      }}
      onPointerDown={() => {
        if (active !== w.id) focus(w.id);
      }}
      onFocusCapture={() => {
        if (active !== w.id) focus(w.id);
      }}
    >
      <header
        className="window-titlebar"
        onPointerDown={(e) => {
          if (
            (e.target as HTMLElement).closest("button") ||
            window.innerWidth <= 760
          )
            return;
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = {
            pointer: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            x: w.x,
            y: w.y,
          };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || d.pointer !== e.pointerId) return;
          const next = constrainWindow(
            {
              ...w,
              x: d.x + e.clientX - d.startX,
              y: d.y + e.clientY - d.startY,
            },
            window.innerWidth,
            window.innerHeight,
          );
          setPosition({ x: next.x, y: next.y });
        }}
        onPointerUp={(e) => {
          if (!drag.current) return;
          const d = drag.current;
          drag.current = null;
          const next = constrainWindow(
            {
              ...w,
              x: d.x + e.clientX - d.startX,
              y: d.y + e.clientY - d.startY,
            },
            window.innerWidth,
            window.innerHeight,
          );
          move(w.id, next.x, next.y);
          setPosition(null);
        }}
        onPointerCancel={() => {
          drag.current = null;
          setPosition(null);
        }}
      >
        <PixelIcon
          kind={
            w.id === "room"
              ? "friends"
              : w.id === "welcome"
                ? "logo"
                : w.id === "settings"
                  ? "settings"
                  : w.id === "activities"
                    ? "games"
                    : "network"
          }
          size={18}
        />
        <span>{title}</span>
        <div className="window-actions">
          <button
            aria-label={t("Свернуть ") + title}
            onClick={() => {
              minimize(w.id);
              playSound("minimize");
            }}
          >
            _
          </button>
          <button
            aria-label={t("Закрыть ") + title}
            onClick={() => {
              playSound("close");
              if (onClose) onClose();
              else close(w.id);
            }}
          >
            ×
          </button>
        </div>
      </header>
      <div className="window-content">{children}</div>
      <footer className="window-status">
        <span>
          {connected
            ? L("Подключено", "Connected")
            : L("Не подключено", "Offline")}
        </span>
        <i>▧</i>
      </footer>
    </section>
  );
}
