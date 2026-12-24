import { Difficulty, Game } from "../wasm/rsdoku_wasm.js";

const KEY = "rsdoku.game";

export interface Session {
  difficulty: Difficulty;
  game: Game;
}

/** Returns false if the browser refuses to store data. */
export function store({ difficulty, game }: Session): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify({ difficulty, game: game.save() }));
    return true;
  } catch {
    return false;
  }
}

export function restore(): Session | "none" | "unreadable" {
  try {
    const text = localStorage.getItem(KEY);
    if (text === null) return "none";
    const { difficulty, game } = JSON.parse(text);
    if (Difficulty[difficulty] === undefined) return "unreadable";
    return { difficulty, game: Game.load(game) };
  } catch {
    return "unreadable";
  }
}
