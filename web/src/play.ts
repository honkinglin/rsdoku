import init, { Difficulty, type HintStep, MoveResult, Technique } from "../wasm/rsdoku_wasm.js";
import type { Achievement } from "./achievements";
import { award } from "./awards";
import { badgeImage } from "./badge";
import { openCalendar, startCalendar } from "./calendar";
import { dailyPuzzle, nameDate, today } from "./daily";
import { FIRST_DAY, isDate } from "./dates";
import { element, onChoice } from "./dom";
import {
  buildGrid,
  drawChain,
  followArrow,
  hintNotes,
  isAlternate,
  makeInteractive,
  noteElement,
  setDigit,
  setKind,
} from "./grid";
import { digitsIn, explain, firstLook, nameCell, nameTechnique, nudge, unitContains, unitsAt } from "./hint";
import { pick } from "./language";
import { NAMES, SKILLS, type SkillName, lessonFor, slug } from "./lesson-names";
import { kindOf, newGame } from "./kinds";
import { LEVELS, LEVEL_ORDER, categoryOf, nameLevel } from "./levels";
import { lessonUrl, localizeLinks, siteUrl } from "./links";
import { pop, shake, sweep } from "./motion";
import { diagonalsAt, isOnBoard, type Kind, sizeOf } from "./puzzle-text";
import { type Review, review } from "./review";
import { SETTINGS_KEY, type Settings, readSettings, storeSettings } from "./settings";
import { linkTo, share, takeLinkedPuzzle } from "./share";
import { skillPuzzle } from "./skill";
import { addWin, currentStreak, formatTime } from "./stats";
import {
  type Session,
  isKeyOf,
  kindIn,
  isUnfinished,
  keepStorage,
  lastSlot,
  readStats,
  restore,
  store,
  storeRecords,
  storeStats,
  storeTime,
} from "./storage";

const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const CENTER = 40;
const COLORS: [chinese: string, english: string][] = [
  ["橙色", "orange"],
  ["绿色", "green"],
  ["青色", "teal"],
  ["蓝色", "blue"],
  ["紫色", "purple"],
  ["粉色", "pink"],
];

const board = element("board");
const keypad = element("keypad");
const palette = element("palette");
const status = element("status");
const clock = element("clock");
const pauseButton = element<HTMLButtonElement>("pause");
const pauseDialog = element<HTMLDialogElement>("pause-dialog");
const notesButton = element<HTMLButtonElement>("notes");
const colorButton = element<HTMLButtonElement>("color");
const fillButton = element<HTMLButtonElement>("fill-notes");
const undoButton = element<HTMLButtonElement>("undo");
const redoButton = element<HTMLButtonElement>("redo");
const hintButton = element<HTMLButtonElement>("hint");
const hintPanel = element("hint-panel");
const hintNext = element<HTMLButtonElement>("hint-next");
const levels = element("levels");
const winDialog = element<HTMLDialogElement>("win-dialog");
const replaceDialog = element<HTMLDialogElement>("replace-dialog");
const modesDialog = element<HTMLDialogElement>("modes-dialog");
const settingsDialog = element<HTMLDialogElement>("settings-dialog");

const settings = readSettings();

let session: Session;
/** Whether the browser took the last move. */
let isStored = true;
let difficulty: Difficulty;
/** What to do once the player agrees to give up the current game. */
let replaceGame: (() => void) | null = null;
/** When the clock was last brought up to date. */
let lastTick = performance.now();
let selected = CENTER;
/** What the keys fill in. */
let mode: "digits" | "notes" | "colors" = "digits";
/** The steps being explained and which one is showing. */
/** The hint on display. At first it only says where to look, until the player
    asks to be told. */
let hint: { steps: HintStep[]; index: number; isTold: boolean } | null = null;
/** The digits on display. */
let shown: ArrayLike<number> = [];
/** Wrong digits to point out, when a hint was asked for or always. */
let mistakes = new Set<number>();
/** With digits first, the digit or color that goes into the next cells. */
let chosen: number | null = null;

const cells = buildBoard();
const digitKeys = buildKeypad();
const colorKeys = buildPalette();

function buildBoard(): HTMLElement[] {
  const cells = buildGrid(board);
  makeInteractive(board, cells, pressCell);
  return cells;
}

function buildKeypad(): HTMLButtonElement[] {
  return DIGITS.map((digit) => {
    const key = document.createElement("button");
    key.type = "button";
    key.append(String(digit), document.createElement("small"));
    key.addEventListener("click", () => pressKey(digit));
    keypad.append(key);
    return key;
  });
}

function buildPalette(): HTMLButtonElement[] {
  const keys = COLORS.map((_, i) => {
    const key = document.createElement("button");
    key.type = "button";
    key.dataset.color = String(i + 1);
    key.addEventListener("click", () => pressKey(i + 1));
    return key;
  });
  const clear = document.createElement("button");
  clear.type = "button";
  clear.id = "clear-colors";
  clear.addEventListener("click", clearColors);
  palette.append(...keys, clear);
  return keys;
}

function pressKey(digit: number) {
  if (!settings.digitFirst) {
    enter(digit);
    return;
  }
  chosen = chosen === digit ? null : digit;
  status.textContent = "";
  render();
}

function pressCell(index: number) {
  const isExplaining = hint !== null;
  select(index);
  const { game } = session;
  if (chosen === null || isExplaining) return;
  if (mode === "colors") paint(chosen);
  else if (game.isGiven(index)) return;
  // The same digit again takes it back.
  else if (mode === "digits" && shown[index] === chosen) erase();
  else enter(chosen);
}

function select(index: number) {
  selected = index;
  hint = null;
  status.textContent = "";
  render();
  cells[index]?.focus({ preventScroll: true });
}

function enter(digit: number) {
  const { game } = session;
  if (mode === "colors") {
    if (digit <= COLORS.length) paint(digit);
    return;
  }
  if (digit > sizeOf(kind())) return;
  finishMove(mode === "notes" ? game.toggleNote(selected, digit) : game.place(selected, digit));
}

/** Colors the selected cell. The same color again takes it away. */
function paint(color: number) {
  const colors = (session.colors ??= Array(81).fill(0));
  colors[selected] = colors[selected] === color ? 0 : color;
  colorsChanged();
}

function clearColors() {
  session.colors = undefined;
  colorsChanged();
}

function colorsChanged() {
  isStored = store(session);
  hint = null;
  render();
}

function erase() {
  if (mode === "colors") {
    paint(0);
    return;
  }
  finishMove(session.game.erase(selected));
}

function finishMove(result: MoveResult) {
  if (result === MoveResult.GivenCell) {
    status.textContent = pick("这是题目给出的数字，不能改", "This digit is part of the puzzle");
    shake(cells[selected]);
  } else if (result === MoveResult.FilledCell) {
    status.textContent = pick("先擦除这个数字，再记笔记", "Erase the digit before adding notes");
  } else {
    void keepStorage();
    const before = shown;
    const win = countWin();
    gameChanged(win?.news);
    animateMove(before, win);
  }
}

/** Answers a digit that was filled in. `before` holds the digits from before. */
function animateMove(before: ArrayLike<number>, win: Win | null) {
  const digits = shown;
  if (digits[selected] === before[selected] || !digits[selected]) return;
  if (mistakes.has(selected)) shake(cells[selected]);
  else pop(cells[selected]);
  const all = cells.map((_, index) => index);
  if (session.game.isSolved()) {
    const time = sweep(cells, all, selected);
    const { game } = session;
    // Unless the player is already somewhere else by then.
    const isStillHere = () =>
      session.game === game && !document.querySelector("dialog[open]");
    if (win) setTimeout(() => isStillHere() && showWin(win), time);
    return;
  }
  const finished = unitsAt(selected, kind())
    .map((unit) => all.filter((index) => unitContains(unit, index, kind())))
    .filter((unit) => new Set(unit.map((index) => digits[index]).filter(Boolean)).size === sizeOf(kind()));
  sweep(cells, [...new Set(finished.flat())], selected);
}

interface Win {
  /** What is worth telling about it, or empty. */
  news: string;
  isRecord: boolean;
  best: number | undefined;
  /** Daily puzzles solved on days in a row. */
  days: number;
  earned: Achievement[];
  result: Review | null;
}

/** Adds the game to the statistics if it has just been solved. */
function countWin(): Win | null {
  const { game, slot, seconds, hinted = false, told, date } = session;
  if (!game.isSolved() || session.counted) return null;
  session.counted = true;
  const category = date ? "daily" : categoryOf(difficulty, kindOf(game));
  const late = slot === "past";
  const stats = readStats();
  // A daily puzzle only counts the first time.
  const isRepeat = date !== undefined && stats.days.includes(date);
  const isRecord = addWin(stats, { category, seconds, hinted, date, late });
  storeStats(stats);
  const result = review(game.puzzle());
  if (!isRepeat) {
    const used = result?.used.reduce((set, [technique]) => set | (1 << technique), 0);
    const skill = slot === "skill" ? currentSkill() : undefined;
    storeRecords([
      { at: Date.now(), category, seconds: seconds && Math.floor(seconds), hinted, best: isRecord, date, skill, used, told },
    ]);
  }
  const days = date && !late ? currentStreak(stats, date) : 0;
  let news = "";
  if (isRecord) news = pick("，新纪录！", " A new best!");
  else if (days > 1) news = pick(`，每日一题连续 ${days} 天`, ` ${days} days in a row.`);
  return { news, isRecord, best: stats.tallies[category].best, days, earned: award(), result };
}

function showWin({ isRecord, best, days, earned, result }: Win) {
  const { seconds, hinted, date, slot } = session;
  const time = element("win-time");
  time.hidden = seconds === undefined;
  time.textContent = formatTime(seconds ?? 0);
  element("win-level").textContent = date
    ? pick("每日一题 ", "Daily puzzle, ") + nameDate(date)
    : pick(...nameLevel(difficulty, kind()));

  const news: string[] = [];
  if (isRecord) news.push(pick("新纪录！", "A new best!"));
  else if (hinted) news.push(pick("用过提示，不算最佳用时", "Times with hints do not count as a best"));
  else if (best !== undefined) news.push(pick("最佳 ", "Best ") + formatTime(best));
  if (days > 1) news.push(pick(`连续 ${days} 天`, `${days} days in a row`));
  element("win-news").textContent = news.join(pick("，", ". "));
  element("win-again").textContent = {
    free: pick("再来一局", "Play another"),
    daily: pick("去玩经典数独", "Play classic Sudoku"),
    past: pick("再挑一天", "Choose another day"),
    skill: pick("再练一局", "Practice again"),
    diagonal: pick("再来一局", "Play another"),
    mini: pick("再来一局", "Play another"),
  }[slot];
  element("win-earned").replaceChildren(
    ...earned.map(({ badge, title }) => {
      const item = document.createElement("li");
      item.append(badgeImage(badge), `${pick("新成就：", "New achievement: ")}${pick(...title)}`);
      return item;
    }),
  );
  showReview(result);
  winDialog.showModal();
}

const isTold = (technique: Technique) => !!((session.told ?? 0) & (1 << technique));

/** Lists the techniques that the puzzle takes, with links to their lessons. */
function showReview(result: Review | null) {
  const puzzle = session.game.puzzle();
  element("win-review").hidden = !result;
  if (!result) return;
  element("win-skills").replaceChildren(
    ...result.used.map(([technique, times]) => {
      const link = document.createElement("a");
      link.href = lessonUrl(lessonFor(technique));
      link.textContent = nameTechnique(technique);
      const item = document.createElement("li");
      item.append(link, ` ×${times}`);
      if (isTold(technique)) item.append(pick("（看过讲解）", " (explained)"));
      return item;
    }),
  );
  const { technique, filled, index } = result.hardest;
  const hardest = element<HTMLAnchorElement>("win-hardest");
  hardest.hidden = technique <= Technique.NakedSingle;
  hardest.href = siteUrl(`${pick("zh", "en")}/solver/#${puzzle}/${filled}/${index}`);
  hardest.textContent = pick(
    `看最难的一步：${nameTechnique(technique)}`,
    `See the hardest step: ${nameTechnique(technique)}`,
  );
}

function onWinChoice(choice: string) {
  if (choice === "again" && session.slot === "daily") location.hash = "#play";
  else if (choice === "again" && session.slot === "past") openCalendar(session.date);
  else if (choice === "again" && session.slot === "skill") void newSkill(currentSkill());
  else if (choice === "again") openNew(difficulty, "", SLOTS[kind()]);
  else if (choice === "share") void shareResult();
}

/** Offers an image of how the game went, which does not show the solution. */
async function shareResult() {
  const { game, seconds, hinted = false, date } = session;
  const [chinese, english] = LEVELS[difficulty];
  const level = date
    ? pick("每日一题 ", "Daily puzzle, ") + nameDate(date)
    : {
        classic: pick(`${chinese}数独`, `${english} Sudoku`),
        diagonal: pick(`${chinese}对角线数独`, `${english} diagonal Sudoku`),
        mini: pick(`${chinese} 6×6 数独`, `${english} 6×6 Sudoku`),
      }[kind()];
  const link = linkTo(game);
  const [{ drawResult }, { openImage }] = await Promise.all([import("./card"), import("./share-image")]);
  const canvas = await drawResult({ puzzle: game.puzzle(), level, seconds, hinted });
  const time = seconds === undefined ? "" : formatTime(seconds);
  await openImage(
    canvas,
    "rsdoku",
    pick(
      `我完成了一局${level}${time && `，用时 ${time}`}`,
      `Solved: ${level}${time && ` in ${time}`}`,
    ),
    link,
    pick("复制这题的链接", "Copy link to the puzzle"),
  );
}

async function sharePuzzle() {
  status.textContent = await share(linkTo(session.game));
}

function fillNotes() {
  session.game.fillNotes();
  gameChanged();
}

function travel(step: "undo" | "redo") {
  const changed = session.game[step]();
  if (changed === undefined) return;
  selected = changed;
  gameChanged(countWin()?.news);
}

function switchMode(next: typeof mode) {
  const before = mode;
  mode = mode === next ? "digits" : next;
  // A digit is not a color.
  if (before === "colors" || mode === "colors") chosen = null;
  hint = null;
  render();
}

/** Switches to another game. The current one is already stored. */
function open(next: Session, message = "") {
  if (session) {
    storeTime(session);
    session.game.free();
  }
  pauseDialog.close();
  session = next;
  difficulty = next.game.difficulty();
  selected = CENTER;
  mode = "digits";
  chosen = null;
  gameChanged();
  if (message) status.textContent = message;
}

/** Where the games are that anyone can start at any level. */
type OpenSlot = "free" | "diagonal" | "mini";
const SLOTS: Record<Kind, OpenSlot> = { classic: "free", diagonal: "diagonal", mini: "mini" };

/** How the game on the board is played. */
const kind = () => kindIn(session.slot);

function openNew(level: Difficulty, message?: string, slot: OpenSlot = "free") {
  open({ slot, game: newGame(kindIn(slot), level), seconds: 0 }, message);
}

/** Goes on with a stored game, or starts one if there is none. */
function openStored(slot: OpenSlot, level = Difficulty.Easy) {
  if (session) storeTime(session);
  const saved = restore(slot);
  if (typeof saved === "object") open(saved);
  else if (saved === "none") openNew(level, "", slot);
  else {
    openNew(
      level,
      pick("上次的进度读不出来，已开始新的一局", "Your last game could not be read. This is a new one."),
      slot,
    );
  }
}

function openDaily() {
  if (session) storeTime(session);
  const saved = restore("daily");
  open(typeof saved === "object" && saved.date === today() ? saved : dailyPuzzle(today()));
}

/** Opens the puzzle of an earlier day, asking first if it would replace another
    one that is unfinished. */
function openPast(date: string) {
  if (session?.date === date) return;
  if (session) storeTime(session);
  // One that was begun on its day, and is not finished yet.
  for (const saved of [restore("daily"), restore("past")]) {
    if (typeof saved !== "object") continue;
    if (saved.date === date) {
      open(saved);
      return;
    }
    if (saved.slot === "daily" || !isUnfinished(saved)) {
      saved.game.free();
      continue;
    }
    // The question is about this one, so it has to be on the board.
    if (session?.date === saved.date) saved.game.free();
    else open(saved);
    history.replaceState(null, "", `#daily/${saved.date}`);
    askToReplace(
      pick(`改做${nameDate(date)}的题？`, `Play the puzzle of ${nameDate(date)}?`),
      pick("改做这天", "Play it"),
      () => {
        open(dailyPuzzle(date));
        history.replaceState(null, "", `#daily/${date}`);
      },
    );
    return;
  }
  open(dailyPuzzle(date));
}

/** The technique that the puzzle on the board is for. */
function currentSkill(): SkillName {
  const name = Technique[session.game.hardestTechnique() ?? 0];
  return SKILLS.find((skill) => skill === name) ?? "HiddenSingle";
}

/** Opens a puzzle to practice a technique, asking first if it would replace
    one that is unfinished. */
async function openSkill(name: SkillName) {
  if (session?.slot === "skill" && currentSkill() === name) return;
  if (session) storeTime(session);
  const saved = restore("skill");
  if (typeof saved !== "object") {
    await newSkill(name);
    return;
  }
  // The question is about this one, so it has to be on the board.
  if (session?.slot === "skill") saved.game.free();
  else open(saved);
  const other = currentSkill();
  if (other === name && !session.game.isSolved()) return;
  history.replaceState(null, "", hashOf(session));
  if (isUnfinished(session)) {
    askToReplace(
      pick(`改练“${NAMES[name][0]}”？`, `Practice this instead: ${NAMES[name][1]}?`),
      pick("改练这个", "Practice it"),
      () => void newSkill(name),
    );
  } else {
    await newSkill(name);
  }
}

async function newSkill(name: SkillName) {
  const before = session;
  let next: Session;
  try {
    next = await skillPuzzle(name);
  } catch {
    // The list of puzzles did not arrive.
    if (!session) openStored("free");
    status.textContent = pick("题目没有加载出来，检查网络后再试", "The puzzle did not load. Check your connection and try again.");
    return;
  }
  // The player may have gone elsewhere in the meantime.
  if (session !== before) {
    next.game.free();
    return;
  }
  open(next, pick(`这局要用到“${NAMES[name][0]}”`, `This one takes: ${NAMES[name][1]}`));
  history.replaceState(null, "", hashOf(session));
  markPage();
}

function chooseMode() {
  for (const slot of ["mini", "diagonal"]) {
    const levels = LEVEL_ORDER.map((level) => {
      const button = document.createElement("button");
      button.value = `${slot}-${level}`;
      button.textContent = pick(...LEVELS[level]);
      return button;
    });
    element(`${slot}-levels`).replaceChildren(...levels);
  }
  const names = SKILLS.map((name) => {
    const button = document.createElement("button");
    button.value = name;
    button.textContent = pick(...NAMES[name]);
    return button;
  });
  element("skill-list").replaceChildren(...names);
  modesDialog.showModal();
}

function onModeChoice(choice: string) {
  const [, slot, level] = choice.match(/^(mini|diagonal)-(\d)$/) ?? [];
  if (slot) {
    startLevel(Number(level), slot as OpenSlot);
    return;
  }
  const name = SKILLS.find((skill) => skill === choice);
  if (!name) return;
  if (session.slot === "skill" && currentSkill() === name) startSkill();
  else location.hash = `#skill/${slug(name)}`;
}

/** Another puzzle for the same technique. */
function startSkill() {
  const name = currentSkill();
  askToReplace(
    pick(`换一局练“${NAMES[name][0]}”的题？`, `Start another puzzle? ${NAMES[name][1]}`),
    pick("换一局", "Start"),
    () => void newSkill(name),
  );
}

/** The address of a game. */
function hashOf({ slot, date }: Session): string {
  if (slot === "daily") return "#daily";
  if (slot === "past") return `#daily/${date}`;
  if (slot === "diagonal" || slot === "mini") return `#${slot}`;
  return slot === "skill" ? `#skill/${slug(currentSkill())}` : "#play";
}

function openToday() {
  openDaily();
  location.hash = "#daily";
}

function pickDay(date: string) {
  if (date === today()) openToday();
  else location.hash = `#daily/${date}`;
}

/** Opens the puzzle in the address bar, asking first if it would replace an
    unfinished game. */
function openLink() {
  const linked = takeLinkedPuzzle();
  if (linked === "none") return;
  const slot = linked === "invalid" ? "free" : SLOTS[kindOf(linked)];
  if (session?.slot !== slot) openStored(slot);
  if (slot !== "free") history.replaceState(null, "", `#${slot}`);
  if (linked === "invalid") {
    status.textContent = pick(
      "分享链接里的题目不完整或有误，打不开",
      "The puzzle in this link is incomplete or invalid",
    );
  } else if (session.game.puzzle() === linked.puzzle()) {
    linked.free();
  } else {
    askToReplace(pick("打开分享的题目？", "Open the shared puzzle?"), pick("打开", "Open"), () =>
      open({ slot, game: linked, seconds: 0 }),
    );
  }
}

function startLevel(level: Difficulty, slot: OpenSlot = "free") {
  if (session.slot !== slot) {
    openStored(slot, level);
    if (slot !== "free") location.hash = hashOf(session);
    else history.replaceState(null, "", hashOf(session));
    // Go on with the game from before, if that is what was asked for.
    if (difficulty === level && !session.game.isSolved()) return;
  }
  const [chinese, english] = LEVELS[level];
  askToReplace(
    {
      free: pick(`开始新的${chinese}题？`, `Start a new ${english.toLowerCase()} game?`),
      diagonal: pick(`开始新的${chinese}对角线题？`, `Start a new ${english.toLowerCase()} diagonal game?`),
      mini: pick(`开始新的${chinese} 6×6 题？`, `Start a new ${english.toLowerCase()} 6×6 game?`),
    }[slot],
    pick("开始", "Start"),
    () => openNew(level, "", slot),
  );
}

/** Goes ahead at once if there is nothing to lose. */
function askToReplace(title: string, yes: string, action: () => void) {
  if (!isUnfinished(session)) {
    action();
    return;
  }
  replaceGame = action;
  element("replace-title").textContent = title;
  element("replace-yes").textContent = yes;
  if (!replaceDialog.open) replaceDialog.showModal();
}

function onReplaceChoice(choice: string) {
  if (choice === "yes") replaceGame?.();
  replaceGame = null;
}

/** Opens what the address bar names. */
async function route() {
  openLink();
  const [name, detail] = location.hash.slice(1).split("/");
  if (name === "learn") {
    // Lessons used to be part of this page.
    location.replace(lessonUrl(detail));
    return;
  }
  const page = name === "daily" ? "daily" : "play";
  const skill = name === "skill" ? SKILLS.find((skill) => slug(skill) === detail) : undefined;
  if (skill) await openSkill(skill);
  else if (page === "play") {
    const slot = name === "diagonal" || name === "mini" ? name : "free";
    if (session?.slot !== slot) openStored(slot);
  }
  if (page === "daily" && isDate(detail) && detail >= FIRST_DAY && detail < today()) openPast(detail);
  else if (page === "daily" && session?.slot !== "daily") openDaily();
  markPage();
  scrollTo(0, 0);
}

/** Marks the link in the header that leads here. */
function markPage() {
  const page = session.date ? "daily" : "play";
  for (const link of document.querySelectorAll<HTMLElement>("#site-nav a")) {
    if (link.dataset.page === page) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
}

/** Without a page in the address bar, carries on with an unfinished puzzle,
    even if it is a daily one from before midnight. */
function resume() {
  if (!["", "#daily"].includes(location.hash)) return;
  if (location.hash === "" && lastSlot() === "free") return;
  const slot = location.hash === "" ? lastSlot() : "daily";
  const saved = restore(slot);
  if (typeof saved !== "object") return;
  if (!isUnfinished(saved)) {
    saved.game.free();
    return;
  }
  open(saved);
  history.replaceState(null, "", hashOf(saved));
}

function showHint() {
  const { game } = session;
  if (game.isSolved()) return;
  // Asking once more means wanting to know more.
  if (hint && !hint.isTold) return advanceHint();
  session.hinted = true;
  store(session);
  hint = null;
  mistakes = new Set(game.mistakes());
  if (mistakes.size > 0) {
    status.textContent = pick(
      `有 ${mistakes.size} 个数字填错了，先改正标红的`,
      mistakes.size === 1
        ? "The red digit is wrong. Fix it first."
        : `The ${mistakes.size} red digits are wrong. Fix them first.`,
    );
    status.append(" ", rewindButton());
  } else {
    const steps = game.hint();
    if (steps.length > 0) {
      hint = { steps, index: 0, isTold: false };
      status.textContent = "";
    } else {
      status.textContent = pick(
        "这道题的下一步太难，提示讲不了",
        "The next step is too hard for the hints to explain",
      );
    }
  }
  render();
  // Just enough for the buttons to show on a small phone.
  document.getElementById("rewind")?.scrollIntoView({ block: "nearest" });
  if (!hint) return;
  hintNext.focus({ preventScroll: true });
  hintNext.scrollIntoView({ block: "nearest" });
}

/** Goes back to before the first mistake. It goes away with the message that it
    is in. */
function rewindButton(): HTMLElement {
  const button = document.createElement("button");
  button.type = "button";
  button.id = "rewind";
  button.textContent = pick("回到出错之前", "Undo to before the mistake");
  button.addEventListener("click", () => {
    const count = session.game.undoMistakes();
    gameChanged();
    if (!isStored) return;
    status.textContent = pick(
      `撤销了 ${count} 步，回到出错之前。点“重做”可以找回。`,
      count === 1 ? "Undid 1 move. Redo brings it back." : `Undid ${count} moves. Redo brings them back.`,
    );
  });
  return button;
}

/** Explains the hint, shows its next step, or fills in the digit after the last. */
function advanceHint() {
  if (!hint) return;
  const step = hint.steps[hint.index];
  if (!hint.isTold) {
    hint.isTold = true;
    noteTold();
    render();
    return;
  }
  if (hint.index < hint.steps.length - 1) {
    hint.index += 1;
    noteTold();
    render();
    return;
  }
  const cell = step?.cells[0];
  const [digit] = digitsIn(step?.digits ?? 0);
  if (cell === undefined || digit === undefined) return;
  select(cell);
  finishMove(session.game.place(cell, digit));
}

/** Remembers that the technique on display had to be explained. A single that
    follows from harder steps is not what the player was missing. */
function noteTold() {
  if (!hint) return;
  const { steps, index } = hint;
  const step = steps[index];
  if (!step || (index > 0 && index === steps.length - 1)) return;
  session.told = (session.told ?? 0) | (1 << step.technique);
  store(session);
}

function closeHint() {
  if (hint) select(selected);
}

/** Adds the time since the last tick, unless the player cannot be playing. */
function tick() {
  const now = performance.now();
  // Ticks are far apart after the computer was asleep.
  const passed = Math.min(now - lastTick, 2000) / 1000;
  lastTick = now;
  const paused = document.hidden || document.querySelector("dialog[open]");
  if (paused || session.seconds === undefined || session.game.isSolved()) return;
  session.seconds += passed;
  renderClock();
}

function renderClock() {
  const { seconds } = session;
  clock.hidden = !settings.clock;
  pauseButton.hidden = clock.hidden || seconds === undefined || session.game.isSolved();
  clock.textContent = seconds === undefined ? "" : formatTime(seconds);
}

/** Hides the board. The clock stands still while any dialog is open. */
function pause() {
  if (pauseButton.hidden) return;
  element("pause-time").textContent = clock.textContent;
  storeTime(session);
  pauseDialog.showModal();
}

function describeWin(news: string): string {
  const { seconds } = session;
  if (seconds === undefined) return pick("全对！这局完成了", "All correct. Well done!") + news;
  const time = formatTime(seconds);
  return pick(`全对！用时 ${time}`, `All correct in ${time}!`) + news;
}

/** Saves and redraws after any change to the game. */
function gameChanged(news = "") {
  const { game } = session;
  hint = null;
  findMistakes();
  isStored = store(session);
  if (game.isSolved()) status.textContent = describeWin(news);
  else if (!isStored) status.textContent = pick(
      "浏览器不允许保存，刷新后进度会丢失",
      "This browser blocks saving. Reloading will lose your progress.",
    );
  else status.textContent = "";
  render();
}

function render() {
  const { game, date } = session;
  const digits = game.digits();
  shown = digits;
  const notes = game.notes();
  const conflicts = new Set(game.conflicts());
  const step = hint?.steps[hint.index];
  const told = hint?.isTold ? step : undefined;
  const look = step && (told ?? firstLook(step));
  const solved = game.isSolved();
  const rules = kind();
  const size = sizeOf(rules);
  // All of them are there, so the next cell takes another digit.
  if (mode !== "colors" && digits.filter((digit) => digit === chosen).length >= size) chosen = null;
  const chosenDigit = mode === "colors" ? null : chosen;
  const current = chosenDigit ?? digits[selected];
  const near = unitsAt(selected, rules);

  const label = {
    classic: pick("数独棋盘", "Sudoku board"),
    diagonal: pick("对角线数独棋盘", "Diagonal Sudoku board"),
    mini: pick("6×6 数独棋盘", "6×6 Sudoku board"),
  }[rules];
  board.setAttribute("aria-label", label);
  setKind(board, rules);
  drawChain(board, told);
  cells.forEach((cell, index) => {
    const digit = digits[index] ?? 0;
    const marks = digitsIn(notes[index] ?? 0);
    const given = game.isGiven(index);
    const isSelected = index === selected;
    const wrong = conflicts.has(index) || mistakes.has(index);

    cell.classList.toggle("given", given);
    cell.classList.toggle("same", !step && !solved && digit !== 0 && digit === current);
    cell.classList.toggle("peer", !step && !solved && chosenDigit === null && near.some((unit) => unitContains(unit, index, rules)));
    cell.classList.toggle("conflict", wrong);
    cell.classList.toggle("unit", !!look && look.units.some((unit) => unitContains(unit, index, rules)));
    cell.classList.toggle("pattern", !!look && look.cells.includes(index));
    cell.classList.toggle("alternate", !!told && isAlternate(told, index));
    // What is wrong and what a hint is about matter more.
    const color = step || wrong ? 0 : (session.colors?.[index] ?? 0);
    if (color) cell.dataset.color = String(color);
    else delete cell.dataset.color;
    cell.setAttribute("aria-selected", String(isSelected));
    cell.tabIndex = isSelected ? 0 : -1;
    cell.setAttribute("aria-label", describe(index, digit, marks, given, wrong, color));

    if (digit !== 0) setDigit(cell, digit);
    else if (told) cell.replaceChildren(...hintNotes(told, index));
    else cell.replaceChildren(...marks.map((mark) => noteElement(mark)));
  });

  digitKeys.forEach((key, i) => {
    const used = digits.filter((digit) => digit === i + 1).length;
    const left = Math.max(0, size - used);
    key.hidden = i >= size;
    key.classList.toggle("done", left === 0);
    if (settings.digitFirst) key.setAttribute("aria-pressed", String(chosen === i + 1));
    else key.removeAttribute("aria-pressed");
    key.setAttribute("aria-label", pick(`${i + 1}，还剩 ${left} 个`, `${i + 1}, ${left} left`));
    const count = key.querySelector("small");
    if (count) count.textContent = String(left);
  });

  keypad.classList.toggle("mini", rules === "mini");
  keypad.hidden = mode === "colors";
  palette.hidden = mode !== "colors";
  colorKeys.forEach((key, i) => {
    if (settings.digitFirst) key.setAttribute("aria-pressed", String(chosen === i + 1));
    else key.removeAttribute("aria-pressed");
    key.setAttribute("aria-label", pick(...(COLORS[i] ?? ["", ""])));
  });
  const clear = element<HTMLButtonElement>("clear-colors");
  clear.textContent = pick("清除颜色", "Clear colors");
  clear.disabled = !session.colors?.some(Boolean);
  colorButton.setAttribute("aria-pressed", String(mode === "colors"));

  renderClock();
  renderHintPanel();
  hintButton.disabled = solved;
  document.body.classList.toggle("noting", mode === "notes");
  fillButton.disabled = !digits.some((digit, index) => digit === 0 && !notes[index] && isOnBoard(index, rules));
  notesButton.setAttribute("aria-pressed", String(mode === "notes"));
  undoButton.disabled = !game.canUndo();
  redoButton.disabled = !game.canRedo();
  renderHead(date);
  const left = size * size - digits.filter(Boolean).length;
  element("left").textContent = pick(`还剩 ${left} 格`, left === 1 ? "1 cell left" : `${left} cells left`);
  document.body.classList.toggle("solved", solved);
}

/** What is being played: a level to choose, or the puzzle of a day. */
function renderHead(date: string | undefined) {
  levels.hidden = !!date;
  const isSkill = session.slot === "skill";
  const rules = kind();
  const isMode = isSkill || rules !== "classic";
  for (const button of levels.querySelectorAll("button")) {
    const isCurrent = button.id === "modes" ? isMode : !isMode && Number(button.value) === difficulty;
    button.setAttribute("aria-pressed", String(!date && isCurrent));
  }
  const note = element<HTMLAnchorElement>("mode-note");
  note.hidden = !isMode;
  element("invite").hidden = isMode;
  if (isSkill) {
    const name = currentSkill();
    note.href = lessonUrl(slug(name));
    element("mode-note-title").textContent = pick(`这局练“${NAMES[name][0]}”`, `Practicing: ${NAMES[name][1]}`);
    element("mode-note-text").textContent = pick(
      "至少有一步只有它能解开。忘了怎么用？看看课程。",
      "At least one step takes it. Not sure how it works? See the lesson.",
    );
  } else if (rules !== "classic") {
    const [chinese, english] = LEVELS[difficulty];
    const isMini = rules === "mini";
    note.href = lessonUrl(rules);
    element("mode-note-title").textContent = isMini
      ? pick(`6×6 迷你数独（${chinese}）`, `Mini Sudoku, 6×6 (${english.toLowerCase()})`)
      : pick(`对角线数独（${chinese}）`, `Diagonal Sudoku (${english.toLowerCase()})`);
    element("mode-note-text").textContent = isMini
      ? pick(
          "每行、每列、每宫里，1 到 6 各出现一次。第一次玩？看看讲解。",
          "Each row, column and box has the digits 1 to 6 once. New to this? See the lesson.",
        )
      : pick(
          "两条长对角线上，1 到 9 也各出现一次。第一次玩？看看讲解。",
          "Both long diagonals have each digit once, too. New to this? See the lesson.",
        );
  }
  element("new").hidden = !!date;
  element("calendar").hidden = !date;
  element("today").hidden = !date || date === today();
  const title = element("play-title");
  title.classList.toggle("hidden-text", !date);
  if (!date) {
    title.textContent = pick("数独", "Sudoku");
    return;
  }
  const days = date === today() ? currentStreak(readStats(), date) : 0;
  title.textContent =
    pick("每日一题，", "Daily puzzle, ") +
    nameDate(date) +
    (days > 1 ? pick(`，已连续 ${days} 天`, `, ${days} in a row`) : "");
}

function renderHintPanel() {
  const step = hint?.steps[hint.index];
  hintPanel.hidden = !step;
  document.body.classList.toggle("hinting", !!step);
  if (!hint || !step) return;

  const { steps, index, isTold } = hint;
  const isLast = index === steps.length - 1;
  element("hint-name").textContent = nameTechnique(step.technique);
  element<HTMLAnchorElement>("hint-learn").href = lessonUrl(lessonFor(step.technique));
  element("hint-count").textContent =
    isTold && steps.length > 1 ? pick(`第 ${index + 1}/${steps.length} 步`, `Step ${index + 1} of ${steps.length}`) : "";
  element("hint-text").textContent = isTold ? explain(step, index === 0, kind()) : nudge(step, kind());
  element("hint-close").textContent = isTold ? pick("收起", "Close") : pick("自己想想", "Let me try");
  if (!isTold) hintNext.textContent = pick("告诉我", "Show me");
  else hintNext.textContent = isLast ? pick("填上 ", "Fill in ") + digitsIn(step.digits).join("") : pick("下一步", "Next step");
}

function describe(
  index: number,
  digit: number,
  marks: number[],
  given: boolean,
  conflict: boolean,
  color: number,
): string {
  const parts = [nameCell(index)];
  if (digit !== 0) parts.push(String(digit));
  else if (marks.length > 0) parts.push(pick("笔记 ", "notes ") + marks.join(" "));
  else parts.push(pick("空", "empty"));
  if (kind() === "diagonal" && diagonalsAt(index).length > 0) parts.push(pick("对角线上", "on a diagonal"));
  if (given) parts.push(pick("题目", "given"));
  if (conflict) parts.push(pick("有冲突", "wrong"));
  const colorName = COLORS[color - 1];
  if (colorName) parts.push(pick(...colorName));
  return parts.join(pick("，", ", "));
}

function onKeyDown(event: KeyboardEvent) {
  if (document.querySelector("dialog[open]") || event.altKey) return;
  const key = event.key.toLowerCase();
  const arrowTarget = followArrow(event.key, selected, kind());

  if (event.ctrlKey || event.metaKey) {
    if (key === "z") travel(event.shiftKey ? "redo" : "undo");
    else if (key === "y") travel("redo");
    else return;
  } else if (arrowTarget !== undefined) {
    select(arrowTarget);
  } else if (/^[1-9]$/.test(key)) {
    enter(Number(key));
  } else if (key === "backspace" || key === "delete" || key === "0") {
    erase();
  } else if (key === "n") {
    switchMode("notes");
  } else if (key === "c") {
    switchMode("colors");
  } else if (key === "f") {
    fillNotes();
  } else if (key === "h") {
    showHint();
  } else if (key === "p") {
    pause();
  } else if (key === "escape" && hint) {
    closeHint();
  } else {
    return;
  }
  event.preventDefault();
}

/** Takes over what another tab did to the game that is open here. */
function syncGame() {
  // What is stored is older than what is on the board.
  if (!isStored) return;
  const saved = restore(session.slot);
  if (typeof saved !== "object") return;
  if (saved.game.save() === session.game.save()) {
    session.seconds = saved.seconds;
    session.hinted ||= saved.hinted;
    session.told = (session.told ?? 0) | (saved.told ?? 0) || undefined;
    session.counted ||= saved.counted;
    session.colors = saved.colors;
    session.at = saved.at;
    saved.game.free();
    // A hint is only in this tab, and need not go away.
    if (!hint) render();
    return;
  }
  session.game.free();
  session = saved;
  difficulty = saved.game.difficulty();
  hint = null;
  chosen = null;
  replaceGame = null;
  replaceDialog.close();
  winDialog.close();
  findMistakes();
  status.textContent = saved.game.isSolved() ? describeWin("") : "";
  if (saved.slot === "past" || saved.slot === "skill") history.replaceState(null, "", hashOf(saved));
  render();
}

function findMistakes() {
  mistakes = new Set(settings.mistakes ? session.game.mistakes() : []);
}

/** Takes over settings that were changed elsewhere. */
function syncSettings() {
  Object.assign(settings, readSettings());
  for (const box of settingsDialog.querySelectorAll<HTMLInputElement>("input")) {
    box.checked = settings[box.name as keyof Settings];
  }
  if (!settings.digitFirst) chosen = null;
  findMistakes();
  render();
}

function startSettings() {
  element("settings").addEventListener("click", () => settingsDialog.showModal());
  for (const box of settingsDialog.querySelectorAll<HTMLInputElement>("input")) {
    const name = box.name as keyof Settings;
    box.checked = settings[name];
    box.addEventListener("change", () => {
      settings[name] = box.checked;
      storeSettings(settings);
      if (!settings.digitFirst) chosen = null;
      findMistakes();
      render();
    });
  }
}

/** Sets the text that is not in the page in both languages. */
export function applyLanguage() {
  document.title = pick("数独在线玩，带教程和提示 | rsdoku", "Play Sudoku, with lessons and hints | rsdoku");
  keypad.setAttribute("aria-label", pick("数字键", "Digit keys"));
  palette.setAttribute("aria-label", pick("颜色", "Colors"));
  levels.setAttribute("aria-label", pick("难度", "Difficulty"));
  element("settings").setAttribute("aria-label", pick("游戏设置", "Game settings"));
  element("settings").title = pick("游戏设置", "Game settings");
  pauseButton.setAttribute("aria-label", pick("暂停", "Pause"));
  pauseButton.title = pick("暂停", "Pause");
  localizeLinks();
  if (session) gameChanged();
}

export async function start() {
  await init();
  resume();
  await route();

  document.addEventListener("keydown", onKeyDown);
  notesButton.addEventListener("click", () => switchMode("notes"));
  colorButton.addEventListener("click", () => switchMode("colors"));
  fillButton.addEventListener("click", fillNotes);
  hintButton.addEventListener("click", showHint);
  hintNext.addEventListener("click", advanceHint);
  element("hint-close").addEventListener("click", closeHint);
  undoButton.addEventListener("click", () => travel("undo"));
  redoButton.addEventListener("click", () => travel("redo"));
  pauseButton.addEventListener("click", pause);
  pauseDialog.addEventListener("keydown", (event) => {
    if (event.key.toLowerCase() !== "p") return;
    pauseDialog.close();
    // Or the same key would pause again.
    event.stopPropagation();
  });
  element("share").addEventListener("click", sharePuzzle);
  element("erase").addEventListener("click", erase);
  element("new").addEventListener("click", () =>
    session.slot === "skill" ? startSkill() : startLevel(difficulty, SLOTS[kind()]),
  );
  element("modes").addEventListener("click", chooseMode);
  element("today").addEventListener("click", openToday);
  element("calendar").addEventListener("click", () => openCalendar(session.date));
  startCalendar(pickDay);
  startSettings();
  for (const button of levels.querySelectorAll<HTMLButtonElement>("button[value]")) {
    button.addEventListener("click", () => startLevel(Number(button.value)));
  }
  onChoice(winDialog, onWinChoice);
  onChoice(modesDialog, onModeChoice);
  onChoice(replaceDialog, onReplaceChoice);
  window.addEventListener("hashchange", () => void route());
  setInterval(tick, 500);
  document.addEventListener("visibilitychange", () => {
    // The time away does not count.
    if (document.hidden) {
      storeTime(session);
      return;
    }
    lastTick = performance.now();
    // Tabs that were asleep are not told about changes.
    syncGame();
  });
  window.addEventListener("storage", ({ key }) => {
    if (isKeyOf(session.slot, key)) syncGame();
    if (key === SETTINGS_KEY) syncSettings();
  });
  window.addEventListener("pagehide", () => storeTime(session));
}
