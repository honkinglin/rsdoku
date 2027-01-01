import { type Earned, parseEarned } from "./achievements";
import { type GameRecord, parseRecords } from "./records";
import { type Settings, parseSettings, readSettings } from "./settings";
import { type Stats, parseStats } from "./stats";
import {
  type Session,
  type Slot,
  learnedLessons,
  readEarned,
  readRecords,
  readSession,
  readStats,
  storedText,
} from "./storage";

/** In the order to store them, so that the free game is the one to go on with
    unless there is a puzzle for a day. */
export const SLOTS: Slot[] = ["mini", "diagonal", "free", "skill", "past", "daily"];

/** What a player has here, for a backup or the cloud. */
export function collect() {
  return {
    version: 1,
    games: Object.fromEntries(SLOTS.map((slot) => [slot, storedText(slot)])) as Record<Slot, string | null>,
    stats: readStats(),
    records: readRecords(),
    achievements: readEarned(),
    // In the same order on all devices.
    learned: [...learnedLessons()].sort(),
    settings: readSettings(),
  };
}

export interface SaveData {
  games: Session[];
  stats: Stats;
  records: GameRecord[];
  earned: Earned;
  learned: string[];
  /** Missing if there are none, so that the ones here stay. */
  settings?: Settings;
}

/** Reads what `collect` returned. Parts that make no sense are left out. The
    game has to be loaded. */
export function parseSave(saved: any): SaveData {
  const games = SLOTS.map((slot) => readSession(slot, saved?.games?.[slot]));
  return {
    games: games.filter((game) => typeof game === "object"),
    stats: parseStats(JSON.stringify(saved?.stats ?? null)),
    records: parseRecords(JSON.stringify(saved?.records ?? [])),
    earned: parseEarned(JSON.stringify(saved?.achievements ?? {})),
    learned: Array.isArray(saved?.learned)
      ? saved.learned.filter((id: unknown) => typeof id === "string").slice(0, 100)
      : [],
    settings:
      typeof saved?.settings === "object" && saved.settings
        ? parseSettings(JSON.stringify(saved.settings))
        : undefined,
  };
}
