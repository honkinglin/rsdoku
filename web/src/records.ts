// Works without a browser or a build, for the tests.
import { isDate } from "./dates.ts";
import type { Category } from "./stats.ts";

/** A game that was solved. */
export interface GameRecord {
  /** When it was solved, in milliseconds since 1970. */
  at: number;
  category: Category;
  /** Undefined if the game was started before times were kept. */
  seconds?: number;
  hinted?: boolean;
  /** Whether it beat an earlier best time. */
  best?: boolean;
  /** The day of a daily puzzle, as YYYY-MM-DD. */
  date?: string;
  /** The technique it was to practice. */
  skill?: string;
}

/** Enough for years, and well below what browsers store and a backup may take. */
export const MOST_RECORDS = 3000;

const CATEGORIES: Category[] = ["easy", "normal", "hard", "expert", "master", "daily"];

function parseRecord(value: unknown): GameRecord | null {
  if (typeof value !== "object" || value === null) return null;
  const { at, category, seconds, hinted, best, date, skill } = value as Record<string, unknown>;
  if (!Number.isSafeInteger(at) || (at as number) < 0 || (at as number) > 8.64e15) return null;
  if (!CATEGORIES.includes(category as Category)) return null;
  return {
    at: at as number,
    category: category as Category,
    ...(typeof seconds === "number" && Number.isFinite(seconds) && seconds >= 0 && { seconds: Math.floor(seconds) }),
    ...(hinted === true && { hinted }),
    ...(best === true && { best }),
    ...(isDate(date) && { date }),
    ...(typeof skill === "string" && skill.length < 40 && { skill }),
  };
}

/** Reads what `JSON.stringify` made of records. Whatever makes no sense is left
    out. */
export function parseRecords(text: string | null): GameRecord[] {
  try {
    const saved: unknown = JSON.parse(text ?? "[]");
    return mergeRecords(Array.isArray(saved) ? saved.map(parseRecord).filter((it) => it !== null) : [], []);
  } catch {
    return [];
  }
}

/** Combines records from two devices, oldest first. Those that both have count
    once. */
export function mergeRecords(one: GameRecord[], other: GameRecord[]): GameRecord[] {
  const all = new Map([...other, ...one].map((record) => [`${record.at} ${record.category}`, record]));
  const byTime = (a: GameRecord, b: GameRecord) => a.at - b.at || a.category.localeCompare(b.category);
  return [...all.values()].sort(byTime).slice(-MOST_RECORDS);
}

const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

/** How many games are compared with as many before them. */
export const COMPARED = 5;

/** The average time of the last games without hints, and how many seconds that
    is slower than the ones before. */
export function compareTimes(records: GameRecord[]): { recent: number; change?: number } | null {
  const times = records.flatMap(({ seconds, hinted }) => (seconds === undefined || hinted ? [] : [seconds]));
  if (times.length < COMPARED) return null;
  const recent = average(times.slice(-COMPARED));
  if (times.length < 2 * COMPARED) return { recent };
  return { recent, change: Math.round(recent) - Math.round(average(times.slice(-2 * COMPARED, -COMPARED))) };
}
