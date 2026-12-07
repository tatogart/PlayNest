import { randomInt } from "node:crypto";
import type {
  GameKind,
  GameView,
  Question,
  Stroke,
} from "../../shared/src/types.js";
export const QUESTIONS: Question[] = [
  {
    prompt: "Какая планета ближе всего к Солнцу?",
    options: ["Венера", "Меркурий", "Марс", "Земля"],
    answer: 1,
  },
  {
    prompt: "Сколько сторон у шестиугольника?",
    options: ["5", "8", "6", "7"],
    answer: 2,
  },
  {
    prompt: "Какое животное умеет менять окраску?",
    options: ["Хамелеон", "Панда", "Пингвин", "Коала"],
    answer: 0,
  },
  {
    prompt: "Как называется самый большой океан?",
    options: ["Индийский", "Атлантический", "Северный Ледовитый", "Тихий"],
    answer: 3,
  },
  {
    prompt: "Что измеряют в герцах?",
    options: ["Вес", "Частоту", "Расстояние", "Температуру"],
    answer: 1,
  },
  {
    prompt: "Какой из этих языков используют в браузере?",
    options: ["JavaScript", "Латынь", "Эсперанто", "Клингонский"],
    answer: 0,
  },
  {
    prompt: "Какой газ выделяют растения при фотосинтезе?",
    options: ["Гелий", "Водород", "Кислород", "Неон"],
    answer: 2,
  },
  {
    prompt: "Сколько минут в двух часах?",
    options: ["100", "60", "180", "120"],
    answer: 3,
  },
];
const TASKS: Record<string, Question[]> = {
  meeting: [
    {
      prompt: "Meeting: the microphone is muted. What should the team do?",
      options: [
        "Take turns and unmute",
        "Shout at the screen",
        "Delete the agenda",
        "Close every tab",
      ],
      answer: 0,
    },
    {
      prompt: "The team needs a shared break. Choose a plan.",
      options: [
        "Ignore everyone",
        "A two-minute stretch",
        "Cancel all progress",
        "Hide the keyboard",
      ],
      answer: 1,
    },
    {
      prompt: "The agenda is lost. Where is the backup?",
      options: [
        "Inside a coffee mug",
        "Under the floor",
        "The shared notes folder",
        "In the plant",
      ],
      answer: 2,
    },
  ],
  office: [
    {
      prompt: "A fictional printer ate the schedule. Recover it safely.",
      options: [
        "Restart the print queue",
        "Kick the printer",
        "Share your real password",
        "Delete the system",
      ],
      answer: 0,
    },
    {
      prompt: "The office lights blink. What will help?",
      options: [
        "Close the game",
        "Press every key",
        "Check the virtual fuse panel",
        "Blame a teammate",
      ],
      answer: 2,
    },
    {
      prompt: "The project is due. What does the team need?",
      options: [
        "More confusion",
        "A shared task list",
        "An empty folder",
        "Another broken chair",
      ],
      answer: 1,
    },
  ],
  support: [
    {
      prompt: "Puzzle 01: binary 101 equals…",
      options: ["3", "4", "5", "6"],
      answer: 2,
    },
    {
      prompt:
        "Puzzle 02: a fictional computer froze. First save recovery step?",
      options: [
        "Restart the application",
        "Publish passwords",
        "Delete user files",
        "Break the screen",
      ],
      answer: 0,
    },
    {
      prompt: "Puzzle 03: 2, 4, 8, 16, …",
      options: ["18", "24", "30", "32"],
      answer: 3,
    },
  ],
  mystery: [
    {
      prompt: "A note reads: A=1, B=2. The lock says CAB.",
      options: ["312", "123", "321", "213"],
      answer: 0,
    },
    {
      prompt:
        "A room has one unlit lamp. A switch opens the next clue. What do you inspect?",
      options: [
        "The ceiling sky",
        "The lamp base",
        "A private message",
        "The exit",
      ],
      answer: 1,
    },
    {
      prompt: "The last clue: opposite of NORTH.",
      options: ["EAST", "WEST", "SOUTH", "UP"],
      answer: 2,
    },
  ],
};
const WORDS = [
  "кошка",
  "ракета",
  "пицца",
  "гитара",
  "солнце",
  "велосипед",
  "замок",
  "робот",
  "дерево",
  "корабль",
  "снеговик",
  "зонтик",
];
export type Game = {
  durationMs: number;
  language: "ru" | "en";
  kind: GameKind;
  phase: "playing" | "results";
  round: number;
  rounds: number;
  endsAt: number;
  scores: Record<string, number>;
  order: string[];
  drawer: string;
  word: string;
  strokes: Stroke[];
  guessed: string[];
  questions: Question[];
  answered: Record<string, number>;
  notice: string;
  recorded: boolean;
};
export function createGame(
  kind: GameKind,
  ids: string[],
  custom?: Question[],
  now = Date.now(),
  config?: { rounds: number; seconds: number; language?: "ru" | "en" },
): Game {
  const source = [
    ...(kind === "party"
      ? Object.values(TASKS).flat()
      : (TASKS[kind] ?? (custom?.length ? custom : QUESTIONS))),
  ];
  for (let i = source.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [source[i], source[j]] = [source[j], source[i]];
  }
  const g: Game = {
    language: config?.language ?? "ru",
    durationMs: (config?.seconds ?? (kind === "draw" ? 60 : 20)) * 1000,
    kind,
    phase: "playing",
    round: 0,
    rounds:
      kind === "draw"
        ? (config?.rounds ?? Math.min(ids.length * 2, 8))
        : Math.min(config?.rounds ?? 5, source.length),
    endsAt: now,
    scores: Object.fromEntries(ids.map((id) => [id, 0])),
    order: [...ids],
    drawer: "",
    word: "",
    strokes: [],
    guessed: [],
    questions: source,
    answered: {},
    notice: "",
    recorded: false,
  };
  nextRound(g, now);
  return g;
}
export function nextRound(g: Game, now = Date.now()) {
  if (g.round >= g.rounds) {
    g.phase = "results";
    g.endsAt = 0;
    return;
  }
  g.round++;
  g.endsAt = now + g.durationMs;
  g.drawer = g.order[(g.round - 1) % g.order.length] ?? "";
  const index = randomInt(WORDS.length);
  g.word =
    g.language === "en"
      ? [
          "cat",
          "rocket",
          "pizza",
          "guitar",
          "sun",
          "bicycle",
          "castle",
          "robot",
          "tree",
          "ship",
          "snowman",
          "umbrella",
        ][index]
      : WORDS[index];
  g.strokes = [];
  g.guessed = [];
  g.answered = {};
  g.notice = "";
}
export function gameView(g: Game, id: string): GameView {
  const q = g.questions[g.round - 1];
  return {
    participating: g.order.includes(id),
    kind: g.kind,
    phase: g.phase,
    round: g.round,
    rounds: g.rounds,
    endsAt: g.endsAt,
    scores: g.scores,
    ...(g.kind === "draw"
      ? {
          drawer: g.drawer,
          word: id === g.drawer || g.phase === "results" ? g.word : undefined,
          mask: g.word.replace(/./gu, "_"),
          strokes: g.strokes,
          guessed: g.guessed,
        }
      : {
          question: q ? { prompt: q.prompt, options: q.options } : undefined,
          answered: Object.keys(g.answered),
          answer: g.phase === "results" ? q?.answer : undefined,
        }),
    notice: g.notice,
  };
}
export function guess(
  g: Game,
  id: string,
  text: string,
  now = Date.now(),
): boolean {
  if (
    g.kind !== "draw" ||
    g.phase !== "playing" ||
    now >= g.endsAt ||
    id === g.drawer ||
    !(id in g.scores) ||
    !g.order.includes(id) ||
    g.guessed.includes(id)
  )
    return false;
  if (
    text.toLocaleLowerCase("ru").trim().replace(/ё/g, "е") !==
    g.word.replace(/ё/g, "е")
  )
    return false;
  g.guessed.push(id);
  g.scores[id] += 100 + Math.ceil((g.endsAt - now) / 1000);
  g.scores[g.drawer] = (g.scores[g.drawer] ?? 0) + 40;
  g.notice = "Слово угадано!";
  if (g.guessed.length >= g.order.length - 1)
    g.endsAt = Math.min(g.endsAt, now + 2500);
  return true;
}
export function answer(
  g: Game,
  id: string,
  choice: number,
  now = Date.now(),
): void {
  if (
    g.kind === "draw" ||
    g.phase !== "playing" ||
    now >= g.endsAt ||
    !(id in g.scores) ||
    !g.order.includes(id) ||
    id in g.answered
  )
    throw Error("Ответ уже принят или раунд завершён");
  const q = g.questions[g.round - 1];
  if (!q || choice < 0 || choice >= q.options.length)
    throw Error("Недопустимый ответ");
  g.answered[id] = choice;
  if (choice === q.answer)
    g.scores[id] += 100 + Math.ceil((g.endsAt - now) / 1000) * 5;
  if (Object.keys(g.answered).length >= g.order.length)
    g.endsAt = Math.min(g.endsAt, now + 2000);
}
export function removePlayer(g: Game, id: string, now = Date.now()) {
  g.order = g.order.filter((x) => x !== id);
  if (g.order.length < 2) {
    g.phase = "results";
    g.notice = "Игра завершена: осталось меньше двух участников";
    g.endsAt = 0;
  } else if (g.kind === "draw" && g.drawer === id) nextRound(g, now);
}
