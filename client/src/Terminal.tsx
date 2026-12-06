import { useState } from "react";
import { L } from "./locale";
import { useStore } from "./store";
export default function Terminal() {
  const [input, setInput] = useState("");
  const [lines, setLines] = useState<string[]>([
    "PLAYNEST / HIDDEN TERMINAL",
    "help · status · who · time · clear",
  ]);
  const room = useStore((s) => s.room);
  const connected = useStore((s) => s.connected);
  return (
    <div className="secret-terminal">
      <h2>Terminal.exe</h2>
      <p>
        {L(
          "Игровая консоль. Не выполняет системные команды.",
          "Game console. Does not execute operating-system commands.",
        )}
      </p>
      <pre aria-live="polite">{lines.join("\n")}</pre>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const cmd = input.trim().toLowerCase();
          setInput("");
          if (cmd === "clear") {
            setLines([]);
            return;
          }
          const output =
            cmd === "help"
              ? "status / who / time / clear"
              : cmd === "status"
                ? (connected ? "ONLINE" : "OFFLINE") +
                  (room ? " / " + room.code : "")
                : cmd === "who"
                  ? (room?.players
                      .map((p) => p.name + (p.online ? " ●" : " ○"))
                      .join(", ") ?? "—")
                  : cmd === "time"
                    ? new Date().toLocaleTimeString()
                    : L(
                        "Неизвестная команда. Введите help.",
                        "Unknown command. Type help.",
                      );
          setLines((v) => [...v, "> " + input, output].slice(-60));
        }}
      >
        <span>&gt;</span>
        <input
          aria-label="Terminal command"
          autoComplete="off"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          maxLength={100}
        />
        <button className="secondary" aria-label="Run command">
          ↵
        </button>
      </form>
    </div>
  );
}
