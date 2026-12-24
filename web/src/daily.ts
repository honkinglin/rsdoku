import { Difficulty, Game } from "../wasm/rsdoku_wasm.js";
import { pick } from "./language";
import type { Session } from "./storage";

/** The player's local date, as YYYY-MM-DD. */
export function today(): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** The same puzzle for everyone who plays on that date. */
export function dailyPuzzle(date: string): Session {
  const seed = BigInt(date.replaceAll("-", ""));
  return { slot: "daily", date, game: Game.generate(seed, Difficulty.Normal), seconds: 0 };
}

export function nameDate(date: string): string {
  const [, month, day] = date.split("-");
  const names = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
  return pick(
    `${Number(month)}月${Number(day)}日`,
    `${names[Number(month) - 1]} ${Number(day)}`,
  );
}
