import { type Achievement, newlyEarned } from "./achievements";
import { today } from "./daily";
import { learnedLessons, readEarned, readRecords, readStats, storeEarned } from "./storage";

/** Gives the player what they have earned since the last time. `day` is empty if
    it is not known when. */
export function award(day = today()): Achievement[] {
  const earned = readEarned();
  const fresh = newlyEarned(earned, { stats: readStats(), records: readRecords(), lessons: learnedLessons() });
  if (fresh.length > 0) {
    storeEarned({ ...earned, ...Object.fromEntries(fresh.map(({ id }) => [id, day])) });
  }
  return fresh;
}
