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
  | "error";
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
};
let context: AudioContext | undefined;
let unlocked = false;
let lastClick = 0;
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
  if (kind === "click" && performance.now() - lastClick < 50) return;
  if (kind === "click") lastClick = performance.now();
  try {
    const start = context.currentTime;
    const step = kind === "click" ? 0.03 : 0.085;
    tunes[kind].forEach((frequency, i) => {
      const oscillator = context!.createOscillator(),
        gain = context!.createGain();
      oscillator.type = kind === "error" ? "triangle" : "square";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0, start + i * step);
      gain.gain.linearRampToValueAtTime(
        p.volume * 0.055,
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
