import { Game } from "../wasm/rsdoku_wasm.js";
import { isDate } from "./dates";
import { type Stats, parseStats } from "./stats";

/** Games that are kept apart, so that none replaces another: today's puzzle, one
    from an earlier day, and one that has nothing to do with days. */
export type Slot = "free" | "daily" | "past";

export interface Session {
  slot: Slot;
  game: Game;
  /** The day a daily puzzle belongs to, as YYYY-MM-DD. */
  date?: string;
  /** Time played. Undefined if the game was started before this was kept. */
  seconds?: number;
  /** Whether a hint was used. */
  hinted?: boolean;
  /** Whether solving it has been added to the statistics. */
  counted?: boolean;
}

const KEYS: Record<Slot, string> = {
  free: "rsdoku.game",
  daily: "rsdoku.daily",
  past: "rsdoku.past",
};
const LAST_SLOT_KEY = "rsdoku.last";
const STATS_KEY = "rsdoku.stats";
const LEARNED_KEY = "rsdoku.learned";
const SOLVER_KEY = "rsdoku.solver";

/** Returns false if the browser refuses to store data. */
export function store(session: Session): boolean {
  try {
    localStorage.setItem(KEYS[session.slot], write(session));
    localStorage.setItem(LAST_SLOT_KEY, session.slot);
    return true;
  } catch {
    return false;
  }
}

function write({ game, date, seconds, hinted, counted }: Session): string {
  return JSON.stringify({ game: game.save(), date, seconds, hinted, counted });
}

/** Updates the time of a game that is already stored, unless it was played on
    or replaced in another tab. */
export function storeTime(session: Session) {
  try {
    const stored = JSON.parse(localStorage.getItem(KEYS[session.slot]) ?? "{}");
    if (stored.game !== session.game.save()) return;
    localStorage.setItem(KEYS[session.slot], write(session));
  } catch {
    // The player has already been told that saving does not work.
  }
}

export function restore(slot: Slot): Session | "none" | "unreadable" {
  try {
    const text = localStorage.getItem(KEYS[slot]);
    if (text === null) return "none";
    const { game: savedGame, date, seconds, hinted, counted } = JSON.parse(text);
    if (slot !== "free" && !isDate(date)) return "unreadable";
    const game = Game.load(savedGame);
    const untouched = !game.canUndo() && !game.canRedo();
    return {
      slot,
      game,
      date,
      seconds: Number.isFinite(seconds) && seconds >= 0 ? seconds : untouched ? 0 : undefined,
      hinted: hinted === true,
      counted: counted === true,
    };
  } catch {
    return "unreadable";
  }
}

/** The slot played most recently. */
export function lastSlot(): Slot {
  try {
    const slot = localStorage.getItem(LAST_SLOT_KEY);
    return slot === "daily" || slot === "past" ? slot : "free";
  } catch {
    return "free";
  }
}

export function readStats(): Stats {
  try {
    return parseStats(localStorage.getItem(STATS_KEY));
  } catch {
    return parseStats(null);
  }
}

export function storeStats(stats: Stats) {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // The player has already been told that saving does not work.
  }
}

/** The lessons whose practice was solved. */
export function learnedLessons(): Set<string> {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(LEARNED_KEY) ?? "[]");
    return new Set(Array.isArray(ids) ? ids : []);
  } catch {
    return new Set();
  }
}

export function storeLearned(id: string) {
  try {
    localStorage.setItem(LEARNED_KEY, JSON.stringify([...learnedLessons().add(id)]));
  } catch {
    // Only the check marks are lost.
  }
}

/** The puzzle last typed into the solver, or an empty text. */
export function typedPuzzle(): string {
  try {
    return localStorage.getItem(SOLVER_KEY) ?? "";
  } catch {
    return "";
  }
}

export function storeTypedPuzzle(puzzle: string) {
  try {
    localStorage.setItem(SOLVER_KEY, puzzle);
  } catch {
    // It still works until the page is closed.
  }
}
