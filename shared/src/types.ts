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
  glasses?: boolean;
  clothing?: "hoodie" | "jacket" | "suit";
  accessory?: "none" | "badge";
};
export type UserSettings = {
  theme: "dark" | "light" | "classic" | "system";
  reducedMotion: boolean;
  language: "ru" | "en";
  quality: "low" | "medium" | "high";
  crt: boolean;
  volume: number;
  muted: boolean;
  typingSounds: boolean;
  wallpaper: "plain" | "dusk" | "confetti" | "grid" | "mint";
  accent: "purple" | "blue" | "mint";
  profileVisibility: "friends" | "private";
};
export const DEFAULT_SETTINGS: UserSettings = {
  theme: "dark",
  reducedMotion: false,
  language: "ru",
  quality: "medium",
  crt: false,
  volume: 0.35,
  muted: false,
  typingSounds: false,
  wallpaper: "plain",
  accent: "purple",
  profileVisibility: "friends",
};
export const MAPS = [
  "office",
  "club",
  "apartment",
  "chill",
  "studio",
  "house",
  "garden",
] as const;
export type WorldMap = (typeof MAPS)[number];
export type RoomEvent = {
  id: string;
  kind: "freeze" | "lights" | "secret" | "atmosphere" | "task";
  endsAt: number;
  votes: string[];
};
export type User = {
  id: string;
  name: string;
  guest: boolean;
  avatar: Avatar;
  email?: string;
  emailVerified?: boolean;
  settings: UserSettings;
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
export type GameKind =
  "draw" | "quiz" | "meeting" | "office" | "support" | "mystery" | "party";
export type Stroke = {
  points: [number, number][];
  color: string;
  width: number;
};
export type Question = { prompt: string; options: string[]; answer: number };
export type GameView = {
  participating: boolean;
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
  map: WorldMap;
  event: RoomEvent | null;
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
