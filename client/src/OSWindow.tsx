import { useRef, useState, type ReactNode } from "react";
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
  const current = position ?? w;
  return (
    <section
      ref={ref}
      role="region"
      aria-label={WINDOW_TITLES[w.id]}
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
        <span>{WINDOW_TITLES[w.id]}</span>
        <div className="window-actions">
          <button
            aria-label={"Свернуть " + WINDOW_TITLES[w.id]}
            onClick={() => minimize(w.id)}
          >
            _
          </button>
          <button
            aria-label={"Закрыть " + WINDOW_TITLES[w.id]}
            onClick={() => {
              if (onClose) onClose();
              else close(w.id);
            }}
          >
            ×
          </button>
        </div>
      </header>
      <div className="window-menubar">
        <span>PlayNest OS</span>
        <span>{w.id === "room" ? "party.exe" : "Your Place to Play."}</span>
        <b>✦</b>
      </div>
      <div className="window-content">{children}</div>
      <footer className="window-status">
        <span>
          {w.id === "room"
            ? "С друзьями любое место — своё."
            : "Работает на хорошей компании"}
        </span>
        <span>PN • 01</span>
        <i>▧</i>
      </footer>
    </section>
  );
}
