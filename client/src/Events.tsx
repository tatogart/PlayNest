import { useEffect, useRef } from "react";
import { useStore } from "./store";
import { playSound, unlockSound } from "./sound";
export default function SoundBridge() {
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
    if (
      toast &&
      /не|ошиб|дожд|проверь|заполн|недоступ|слишком|invalid|error|unavailable|failed|too many/i.test(
        toast,
      )
    )
      playSound("error");
  }, [toast]);
  return null;
}
