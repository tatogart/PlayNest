import { create } from "zustand";
import { io, type Socket } from "socket.io-client";
import type {
  User,
  RoomView,
  Result,
  Stroke,
  Player,
} from "../../shared/src/types";
export async function api<T = any>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  const r = await fetch("/api" + path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await r.json().catch(() => {
    throw Error("Сервер временно недоступен. Попробуйте ещё раз.");
  });
  if (!r.ok) throw Error(data.error ?? "Не удалось выполнить запрос");
  return data;
}
type State = {
  user: User | null;
  room: RoomView | null;
  socket: Socket | null;
  connected: boolean;
  toast: string;
  typing: string;
  setUser: (u: User | null) => void;
  notify: (s: string) => void;
  connect: () => void;
  logout: () => Promise<void>;
};
let toastTimer: ReturnType<typeof setTimeout>;
let typingTimer: ReturnType<typeof setTimeout>;
export const useStore = create<State>((set, get) => ({
  user: null,
  room: null,
  socket: null,
  connected: false,
  toast: "",
  typing: "",
  setUser: (user) => set({ user }),
  notify: (toast) => {
    set({ toast });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => set({ toast: "" }), 5000);
  },
  connect: () => {
    get().socket?.disconnect();
    const socket = io({
      autoConnect: true,
      reconnection: true,
      transports: ["websocket"],
    });
    set({ socket });
    socket.on("connect", () => set({ connected: true }));
    socket.on("disconnect", () => set({ connected: false }));
    socket.on("connect_error", (e) =>
      get().notify(
        e.message === "Требуется авторизация"
          ? "Сессия истекла. Войдите снова."
          : "Связь с сервером потеряна. Переподключаемся…",
      ),
    );
    socket.on("room", (room: RoomView | null) => {
      set({ room });
      if (room) {
        history.replaceState(null, "", "/room/" + room.code);
      } else if (location.pathname.startsWith("/room/"))
        history.replaceState(null, "", "/");
    });
    socket.on("positions", (ps: Partial<Player>[]) => {
      const room = get().room;
      if (!room) return;
      const byId = new Map(ps.map((p) => [p.id, p]));
      set({
        room: {
          ...room,
          players: room.players.map((p) => ({ ...p, ...byId.get(p.id) })),
        },
      });
    });
    socket.on("stroke", (stroke: Stroke) => {
      const room = get().room;
      if (room?.game)
        set({
          room: {
            ...room,
            game: {
              ...room.game,
              strokes: [...(room.game.strokes ?? []), stroke],
            },
          },
        });
    });
    socket.on("typing", (data: { name: string; active: boolean }) => {
      set({ typing: data.active ? data.name : "" });
      clearTimeout(typingTimer);
      typingTimer = setTimeout(() => set({ typing: "" }), 2500);
    });
  },
  logout: async () => {
    await api("/auth/logout", "POST");
    get().socket?.disconnect();
    set({ user: null, room: null, socket: null, connected: false });
    history.replaceState(null, "", "/");
  },
}));
export function action<T = any>(event: string, data: unknown = {}): Promise<T> {
  const socket = useStore.getState().socket;
  if (!socket?.connected)
    return Promise.reject(Error("Нет соединения с сервером"));
  return new Promise((resolve, reject) =>
    socket
      .timeout(6000)
      .emit(event, data, (timeout: Error | null, result: Result<T>) => {
        if (timeout) reject(Error("Сервер не ответил"));
        else if (!result.ok) reject(Error(result.error));
        else resolve(result.data);
      }),
  );
}
export function safe(promise: Promise<unknown>) {
  void promise.catch((e) => useStore.getState().notify(e.message));
}
