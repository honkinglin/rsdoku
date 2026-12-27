// Imports nothing, so that the tests can load it without a build.

export type Category = "easy" | "normal" | "hard" | "expert" | "daily";

export interface Tally {
  solved: number;
  /** The best time in whole seconds, without hints. */
  best?: number;
}

export interface Stats {
  tallies: Record<Category, Tally>;
  /** Daily puzzles solved on days in a row, up to and including `last`. */
  streak: { last: string; length: number; longest: number };
}

export interface Win {
  category: Category;
  /** Undefined if the game was started before times were kept. */
  seconds?: number;
  hinted: boolean;
  /** The day of a daily puzzle, as YYYY-MM-DD. */
  date?: string;
}

export function noStats(): Stats {
  return {
    tallies: {
      easy: { solved: 0 },
      normal: { solved: 0 },
      hard: { solved: 0 },
      expert: { solved: 0 },
      daily: { solved: 0 },
    },
    streak: { last: "", length: 0, longest: 0 },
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
  if (/^\d{4}-\d{2}-\d{2}$/.test(last) && isCount(length) && isCount(longest)) {
    stats.streak = { last, length, longest };
  }
  return stats;
}

/** Adds a win. Returns whether it beat an earlier best time. */
export function addWin(stats: Stats, { category, seconds, hinted, date }: Win): boolean {
  const tally = stats.tallies[category];
  tally.solved += 1;

  const { streak } = stats;
  if (category === "daily" && date !== undefined && date > streak.last) {
    streak.length = date === dayAfter(streak.last) ? streak.length + 1 : 1;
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

/** The streak that solving today's puzzle would continue or has continued. */
export function currentStreak({ streak }: Stats, today: string): number {
  return streak.last === today || dayAfter(streak.last) === today ? streak.length : 0;
}

function dayAfter(date: string): string {
  const time = Date.parse(`${date}T00:00:00Z`);
  // In UTC, where every day has 24 hours.
  return Number.isNaN(time) ? "" : new Date(time + 86_400_000).toISOString().slice(0, 10);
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
