import { useDesktop } from "./desktop";
export type Sound =
  | "startup"
  | "open"
  | "click"
  | "friend"
  | "message"
  | "round"
  | "finish"
  | "win"
  | "error"
  | "close"
  | "minimize"
  | "join"
  | "leave"
  | "typing"
  | "event"
  | "secret"
  | "ready";
const tunes: Record<Sound, number[]> = {
  startup: [330, 440, 554, 880],
  open: [440, 660],
  click: [620],
  friend: [523, 659, 784],
  message: [740, 988],
  round: [392, 523, 784],
  finish: [659, 523, 392],
  win: [523, 659, 784, 1047, 1319],
  error: [196, 147],
  close: [440, 294],
  minimize: [550, 370],
  join: [262, 392, 523],
  leave: [392, 294, 196],
  typing: [180],
  event: [330, 494, 330, 660],
  secret: [294, 370, 466, 740],
  ready: [440, 880],
};
let context: AudioContext | undefined;
let unlocked = false;
const lastPlayed: Partial<Record<Sound, number>> = {};
export const SOUND_NAMES: Record<Sound, [string, string]> = {
  startup: ["Запуск", "Startup"],
  open: ["Открытие окна", "Open window"],
  close: ["Закрытие окна", "Close window"],
  minimize: ["Сворачивание", "Minimize"],
  click: ["Кнопка", "Button"],
  typing: ["Клавиши", "Keyboard"],
  join: ["Вход в комнату", "Join room"],
  leave: ["Выход из комнаты", "Leave room"],
  friend: ["Пришёл друг", "Friend joined"],
  message: ["Сообщение", "Message"],
  ready: ["Готовность", "Ready"],
  round: ["Начало раунда", "Round start"],
  finish: ["Конец игры", "Game over"],
  win: ["Победа", "Victory"],
  event: ["Событие", "Room event"],
  secret: ["Секрет", "Secret"],
  error: ["Ошибка", "Error"],
};
export function unlockSound() {
  try {
    context ??= new AudioContext();
    void context.resume();
    if (!unlocked) {
      unlocked = true;
      playSound("startup");
    }
  } catch {
    /* Sound is optional when browser audio is unavailable. */
  }
}
export function playSound(kind: Sound) {
  const p = useDesktop.getState().preferences;
  if (!unlocked || !context || p.muted || p.volume === 0) return;
  if (kind === "typing" && !p.typingSounds) return;
  const now = performance.now();
  if (now - (lastPlayed[kind] ?? -Infinity) < (kind === "typing" ? 70 : 50))
    return;
  lastPlayed[kind] = now;
  try {
    const start = context.currentTime;
    const step = kind === "typing" ? 0.012 : kind === "click" ? 0.03 : 0.085;
    tunes[kind].forEach((frequency, i) => {
      const oscillator = context!.createOscillator(),
        gain = context!.createGain();
      oscillator.type = ["error", "typing", "minimize"].includes(kind)
        ? "triangle"
        : "square";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0, start + i * step);
      gain.gain.linearRampToValueAtTime(
        p.volume * (kind === "typing" ? 0.018 : 0.055),
        start + i * step + 0.006,
      );
      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        start + (i + 1) * step + 0.04,
      );
      oscillator.connect(gain);
      gain.connect(context!.destination);
      oscillator.start(start + i * step);
      oscillator.stop(start + (i + 1) * step + 0.05);
      oscillator.onended = () => {
        oscillator.disconnect();
        gain.disconnect();
      };
    });
  } catch {
    /* Audio must never interrupt a game action. */
  }
}
