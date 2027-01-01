// Works without a browser or a build, for the tests.
import { addDays, isDate } from "./dates.ts";

export const LEVEL_NAMES = ["easy", "normal", "hard", "expert", "master"] as const;
type LevelName = (typeof LEVEL_NAMES)[number];
/** Daily puzzles count on their own, and so does each level of the other ways to
    play, as their times do not compare. */
export type Category = LevelName | `${"mini" | "diagonal"}-${LevelName}` | "daily";
export const ALL_CATEGORIES: Category[] = [
  ...LEVEL_NAMES,
  ...LEVEL_NAMES.map((level) => `mini-${level}` as const),
  ...LEVEL_NAMES.map((level) => `diagonal-${level}` as const),
  "daily",
];

export interface Tally {
  solved: number;
  /** The best time in whole seconds, without hints. */
  best?: number;
}

export interface Stats {
  tallies: Record<Category, Tally>;
  /** Daily puzzles solved on days in a row, up to and including `last`. */
  streak: { last: string; length: number; longest: number };
  /** The days whose puzzles were solved, in order. */
  days: string[];
}

export interface Win {
  category: Category;
  /** Undefined if the game was started before times were kept. */
  seconds?: number;
  hinted: boolean;
  /** The day of a daily puzzle, as YYYY-MM-DD. */
  date?: string;
  /** Whether it was only begun on a later day. */
  late?: boolean;
}

export function noStats(): Stats {
  return {
    tallies: Object.fromEntries(ALL_CATEGORIES.map((category) => [category, { solved: 0 }])) as Stats["tallies"],
    streak: { last: "", length: 0, longest: 0 },
    days: [],
  };
}

const isCount = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

/** Reads what `JSON.stringify` made of statistics. Whatever makes no sense
    counts as nothing. */
export function parseStats(text: string | null): Stats {
  const stats = noStats();
  let saved;
  try {
    saved = JSON.parse(text ?? "null");
  } catch {
    return stats;
  }
  for (const category of Object.keys(stats.tallies) as Category[]) {
    const { solved, best } = saved?.tallies?.[category] ?? {};
    if (isCount(solved)) stats.tallies[category].solved = solved;
    if (isCount(best)) stats.tallies[category].best = best;
  }
  const { last, length, longest } = saved?.streak ?? {};
  if (isDate(last) && isCount(length) && isCount(longest)) {
    stats.streak = { last, length, longest };
  }
  // Before the days were kept, the streak still says which ones were last.
  const { days = daysOf(stats.streak) } = saved ?? {};
  if (Array.isArray(days)) stats.days = [...new Set(days.filter(isDate))].sort();
  return stats;
}

function daysOf({ last, length }: Stats["streak"]): string[] {
  // A damaged length must not fill the memory.
  return Array.from({ length: Math.min(length, 3660) }, (_, index) => addDays(last, -index));
}

/** Adds a win. Returns whether it beat an earlier best time. A daily puzzle
    only counts the first time. */
export function addWin(stats: Stats, { category, seconds, hinted, date, late }: Win): boolean {
  if (date !== undefined) {
    if (stats.days.includes(date)) return false;
    stats.days = [...stats.days, date].sort();
  }
  const tally = stats.tallies[category];
  tally.solved += 1;

  const { streak } = stats;
  if (date !== undefined && !late && date > streak.last) {
    streak.length = date === addDays(streak.last, 1) ? streak.length + 1 : 1;
    streak.longest = Math.max(streak.longest, streak.length);
    streak.last = date;
  }

  if (seconds === undefined || hinted) return false;
  const time = Math.floor(seconds);
  const before = tally.best;
  if (before !== undefined && before <= time) return false;
  tally.best = time;
  return before !== undefined;
}

/** Combines statistics from two devices, or from one at two times. What they
    share cannot be told apart, so the better of each counts, not the sum. */
export function mergeStats(one: Stats, other: Stats): Stats {
  const merged = noStats();
  merged.days = [...new Set([...one.days, ...other.days])].sort();
  for (const category of Object.keys(merged.tallies) as Category[]) {
    const [a, b] = [one.tallies[category], other.tallies[category]];
    const best = Math.min(a.best ?? Infinity, b.best ?? Infinity);
    merged.tallies[category] = {
      solved: Math.max(a.solved, b.solved, category === "daily" ? merged.days.length : 0),
      ...(best < Infinity && { best }),
    };
  }
  const [first, second] = [one.streak, other.streak];
  const isFirstLater =
    first.last === second.last ? first.length >= second.length : first.last > second.last;
  const [later, earlier] = isFirstLater ? [first, second] : [second, first];
  let { length } = later;
  // Days in a row that were shared between devices.
  if (length > 0 && earlier.length > 0) {
    const gap = (Date.parse(later.last) - Date.parse(earlier.last)) / 86_400_000;
    if (gap <= length) length = Math.max(length, gap + earlier.length);
  }
  merged.streak = { last: later.last, length, longest: Math.max(first.longest, second.longest, length) };
  return merged;
}

/** The streak that solving today's puzzle would continue or has continued. */
export function currentStreak({ streak }: Stats, today: string): number {
  return streak.last === today || addDays(streak.last, 1) === today ? streak.length : 0;
}

/** Such as 4:05 or 1:02:03. */
export function formatTime(seconds: number): string {
  const whole = Math.floor(seconds);
  const pad = (value: number) => String(value).padStart(2, "0");
  const minutes = Math.floor(whole / 60) % 60;
  const hours = Math.floor(whole / 3600);
  return hours > 0
    ? `${hours}:${pad(minutes)}:${pad(whole % 60)}`
    : `${minutes}:${pad(whole % 60)}`;
}
