import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
export type WindowId =
  | "welcome"
  | "room"
  | "friends"
  | "activities"
  | "character"
  | "settings"
  | "news"
  | "rooms"
  | "profile"
  | "notifications"
  | "chat"
  | "achievements"
  | "inventory"
  | "help"
  | "login"
  | "register"
  | "terminal";
export type DesktopWindow = {
  id: WindowId;
  x: number;
  y: number;
  width: number;
  height: number;
  minimized: boolean;
  order: number;
};
export type Preferences = {
  wallpaper: "plain" | "dusk" | "confetti" | "grid" | "mint";
  accent: "purple" | "blue" | "mint";
  volume: number;
  muted: boolean;
  typingSounds: boolean;
  theme: "light" | "dark" | "classic" | "system";
  language: "ru" | "en";
  quality: "low" | "medium" | "high";
  crt: boolean;
};
export const WINDOW_TITLES: Record<WindowId, string> = {
  welcome: "Play.exe",
  room: "Play.exe",
  rooms: "Rooms.exe",
  friends: "Friends.exe",
  chat: "Chat.exe",
  activities: "Games.exe",
  character: "Avatar.exe",
  profile: "Profile.exe",
  settings: "Settings.exe",
  news: "News.exe",
  achievements: "Achievements.exe",
  inventory: "Inventory.exe",
  help: "Help.exe",
  login: "Login.exe",
  register: "Register.exe",
  terminal: "Terminal.exe",
  notifications: "Notifications.exe",
};
export function constrainWindow(
  w: DesktopWindow,
  viewportWidth: number,
  viewportHeight: number,
) {
  const width = Math.min(w.width, Math.max(300, viewportWidth - 24));
  const height = Math.min(w.height, Math.max(250, viewportHeight - 110));
  return {
    ...w,
    width,
    height,
    x: Math.max(12, Math.min(viewportWidth - width - 12, w.x)),
    y: Math.max(46, Math.min(viewportHeight - height - 62, w.y)),
  };
}
const dimensions = (id: WindowId) =>
  id === "room"
    ? { width: 1120, height: 690 }
    : id === "welcome"
      ? { width: 680, height: 620 }
      : id === "activities"
        ? { width: 820, height: 610 }
        : { width: 680, height: 560 };
const initial = (id: WindowId, offset = 0): DesktopWindow => {
  const d = dimensions(id);
  const w = {
    id,
    ...d,
    x: Math.max(150, (window.innerWidth - d.width) / 2) + offset,
    y: Math.max(55, (window.innerHeight - d.height) / 2 - 12) + offset,
    minimized: false,
    order: 1,
  };
  return window.innerWidth <= 760
    ? w
    : constrainWindow(w, window.innerWidth, window.innerHeight);
};
type Desktop = {
  windows: DesktopWindow[];
  active: WindowId | null;
  preferences: Preferences;
  open: (id: WindowId) => void;
  close: (id: WindowId) => void;
  focus: (id: WindowId) => void;
  minimize: (id: WindowId) => void;
  move: (id: WindowId, x: number, y: number) => void;
  arrange: () => void;
  setPreferences: (p: Partial<Preferences>) => void;
};
export const useDesktop = create<Desktop>()(
  persist(
    (set, get) => ({
      windows: [],
      active: null,
      preferences: {
        wallpaper: "plain",
        accent: "purple",
        volume: 0.35,
        muted: false,
        typingSounds: false,
        theme: "dark",
        language: "ru",
        quality: "medium",
        crt: false,
      },
      open: (id) =>
        set((s) => {
          const existing = s.windows.find((w) => w.id === id);
          const next = Math.max(0, ...s.windows.map((w) => w.order)) + 1;
          return {
            active: id,
            windows: existing
              ? s.windows.map((w) =>
                  w.id === id ? { ...w, minimized: false, order: next } : w,
                )
              : [
                  ...s.windows,
                  { ...initial(id, (s.windows.length * 14) % 70), order: next },
                ],
          };
        }),
      close: (id) =>
        set((s) => {
          const windows = s.windows.filter((w) => w.id !== id);
          return {
            windows,
            active:
              s.active === id
                ? (windows
                    .filter((w) => !w.minimized)
                    .sort((a, b) => b.order - a.order)[0]?.id ?? null)
                : s.active,
          };
        }),
      focus: (id) => get().open(id),
      minimize: (id) =>
        set((s) => {
          const windows = s.windows.map((w) =>
            w.id === id ? { ...w, minimized: true } : w,
          );
          return {
            windows,
            active:
              s.active === id
                ? (windows
                    .filter((w) => !w.minimized)
                    .sort((a, b) => b.order - a.order)[0]?.id ?? null)
                : s.active,
          };
        }),
      move: (id, x, y) =>
        set((s) => ({
          windows: s.windows.map((w) =>
            w.id === id
              ? constrainWindow(
                  { ...w, x, y },
                  window.innerWidth,
                  window.innerHeight,
                )
              : w,
          ),
        })),
      arrange: () => {
        if (window.innerWidth > 760)
          set((s) => ({
            windows: s.windows.map((w) =>
              constrainWindow(w, window.innerWidth, window.innerHeight),
            ),
          }));
      },
      setPreferences: (preferences) =>
        set((s) => ({ preferences: { ...s.preferences, ...preferences } })),
    }),
    {
      name: "playnest-social-os-v1",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        windows: s.windows,
        preferences: s.preferences,
        active: s.active,
      }),
      merge: (stored, current) => {
        const s = stored as Partial<Desktop> | undefined;
        const validIds = Object.keys(WINDOW_TITLES);
        return {
          ...current,
          preferences: { ...current.preferences, ...s?.preferences },
          windows: Array.isArray(s?.windows)
            ? s.windows
                .filter(
                  (w) =>
                    validIds.includes(w.id) &&
                    [w.x, w.y, w.width, w.height, w.order].every(
                      Number.isFinite,
                    ),
                )
                .slice(0, 24)
                .map((w) =>
                  window.innerWidth <= 760
                    ? w
                    : constrainWindow(w, window.innerWidth, window.innerHeight),
                )
            : current.windows,
          active: s?.active && validIds.includes(s.active) ? s.active : null,
        };
      },
    },
  ),
);
