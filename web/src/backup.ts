import init from "../wasm/rsdoku_wasm.js";
import { nameDate, today } from "./daily";
import { isDate } from "./dates";
import { element, onChoice } from "./dom";
import { pick } from "./language";
import { readPuzzle } from "./puzzle-text";
import { type Earned, mergeEarned, parseEarned } from "./achievements";
import { award } from "./awards";
import { canShareFile, download } from "./files";
import { type GameRecord, parseRecords } from "./records";
import { type Settings, parseSettings, readSettings, storeSettings } from "./settings";
import { type Stats, mergeStats, parseStats } from "./stats";
import {
  type Session,
  type Slot,
  isUnfinished,
  learnedLessons,
  readEarned,
  readRecords,
  readSession,
  readStats,
  restore,
  store,
  storeEarned,
  storeLearned,
  storeRecords,
  storeStats,
  storeTypedPuzzle,
  storedText,
  typedPuzzle,
} from "./storage";

const APP = "rsdoku";
/** Far more than a backup takes. */
const LARGEST_FILE = 1_000_000;
/** In the order to store them, so that the free game is the one to go on with
    unless there is a puzzle for a day. */
const SLOTS: Slot[] = ["free", "skill", "past", "daily"];

interface Backup {
  date: string;
  games: Session[];
  stats: Stats;
  records: GameRecord[];
  earned: Earned;
  learned: string[];
  /** Missing if the backup has none, so that the ones here stay. */
  settings?: Settings;
  solver: string;
}

const dialog = element<HTMLDialogElement>("restore-dialog");
const words = element("restore-text");
const yes = element<HTMLButtonElement>("restore-yes");

let pending: Backup | null = null;
/** Whether the page still shows what was there before. */
let isOutdated = false;

onChoice(dialog, (choice) => {
  if (choice === "yes" && pending) {
    apply(pending);
    isOutdated = true;
    show(pick("已恢复。", "Your backup has been restored."), false);
  } else if (isOutdated) {
    location.reload();
  }
  pending = null;
});

// Escape, or going back on a phone. The next move would undo what was restored.
dialog.addEventListener("cancel", () => {
  if (isOutdated) location.reload();
});

/** Saves everything to a file. */
export async function saveBackup() {
  const games = Object.fromEntries(SLOTS.map((slot) => [slot, storedText(slot)]));
  const backup = {
    app: APP,
    version: 1,
    date: today(),
    games,
    stats: readStats(),
    records: readRecords(),
    achievements: readEarned(),
    learned: [...learnedLessons()],
    settings: readSettings(),
    solver: typedPuzzle(),
  };
  const name = `rsdoku-${backup.date}.json`;
  const file = new File([JSON.stringify(backup)], name, { type: "application/json" });
  // On phones, that is the way to keep a file or send it to another device.
  if (matchMedia("(pointer: coarse)").matches && canShareFile(file)) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      // Fall back to downloading.
    }
  }
  download(file);
}

/** Reads a file and asks before restoring it. */
export async function openBackup(file: File) {
  await init();
  pending = file.size <= LARGEST_FILE ? parse(await file.text()) : null;
  if (!pending) {
    show(
      pick("这不是 rsdoku 的备份文件，或者文件已损坏。现有的记录没有变。", "This is not a backup from rsdoku, or it is damaged. Nothing has changed."),
      false,
    );
    return;
  }
  const { date, stats, games } = pending;
  const solved = Object.values(stats.tallies).reduce((sum, tally) => sum + tally.solved, 0);
  const unfinished = games.filter(isUnfinished).length;
  const lost = games.filter(replaces).filter(({ slot }) => {
    const here = restore(slot);
    return typeof here === "object" && isUnfinished(here);
  }).length;
  const when = date && nameDate(date);
  show(
    pick(
      `${when ? `${when}的备份：` : "备份里有："}完成 ${solved} 局，没做完的 ${unfinished} 局。战绩会和这里的合并，同一项取较好的记录。`,
      `${when ? `Backup of ${when}` : "This backup"}: ${solved} solved, ${unfinished} unfinished. Statistics are combined with the ones here, keeping the better of each.`,
    ) +
      (lost > 0
        ? pick(`这里有 ${lost} 局没做完的会被替换，无法找回。`, ` It replaces ${lost} unfinished ${lost === 1 ? "game" : "games"} here, which cannot be recovered.`)
        : ""),
    true,
  );
}

function show(text: string, asks: boolean) {
  words.textContent = text;
  yes.hidden = !asks;
  element("restore-no").textContent = asks ? pick("取消", "Cancel") : pick("好", "OK");
  // The dialog may be about to close, as after a choice.
  setTimeout(() => dialog.open || dialog.showModal());
}

/** Returns null unless it is a backup. Parts that make no sense are left out. */
function parse(text: string): Backup | null {
  let saved;
  try {
    saved = JSON.parse(text);
  } catch {
    return null;
  }
  if (saved?.app !== APP) return null;
  const games = SLOTS.map((slot) => readSession(slot, saved.games?.[slot]));
  return {
    date: isDate(saved.date) ? saved.date : "",
    games: games.filter((game) => typeof game === "object"),
    stats: parseStats(JSON.stringify(saved.stats ?? null)),
    records: parseRecords(JSON.stringify(saved.records ?? [])),
    earned: parseEarned(JSON.stringify(saved.achievements ?? {})),
    learned: Array.isArray(saved.learned)
      ? saved.learned.filter((id: unknown) => typeof id === "string").slice(0, 100)
      : [],
    settings:
      typeof saved.settings === "object" ? parseSettings(JSON.stringify(saved.settings)) : undefined,
    solver: readPuzzle(String(saved.solver ?? "")) ?? "",
  };
}

/** Whether a game from a backup takes the place of the one here. */
function replaces(game: Session): boolean {
  const here = restore(game.slot);
  if (typeof here !== "object") return true;
  if (here.game.puzzle() === game.game.puzzle() && here.date === game.date) {
    return countDigits(game) > countDigits(here);
  }
  if (game.slot === "daily") return (game.date ?? "") > (here.date ?? "");
  return isUnfinished(game) || !isUnfinished(here);
}

function countDigits({ game }: Session): number {
  return game.digits().filter(Boolean).length;
}

function apply({ games, stats, records, earned, learned, settings, solver }: Backup) {
  for (const game of games) if (replaces(game)) store(game);
  storeStats(mergeStats(readStats(), stats));
  storeRecords(records);
  storeEarned(mergeEarned(readEarned(), earned));
  for (const id of learned) storeLearned(id);
  // Both halves together may be enough for more.
  award();
  if (settings) storeSettings(settings);
  if (solver && !typedPuzzle()) storeTypedPuzzle(solver);
}
