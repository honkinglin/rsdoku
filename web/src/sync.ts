import init from "../wasm/rsdoku_wasm.js";
import { mergeEarned } from "./achievements";
import { award } from "./awards";
import { CHANGE_EVENT, SYNC_KEY, isUnsynced, setUnsynced } from "./changes";
import { CLOUD, CLOUD_KEY } from "./cloud";
import {
  type Candidate,
  type Counts,
  type Devices,
  chooseGame,
  countSolved,
  isSame,
  mergeDevices,
  parseDevices,
} from "./merge";
import { SETTINGS_KEY, storeSettings, parseSettings } from "./settings";
import { SLOTS, collect, parseSave } from "./save-data";
import { mergeStats } from "./stats";
import {
  type Session,
  type Slot,
  GAME_KEYS,
  isUnfinished,
  readEarned,
  readRecords,
  readStats,
  restore,
  storeAsIs,
  storeEarned,
  storeLearned,
  storeRecords,
  storeStats,
} from "./storage";

/** Changes are sent together, so that playing does not mean a request for each
    digit. */
const DELAY = 10_000;
/** What browsers still send when the page closes, a little less than 64 KiB. */
const LARGEST_LAST_WORDS = 60_000;

/** What this browser remembers about the last time. */
interface SyncState {
  user: string;
  device: string;
  /** Which version of the save it has seen, or 0 to look at it in any case. */
  revision: number;
  devices: Devices;
  /** The games solved on all devices, as shown here. Null before the first time. */
  total: Counts | null;
  /** When the game that both sides have in each slot was played. */
  games: Partial<Record<Slot, number>>;
  settings?: string;
}

export interface Conflict {
  slot: Slot;
  here: Session;
  there: Session;
}

export type Status = "idle" | "syncing" | "synced" | "failed" | "outdated";

export interface Player {
  id: string;
  token: string;
}

interface Options {
  /** Who is signed in, or null. */
  player: () => Promise<Player | null>;
  /** Asks which game to keep. */
  onConflict: (conflicts: Conflict[]) => void;
  onStatus: (status: Status) => void;
  /** The account no longer exists. */
  onGone: () => void;
}

let options: Options;
let isApplying = false;
let timer: ReturnType<typeof setTimeout> | undefined;

function readState(user: string): SyncState {
  const known = lastState();
  if (known?.user === user) return known;
  return { user, device: crypto.randomUUID().slice(0, 13), revision: 0, devices: {}, total: null, games: {} };
}

function lastState(): SyncState | null {
  try {
    return JSON.parse(localStorage.getItem(SYNC_KEY) ?? "null");
  } catch {
    return null;
  }
}

/** Whose save this browser had last, if anyone's. */
export function lastPlayer(): string | undefined {
  return lastState()?.user;
}

export function forgetPlayer() {
  localStorage.removeItem(SYNC_KEY);
  setUnsynced(false);
}

const keep = (state: SyncState) => localStorage.setItem(SYNC_KEY, JSON.stringify(state));

export function startSync(chosen: Options) {
  options = chosen;
  window.addEventListener(CHANGE_EVENT, () => {
    if (!isApplying) timer ??= setTimeout(sync, DELAY);
  });
  window.addEventListener("online", () => void sync());
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden || isUnsynced()) void sync();
  });
}

/** Brings this browser and the cloud to the same state. Only one tab at a time
    does. */
export async function sync(): Promise<void> {
  clearTimeout(timer);
  timer = undefined;
  try {
    await init();
    await navigator.locks.request("rsdoku.sync", async () => {
      const player = await options.player();
      // The save of someone else has to be dealt with first.
      if (!player || (lastPlayer() ?? player.id) !== player.id) return;
      options.onStatus("syncing");
      const conflicts = await exchange(player);
      options.onStatus("synced");
      if (conflicts.length > 0) options.onConflict(conflicts);
    });
  } catch (error) {
    if (error instanceof CloudError && error.code === "23503") options.onGone();
    else options.onStatus(error instanceof OutdatedError ? "outdated" : "failed");
    console.warn(error);
  }
}

/** Decides between two games that `onConflict` told about. */
export function resolve({ slot, here, there }: Conflict, choice: "here" | "there") {
  const state = lastState();
  if (!state) return;
  // As if the other one had been there all along, and this one came after.
  state.games[slot] = (choice === "here" ? there : here).at ?? 0;
  state.revision = 0;
  keep(state);
}

class CloudError extends Error {
  code: string;
  constructor(status: number, code: string) {
    super(`the cloud answered ${status} ${code}`);
    this.code = code;
  }
}

/** The save was written by a newer version of the site. */
class OutdatedError extends Error {}

async function request(player: Player, path: string, method = "GET", body?: string) {
  const response = await fetch(`${CLOUD}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: CLOUD_KEY,
      Authorization: `Bearer ${player.token}`,
      ...(body !== undefined && { "Content-Type": "application/json", Prefer: "return=representation" }),
    },
    body,
    signal: AbortSignal.timeout(20_000),
    keepalive: document.hidden && body !== undefined && new Blob([body]).size < LARGEST_LAST_WORDS,
  });
  const text = await response.text();
  const answer = text ? JSON.parse(text) : null;
  if (!response.ok) throw new CloudError(response.status, String(answer?.code ?? ""));
  return answer;
}

/** Removes the account and what is saved for it. */
export async function deleteAccount(player: Player) {
  await request(player, "rpc/delete_account", "POST", "{}");
}

async function exchange(player: Player): Promise<Conflict[]> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const { revision } = readState(player.id);
    // Nothing comes back if there is nothing new.
    const [remote] = await request(player, `saves?select=revision,data&revision=neq.${revision}`);
    if (remote && remote.data?.version !== 1) throw new OutdatedError("the save is from a newer version");

    // From here to the request, nothing else can change what is stored.
    const { state, conflicts, data, games, settings } = combine(player.id, remote?.data);
    const known = remote?.revision ?? revision;
    const finish = (revision: number) => {
      // A conflict needs both games again next time.
      Object.assign(state, { revision: conflicts.length > 0 ? 0 : revision, games, settings });
      keep(state);
      return conflicts;
    };
    if (known !== 0 && (remote ? isSame(data, remote.data) : !isUnsynced())) {
      setUnsynced(false);
      return finish(known);
    }

    setUnsynced(false);
    try {
      const body = JSON.stringify({ data });
      const [saved] =
        known === 0
          ? await request(player, "saves?select=revision", "POST", body)
          : await request(player, `saves?select=revision&revision=eq.${known}`, "PATCH", body);
      if (saved) return finish(saved.revision);
    } catch (error) {
      setUnsynced(true);
      // Another device was first to add one.
      if (!(error instanceof CloudError && error.code === "23505")) throw error;
    }
    // Another device was faster, or the save is gone. Start over with what is there.
    setUnsynced(true);
    keep({ ...state, revision: 0 });
  }
  throw new Error("other devices keep changing the save");
}

const describe = (session: Session): Candidate => ({
  puzzle: session.game.puzzle(),
  date: session.date,
  at: session.at ?? 0,
  seconds: session.seconds ?? 0,
  isUnfinished: isUnfinished(session),
});

/** Combines the save from the cloud, if it is news, with what is here, and
    returns what the cloud should have. `games` and `settings` are to be
    remembered once it does. */
function combine(user: string, remote: unknown) {
  const state = readState(user);
  const isFirst = state.total === null;
  const conflicts: Conflict[] = [];
  const changed: string[] = [];
  const saved = remote ? parseSave(remote) : null;
  isApplying = true;
  try {
    const records = readRecords();
    const known = new Set(saved?.records.map(({ at, category }) => `${at} ${category}`));
    const newRecords: Counts = {};
    for (const { at, category } of records) {
      if (!known.has(`${at} ${category}`)) newRecords[category] = (newRecords[category] ?? 0) + 1;
    }
    const stats = saved ? mergeStats(readStats(), saved.stats) : readStats();
    const devices = mergeDevices(state.devices, parseDevices((remote as { devices?: unknown } | undefined)?.devices));
    const counted = countSolved(state.device, devices, state.total, readStats().tallies, newRecords);
    for (const [category, solved] of Object.entries(counted.total)) {
      stats.tallies[category as keyof typeof stats.tallies].solved = solved;
    }
    storeStats(stats);
    Object.assign(state, counted);
    keep(state);

    if (saved) {
      storeRecords(saved.records);
      storeEarned(mergeEarned(readEarned(), saved.earned));
      for (const id of saved.learned) storeLearned(id);
      award();
      for (const slot of SLOTS) {
        const here = restore(slot);
        const there = saved.games.find((game) => game.slot === slot);
        const local = typeof here === "object" ? here : undefined;
        // A new daily puzzle takes the place of the one from another day.
        const isOtherDay = slot === "daily" && local && there && local.date !== there.date;
        const choice = isOtherDay
          ? (there.date ?? "") > (local.date ?? "") ? "there" : "here"
          : chooseGame(local && describe(local), there && describe(there), state.games[slot]);
        if (choice === "ask" && local && there) conflicts.push({ slot, here: local, there });
        if (choice !== "there" || !there) continue;
        storeAsIs(there);
        state.games[slot] = there.at ?? 0;
        changed.push(GAME_KEYS[slot]);
      }
      // Settings follow the last change. A new device takes them over.
      const here = JSON.stringify(parseSettings(localStorage.getItem(SETTINGS_KEY)));
      const there = saved.settings && JSON.stringify(saved.settings);
      if (there && there !== here && (isFirst || here === state.settings)) {
        storeSettings(saved.settings!);
        state.settings = there;
        changed.push(SETTINGS_KEY);
      }
      keep(state);
    }
  } finally {
    isApplying = false;
  }
  // The page treats it like a change in another tab.
  for (const key of changed) window.dispatchEvent(new StorageEvent("storage", { key }));

  // Without fields that JSON leaves out, to compare it with what comes back.
  const data = JSON.parse(JSON.stringify({ ...collect(), devices: state.devices }));
  const games = { ...state.games };
  for (const slot of SLOTS) {
    const conflict = conflicts.find((conflict) => conflict.slot === slot);
    if (conflict) {
      // The cloud keeps its own until the player has decided.
      data.games[slot] = (remote as { games: Record<Slot, string> }).games[slot];
      continue;
    }
    const session = restore(slot);
    if (typeof session === "object") games[slot] = session.at ?? 0;
  }
  return { state, conflicts, data, games, settings: JSON.stringify(data.settings) };
}
