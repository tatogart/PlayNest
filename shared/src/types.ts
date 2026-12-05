export const COLORS = [
  "#9b8cff",
  "#65d7c3",
  "#ffbd74",
  "#f390b3",
  "#73b9ff",
  "#e1df8d",
] as const;
export type Avatar = {
  color: string;
  hair: "short" | "tuft" | "none";
  hat: boolean;
};
export type User = {
  id: string;
  name: string;
  guest: boolean;
  avatar: Avatar;
  settings: { theme: "dark" | "light"; reducedMotion: boolean };
  wins: number;
  games: number;
};
export type Player = {
  id: string;
  name: string;
  avatar: Avatar;
  x: number;
  z: number;
  y: number;
  rotation: number;
  emote: string;
  online: boolean;
  ready: boolean;
};
export type GameKind = "draw" | "quiz";
export type Stroke = {
  points: [number, number][];
  color: string;
  width: number;
};
export type Question = { prompt: string; options: string[]; answer: number };
export type GameView = {
  kind: GameKind;
  phase: "playing" | "results";
  round: number;
  rounds: number;
  endsAt: number;
  scores: Record<string, number>;
  drawer?: string;
  word?: string;
  mask?: string;
  strokes?: Stroke[];
  guessed?: string[];
  question?: { prompt: string; options: string[] };
  answered?: string[];
  answer?: number;
  notice?: string;
};
export type LobbySettings = {
  activity: GameKind;
  drawRounds: number;
  quizRounds: number;
  drawSeconds: number;
  quizSeconds: number;
};
export type RoomView = {
  lobby: LobbySettings;
  code: string;
  name: string;
  owner: string;
  capacity: number;
  private: boolean;
  map: "house" | "garden";
  players: Player[];
  game: GameView | null;
  messages: ChatMessage[];
};
export type RoomListing = {
  code: string;
  name: string;
  count: number;
  capacity: number;
  activity: string;
};
export type ChatMessage = {
  id: string;
  userId: string;
  name: string;
  text: string;
  at: number;
};
export type Social = {
  friends: { id: string; name: string; avatar: Avatar; online: boolean }[];
  incoming: { id: string; name: string }[];
  outgoing: { id: string; name: string }[];
  blocked: { id: string; name: string }[];
};
export type Result<T = unknown> =
  { ok: true; data: T } | { ok: false; error: string };
export type Input = { x: number; z: number; jump: boolean };
