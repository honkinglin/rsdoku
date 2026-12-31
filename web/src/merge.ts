// How the saves of several devices are combined. Works without a browser or a
// build, for the tests.
import { ALL_CATEGORIES, type Category, type Stats } from "./stats.ts";

/** How many games were solved. Daily puzzles are left out, as their days say
    how many there were. */
export type Counts = Partial<Record<Category, number>>;
/** What each device has added. Only that device changes its own part, so that
    nothing counts twice or gets lost, in whatever order devices are heard. */
export type Devices = Record<string, Counts>;

const COUNTED = ALL_CATEGORIES.filter((category) => category !== "daily");
const isCount = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;

export function parseDevices(value: unknown): Devices {
  if (typeof value !== "object" || value === null) return {};
  const devices: Devices = {};
  for (const [id, counts] of Object.entries(value).slice(0, 1000)) {
    const valid = COUNTED.filter((category) => isCount(counts?.[category]));
    devices[id] = Object.fromEntries(valid.map((category) => [category, counts[category]]));
  }
  return devices;
}

export function mergeDevices(one: Devices, other: Devices): Devices {
  const merged: Devices = {};
  for (const id of new Set([...Object.keys(one), ...Object.keys(other)])) {
    const counts: Counts = {};
    for (const category of COUNTED) {
      const most = Math.max(one[id]?.[category] ?? 0, other[id]?.[category] ?? 0);
      if (most > 0) counts[category] = most;
    }
    merged[id] = counts;
  }
  return merged;
}

export interface Counted {
  devices: Devices;
  /** The sum over all devices. */
  total: Counts;
}

/** Adds what was solved on a device since the last time to its own part.
    `before` is the total it showed then, or null if it joins the others now.
    What it brings then cannot be told apart from what they have, except for
    the games on record that they do not know of. */
export function countSolved(
  device: string,
  devices: Devices,
  before: Counts | null,
  tallies: Stats["tallies"],
  newRecords: Counts,
): Counted {
  const own: Counts = {};
  const total: Counts = {};
  for (const category of COUNTED) {
    const now = tallies[category].solved;
    const others = Object.entries(devices).reduce(
      (sum, [id, counts]) => sum + (id === device ? 0 : (counts[category] ?? 0)),
      0,
    );
    const known = devices[device]?.[category] ?? 0;
    const added = before ? Math.max(0, now - (before[category] ?? 0)) : (newRecords[category] ?? 0);
    // Never show less than before.
    own[category] = Math.max(known + added, now - others);
    total[category] = own[category] + others;
  }
  return { devices: mergeDevices({ ...devices, [device]: own }, {}), total };
}

/** What matters about a game to choose between two of them. */
export interface Candidate {
  /** The puzzle, and the day if it belongs to one. */
  puzzle: string;
  date?: string;
  /** When it was last played, in milliseconds since 1970, if that is known. */
  at: number;
  /** The time played, which goes on after the last move. */
  seconds: number;
  isUnfinished: boolean;
}

/** Chooses between the game here and the one in the cloud. `base` is when the
    one that both had last was played. Two unfinished games that do not follow
    from one another are for the player to decide. */
export function chooseGame(
  here: Candidate | undefined,
  there: Candidate | undefined,
  base: number | undefined,
): "here" | "there" | "ask" {
  if (!there) return "here";
  if (!here) return "there";
  if (here.puzzle === there.puzzle && here.date === there.date) {
    const isLater = there.at === here.at ? there.seconds > here.seconds : there.at > here.at;
    return isLater ? "there" : "here";
  }
  if (base !== undefined && there.at === base) return "here";
  if (base !== undefined && here.at === base) return "there";
  if (!there.isUnfinished) return "here";
  if (!here.isUnfinished) return "there";
  return "ask";
}

/** Whether two values are the same as JSON, whatever the order of keys. */
export function isSame(one: unknown, other: unknown): boolean {
  if (one === other) return true;
  if (typeof one !== "object" || typeof other !== "object" || !one || !other) return false;
  if (Array.isArray(one) !== Array.isArray(other)) return false;
  const [a, b] = [one, other] as Record<string, unknown>[];
  const keys = Object.keys(a!);
  return keys.length === Object.keys(b!).length && keys.every((key) => Object.hasOwn(b!, key) && isSame(a![key], b![key]));
}
