import { Game } from "../wasm/rsdoku_wasm.js";
import { put } from "./changes";
import { isDate } from "./dates";
import { kindOf } from "./kinds";
import type { Kind } from "./puzzle-text";
import { type Earned, parseEarned } from "./achievements";
import { type GameRecord, mergeRecords, parseRecords } from "./records";
import { type TechniqueSet, isTechniqueSet } from "./mastery";
import { type Stats, parseStats } from "./stats";

/** Games that are kept apart, so that none replaces another: today's puzzle, one
    from an earlier day, one to practice a technique, one in which the
    diagonals count, and any other. */
export type Slot = "free" | "daily" | "past" | "skill" | "diagonal" | "mini";

export interface Session {
  slot: Slot;
  game: Game;
  /** The day a daily puzzle belongs to, as YYYY-MM-DD. */
  date?: string;
  /** Time played. Undefined if the game was started before this was kept. */
  seconds?: number;
  /** The color of each cell, or 0. */
  colors?: number[];
  /** Whether a hint was used. */
  hinted?: boolean;
  /** The techniques that hints explained. */
  told?: TechniqueSet;
  /** Whether solving it has been added to the statistics. */
  counted?: boolean;
  /** When it was last played, in milliseconds since 1970. */
  at?: number;
}

export const GAME_KEYS: Record<Slot, string> = {
  free: "rsdoku.game",
  daily: "rsdoku.daily",
  past: "rsdoku.past",
  skill: "rsdoku.skill",
  diagonal: "rsdoku.diagonal",
  mini: "rsdoku.mini",
};
const LAST_SLOT_KEY = "rsdoku.last";
const STATS_KEY = "rsdoku.stats";
const RECORDS_KEY = "rsdoku.records";
const EARNED_KEY = "rsdoku.achievements";
export const LEARNED_KEY = "rsdoku.learned";
const SOLVER_KEY = "rsdoku.solver";
const SOLVER_STEP_KEY = "rsdoku.solver-step";

/** Returns false if the browser refuses to store data. */
export function store(session: Session): boolean {
  try {
    // Opening a game does not count as playing it.
    const playedOf = (text: string | null) =>
      JSON.stringify({ ...JSON.parse(text ?? "{}"), seconds: undefined, at: undefined });
    if (session.at === undefined || playedOf(storedText(session.slot)) !== playedOf(write(session))) {
      session.at = Date.now();
    }
    storeAsIs(session);
    localStorage.setItem(LAST_SLOT_KEY, session.slot);
    return true;
  } catch {
    return false;
  }
}

/** Stores a game from elsewhere, which keeps the time it was played. */
export function storeAsIs(session: Session) {
  put(GAME_KEYS[session.slot], write(session));
}

const colorText = ({ colors }: Session) => (colors?.some(Boolean) ? colors.join("") : undefined);

function write(session: Session): string {
  const { game, date, seconds, hinted, told, counted, at } = session;
  return JSON.stringify({ game: game.save(), date, seconds, colors: colorText(session), hinted, told, counted, at });
}

/** Updates the time of a game that is already stored, unless it was played on
    or replaced in another tab. */
export function storeTime(session: Session) {
  try {
    const stored = JSON.parse(storedText(session.slot) ?? "{}");
    if (stored.game !== session.game.save()) return;
    session.at = stored.at;
    storeAsIs(session);
  } catch {
    // The player has already been told that saving does not work.
  }
}

/** What is stored for a slot, or null. */
export function storedText(slot: Slot): string | null {
  try {
    return localStorage.getItem(GAME_KEYS[slot]);
  } catch {
    return null;
  }
}

/** Whether a change to what is stored under a name is about a slot. */
export function isKeyOf(slot: Slot, key: string | null): boolean {
  return key === GAME_KEYS[slot];
}

export function restore(slot: Slot): Session | "none" | "unreadable" {
  try {
    return readSession(slot, localStorage.getItem(GAME_KEYS[slot]));
  } catch {
    return "unreadable";
  }
}

/** How the games in a slot are played. */
export const kindIn = (slot: Slot): Kind => (slot === "diagonal" || slot === "mini" ? slot : "classic");

/** Reads what `store` wrote. */
export function readSession(slot: Slot, text: unknown): Session | "none" | "unreadable" {
  if (typeof text !== "string") return "none";
  try {
    const { game: savedGame, date, seconds, colors, hinted, told, counted, at } = JSON.parse(text);
    const isDaily = slot === "daily" || slot === "past";
    if (isDaily && !isDate(date)) return "unreadable";
    const game = Game.load(savedGame);
    if (kindOf(game) !== kindIn(slot)) return "unreadable";
    const untouched = !game.canUndo() && !game.canRedo();
    return {
      slot,
      game,
      date: isDaily ? date : undefined,
      seconds: Number.isFinite(seconds) && seconds >= 0 ? seconds : untouched ? 0 : undefined,
      colors: /^[0-6]{81}$/.test(colors) ? Array.from(colors, Number) : undefined,
      hinted: hinted === true,
      told: isTechniqueSet(told) ? told : undefined,
      counted: counted === true,
      at: Number.isSafeInteger(at) && at >= 0 ? at : undefined,
    };
  } catch {
    return "unreadable";
  }
}

/** Whether there is progress that would be a pity to lose. */
export function isUnfinished({ game }: Session): boolean {
  return (game.canUndo() || game.canRedo()) && !game.isSolved();
}

/** The slot played most recently. */
export function lastSlot(): Slot {
  try {
    const slot = localStorage.getItem(LAST_SLOT_KEY) ?? "";
    return Object.hasOwn(GAME_KEYS, slot) ? (slot as Slot) : "free";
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
    put(STATS_KEY, JSON.stringify(stats));
  } catch {
    // The player has already been told that saving does not work.
  }
}

/** The games that were solved, oldest first. */
export function readRecords(): GameRecord[] {
  try {
    return parseRecords(localStorage.getItem(RECORDS_KEY));
  } catch {
    return [];
  }
}

export function storeRecords(records: GameRecord[]) {
  try {
    put(RECORDS_KEY, JSON.stringify(mergeRecords(readRecords(), records)));
  } catch {
    // The player has already been told that saving does not work.
  }
}

export function readEarned(): Earned {
  try {
    return parseEarned(localStorage.getItem(EARNED_KEY));
  } catch {
    return {};
  }
}

export function storeEarned(earned: Earned) {
  try {
    put(EARNED_KEY, JSON.stringify(earned));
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
    put(LEARNED_KEY, JSON.stringify([...learnedLessons().add(id)]));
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

/** How far the explanation of a puzzle in the solver has come. */
export interface SolverStep {
  puzzle: string;
  /** How many digits were filled in. */
  filled: number;
  /** Which of the steps to the next digit is showing. */
  index: number;
}

export function solverStep(): SolverStep | null {
  try {
    const { puzzle, filled, index } = JSON.parse(localStorage.getItem(SOLVER_STEP_KEY) ?? "{}");
    const isValid = typeof puzzle === "string" && filled >= 0 && index >= 0;
    return isValid ? { puzzle, filled, index } : null;
  } catch {
    return null;
  }
}

export function storeSolverStep(step: SolverStep | null) {
  try {
    if (step) localStorage.setItem(SOLVER_STEP_KEY, JSON.stringify(step));
    else localStorage.removeItem(SOLVER_STEP_KEY);
  } catch {
    // The explanation starts over next time.
  }
}

/** Asks the browser not to throw the data away when space runs out. */
export async function keepStorage() {
  // Firefox would interrupt the player with a question.
  if (!navigator.storage?.persist || navigator.userAgent.includes("Firefox")) return;
  try {
    if (!(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    // It is only a wish.
  }
}
