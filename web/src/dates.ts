// Days as YYYY-MM-DD and months as YYYY-MM. Imports nothing, so that the tests
// can load it without a build.

/** The first day whose puzzle can still be played. */
export const FIRST_DAY = "2026-01-01";

const DAY = 86_400_000;

/** In UTC, where every day has 24 hours. */
const format = (time: number) => new Date(time).toISOString().slice(0, 10);

export function isDate(text: unknown): text is string {
  if (typeof text !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const time = Date.parse(`${text}T00:00:00Z`);
  // February 30 is read as a day in March.
  return !Number.isNaN(time) && format(time) === text;
}

/** The date some days later, or earlier if negative. Empty if there is none. */
export function addDays(date: string, days: number): string {
  return isDate(date) ? format(Date.parse(`${date}T00:00:00Z`) + days * DAY) : "";
}

export function addMonths(month: string, months: number): string {
  const [year = 0, index = 1] = month.split("-").map(Number);
  return new Date(Date.UTC(year, index - 1 + months, 1)).toISOString().slice(0, 7);
}

/** All days of a month, and how many cells of a week are empty before the
    first. Weeks start on `firstWeekday`, where 0 is Sunday. */
export function monthDays(month: string, firstWeekday: number): { blanks: number; days: string[] } {
  const first = `${month}-01`;
  const blanks = (new Date(`${first}T00:00:00Z`).getUTCDay() - firstWeekday + 7) % 7;
  const days = Array.from({ length: 31 }, (_, index) => addDays(first, index));
  return { blanks, days: days.filter((day) => day.startsWith(month)) };
}
