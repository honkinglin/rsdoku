import { Game } from "../wasm/rsdoku_wasm.js";

/** The daily puzzle is kept apart, so that it never replaces another game. */
export type Slot = "free" | "daily";

export interface Session {
  slot: Slot;
  game: Game;
  /** The day a daily puzzle belongs to, as YYYY-MM-DD. */
  date?: string;
}

const KEYS: Record<Slot, string> = { free: "rsdoku.game", daily: "rsdoku.daily" };
const LAST_SLOT_KEY = "rsdoku.last";

/** Returns false if the browser refuses to store data. */
export function store({ slot, game, date }: Session): boolean {
  try {
    localStorage.setItem(KEYS[slot], JSON.stringify({ game: game.save(), date }));
    localStorage.setItem(LAST_SLOT_KEY, slot);
    return true;
  } catch {
    return false;
  }
}

export function restore(slot: Slot): Session | "none" | "unreadable" {
  try {
    const text = localStorage.getItem(KEYS[slot]);
    if (text === null) return "none";
    const { game, date } = JSON.parse(text);
    if (slot === "daily" && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return "unreadable";
    return { slot, game: Game.load(game), date };
  } catch {
    return "unreadable";
  }
}

/** The slot played most recently. */
export function lastSlot(): Slot {
  try {
    return localStorage.getItem(LAST_SLOT_KEY) === "daily" ? "daily" : "free";
  } catch {
    return "free";
  }
}
