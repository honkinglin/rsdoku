import init, { Difficulty, Game, type HintStep, MoveResult } from "../wasm/rsdoku_wasm.js";
import { openCalendar, startCalendar } from "./calendar";
import { dailyPuzzle, nameDate, today } from "./daily";
import { FIRST_DAY, isDate } from "./dates";
import { element, onChoice } from "./dom";
import {
  buildGrid,
  followArrow,
  hintNotes,
  makeInteractive,
  noteElement,
  setDigit,
} from "./grid";
import { digitsIn, explain, nameCell, nameTechnique, unitContains } from "./hint";
import { pick } from "./language";
import { lessonFor } from "./lesson-names";
import { CATEGORIES, LEVELS } from "./levels";
import { lessonUrl, localizeLinks } from "./links";
import { pop, shake, sweep } from "./motion";
import { type Settings, readSettings, storeSettings } from "./settings";
import { linkTo, share, takeLinkedPuzzle } from "./share";
import { addWin, currentStreak, formatTime } from "./stats";
import {
  type Session,
  isKeyOf,
  isUnfinished,
  keepStorage,
  lastSlot,
  readStats,
  restore,
  store,
  storeStats,
  storeTime,
} from "./storage";

const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const CENTER = 40;

const board = element("board");
const keypad = element("keypad");
const status = element("status");
const clock = element("clock");
const notesButton = element<HTMLButtonElement>("notes");
const fillButton = element<HTMLButtonElement>("fill-notes");
const undoButton = element<HTMLButtonElement>("undo");
const redoButton = element<HTMLButtonElement>("redo");
const hintButton = element<HTMLButtonElement>("hint");
const hintPanel = element("hint-panel");
const hintNext = element<HTMLButtonElement>("hint-next");
const levels = element("levels");
const winDialog = element<HTMLDialogElement>("win-dialog");
const replaceDialog = element<HTMLDialogElement>("replace-dialog");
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
let notesMode = false;
/** The steps being explained and which one is showing. */
let hint: { steps: HintStep[]; index: number } | null = null;
/** The digits on display. */
let shown: ArrayLike<number> = [];
/** Wrong digits to point out, when a hint was asked for or always. */
let mistakes = new Set<number>();
/** With digits first, the one that goes into the next cells. */
let chosenDigit: number | null = null;

const cells = buildBoard();
const digitKeys = buildKeypad();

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

function pressKey(digit: number) {
  if (!settings.digitFirst) {
    enter(digit);
    return;
  }
  chosenDigit = chosenDigit === digit ? null : digit;
  status.textContent = "";
  render();
}

function pressCell(index: number) {
  const isExplaining = hint !== null;
  select(index);
  const { game } = session;
  if (chosenDigit === null || isExplaining || game.isGiven(index)) return;
  // The same digit again takes it back.
  if (!notesMode && shown[index] === chosenDigit) erase();
  else enter(chosenDigit);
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
  finishMove(notesMode ? game.toggleNote(selected, digit) : game.place(selected, digit));
}

function erase() {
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
  const finished = Array.from({ length: 27 }, (_, unit) => unit)
    .filter((unit) => unitContains(unit, selected))
    .map((unit) => all.filter((index) => unitContains(unit, index)))
    .filter((unit) => new Set(unit.map((index) => digits[index]).filter(Boolean)).size === 9);
  sweep(cells, [...new Set(finished.flat())], selected);
}

interface Win {
  /** What is worth telling about it, or empty. */
  news: string;
  isRecord: boolean;
  best: number | undefined;
  /** Daily puzzles solved on days in a row. */
  days: number;
}

/** Adds the game to the statistics if it has just been solved. */
function countWin(): Win | null {
  const { game, slot, seconds, hinted = false, date } = session;
  if (!game.isSolved() || session.counted) return null;
  session.counted = true;
  const category = date ? "daily" : CATEGORIES[difficulty];
  const late = slot === "past";
  const stats = readStats();
  const isRecord = addWin(stats, { category, seconds, hinted, date, late });
  storeStats(stats);
  const days = date && !late ? currentStreak(stats, date) : 0;
  let news = "";
  if (isRecord) news = pick("，新纪录！", " A new best!");
  else if (days > 1) news = pick(`，每日一题连续 ${days} 天`, ` ${days} days in a row.`);
  return { news, isRecord, best: stats.tallies[category].best, days };
}

function showWin({ isRecord, best, days }: Win) {
  const { seconds, hinted, date, slot } = session;
  const time = element("win-time");
  time.hidden = seconds === undefined;
  time.textContent = formatTime(seconds ?? 0);
  element("win-level").textContent = date
    ? pick("每日一题 ", "Daily puzzle, ") + nameDate(date)
    : pick(...LEVELS[difficulty]);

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
  }[slot];
  winDialog.showModal();
}

function onWinChoice(choice: string) {
  if (choice === "again" && session.slot === "daily") location.hash = "#play";
  else if (choice === "again" && session.slot === "past") openCalendar(session.date);
  else if (choice === "again") openNew(difficulty);
  else if (choice === "share") void sharePuzzle();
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

function toggleNotesMode() {
  notesMode = !notesMode;
  render();
}

/** Switches to another game. The current one is already stored. */
function open(next: Session, message = "") {
  if (session) {
    storeTime(session);
    session.game.free();
  }
  session = next;
  difficulty = next.game.difficulty();
  selected = CENTER;
  notesMode = false;
  chosenDigit = null;
  gameChanged();
  if (message) status.textContent = message;
}

function openNew(level: Difficulty, message?: string) {
  const [seed = 0n] = crypto.getRandomValues(new BigUint64Array(1));
  open({ slot: "free", game: Game.generate(seed, level), seconds: 0 }, message);
}

function openFree() {
  if (session) storeTime(session);
  const saved = restore("free");
  if (typeof saved === "object") open(saved);
  else if (saved === "none") openNew(Difficulty.Easy);
  else {
    openNew(
      Difficulty.Easy,
      pick("上次的进度读不出来，已开始新的一局", "Your last game could not be read. This is a new one."),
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
  if (session?.slot !== "free") openFree();
  if (linked === "invalid") {
    status.textContent = pick(
      "分享链接里的题目不完整或有误，打不开",
      "The puzzle in this link is incomplete or invalid",
    );
  } else if (session.game.puzzle() === linked.puzzle()) {
    linked.free();
  } else {
    askToReplace(pick("打开分享的题目？", "Open the shared puzzle?"), pick("打开", "Open"), () =>
      open({ slot: "free", game: linked, seconds: 0 }),
    );
  }
}

function startLevel(level: Difficulty) {
  askToReplace(
    pick(`开始新的${LEVELS[level][0]}题？`, `Start a new ${LEVELS[level][1].toLowerCase()} game?`),
    pick("开始", "Start"),
    () => openNew(level),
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
function route() {
  openLink();
  const [name, detail] = location.hash.slice(1).split("/");
  if (name === "learn") {
    // Lessons used to be part of this page.
    location.replace(lessonUrl(detail));
    return;
  }
  const page = name === "daily" ? "daily" : "play";
  if (page === "play" && session?.slot !== "free") openFree();
  if (page === "daily" && isDate(detail) && detail >= FIRST_DAY && detail < today()) openPast(detail);
  else if (page === "daily" && session?.slot !== "daily") openDaily();
  for (const link of document.querySelectorAll<HTMLElement>("#site-nav a")) {
    if (link.dataset.page === page) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  scrollTo(0, 0);
}

/** Without a page in the address bar, carries on with an unfinished daily
    puzzle, even if it was started before midnight. */
function resumeDaily() {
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
  history.replaceState(null, "", slot === "past" ? `#daily/${saved.date}` : "#daily");
}

function showHint() {
  const { game } = session;
  if (game.isSolved()) return;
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
  } else {
    const steps = game.hint();
    if (steps.length > 0) {
      hint = { steps, index: 0 };
      status.textContent = "";
    } else {
      status.textContent = pick(
        "这道题的下一步太难，提示讲不了",
        "The next step is too hard for the hints to explain",
      );
    }
  }
  render();
  if (hint) hintNext.focus({ preventScroll: true });
}

/** Shows the next step of the hint, or fills in the digit after the last. */
function advanceHint() {
  if (!hint) return;
  const step = hint.steps[hint.index];
  if (hint.index < hint.steps.length - 1) {
    hint.index += 1;
    render();
    return;
  }
  const cell = step?.cells[0];
  const [digit] = digitsIn(step?.digits ?? 0);
  if (cell === undefined || digit === undefined) return;
  select(cell);
  finishMove(session.game.place(cell, digit));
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
  clock.textContent = seconds === undefined ? "" : formatTime(seconds);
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
  const solved = game.isSolved();
  // All nine are there, so the next cell takes another digit.
  if (digits.filter((digit) => digit === chosenDigit).length >= 9) chosenDigit = null;
  const current = chosenDigit ?? digits[selected];
  const near = Array.from({ length: 27 }, (_, unit) => unit).filter((unit) =>
    unitContains(unit, selected),
  );

  cells.forEach((cell, index) => {
    const digit = digits[index] ?? 0;
    const marks = digitsIn(notes[index] ?? 0);
    const given = game.isGiven(index);
    const isSelected = index === selected;
    const wrong = conflicts.has(index) || mistakes.has(index);

    cell.classList.toggle("given", given);
    cell.classList.toggle("same", !step && !solved && digit !== 0 && digit === current);
    cell.classList.toggle("peer", !step && !solved && chosenDigit === null && near.some((unit) => unitContains(unit, index)));
    cell.classList.toggle("conflict", wrong);
    cell.classList.toggle("unit", !!step && step.units.some((unit) => unitContains(unit, index)));
    cell.classList.toggle("pattern", !!step && step.cells.includes(index));
    cell.setAttribute("aria-selected", String(isSelected));
    cell.tabIndex = isSelected ? 0 : -1;
    cell.setAttribute("aria-label", describe(index, digit, marks, given, wrong));

    if (digit !== 0) setDigit(cell, digit);
    else if (step) cell.replaceChildren(...hintNotes(step, index));
    else cell.replaceChildren(...marks.map((mark) => noteElement(mark)));
  });

  digitKeys.forEach((key, i) => {
    const used = digits.filter((digit) => digit === i + 1).length;
    const left = Math.max(0, 9 - used);
    key.classList.toggle("done", left === 0);
    if (settings.digitFirst) key.setAttribute("aria-pressed", String(chosenDigit === i + 1));
    else key.removeAttribute("aria-pressed");
    key.setAttribute("aria-label", pick(`${i + 1}，还剩 ${left} 个`, `${i + 1}, ${left} left`));
    const count = key.querySelector("small");
    if (count) count.textContent = String(left);
  });

  renderClock();
  renderHintPanel();
  hintButton.disabled = solved;
  document.body.classList.toggle("noting", notesMode);
  fillButton.disabled = !digits.some((digit, index) => digit === 0 && !notes[index]);
  notesButton.setAttribute("aria-pressed", String(notesMode));
  undoButton.disabled = !game.canUndo();
  redoButton.disabled = !game.canRedo();
  renderHead(date);
  const left = digits.filter((digit) => digit === 0).length;
  element("left").textContent = pick(`还剩 ${left} 格`, left === 1 ? "1 cell left" : `${left} cells left`);
  document.body.classList.toggle("solved", solved);
}

/** What is being played: a level to choose, or the puzzle of a day. */
function renderHead(date: string | undefined) {
  levels.hidden = !!date;
  for (const button of levels.querySelectorAll("button")) {
    button.setAttribute("aria-pressed", String(!date && Number(button.value) === difficulty));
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

  const { steps, index } = hint;
  const isLast = index === steps.length - 1;
  element("hint-name").textContent = nameTechnique(step.technique);
  element<HTMLAnchorElement>("hint-learn").href = lessonUrl(lessonFor(step.technique));
  element("hint-count").textContent =
    steps.length > 1 ? pick(`第 ${index + 1}/${steps.length} 步`, `Step ${index + 1} of ${steps.length}`) : "";
  element("hint-text").textContent = explain(step, index === 0);
  hintNext.textContent = isLast ? pick("填上 ", "Fill in ") + digitsIn(step.digits).join("") : pick("下一步", "Next step");
}

function describe(
  index: number,
  digit: number,
  marks: number[],
  given: boolean,
  conflict: boolean,
): string {
  const parts = [nameCell(index)];
  if (digit !== 0) parts.push(String(digit));
  else if (marks.length > 0) parts.push(pick("笔记 ", "notes ") + marks.join(" "));
  else parts.push(pick("空", "empty"));
  if (given) parts.push(pick("题目", "given"));
  if (conflict) parts.push(pick("有冲突", "wrong"));
  return parts.join(pick("，", ", "));
}

function onKeyDown(event: KeyboardEvent) {
  if (document.querySelector("dialog[open]") || event.altKey) return;
  const key = event.key.toLowerCase();
  const arrowTarget = followArrow(event.key, selected);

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
    toggleNotesMode();
  } else if (key === "f") {
    fillNotes();
  } else if (key === "h") {
    showHint();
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
    session.counted ||= saved.counted;
    saved.game.free();
    return;
  }
  session.game.free();
  session = saved;
  difficulty = saved.game.difficulty();
  hint = null;
  chosenDigit = null;
  replaceGame = null;
  replaceDialog.close();
  winDialog.close();
  findMistakes();
  status.textContent = saved.game.isSolved() ? describeWin("") : "";
  if (saved.slot === "past") history.replaceState(null, "", `#daily/${saved.date}`);
  render();
}

function findMistakes() {
  mistakes = new Set(settings.mistakes ? session.game.mistakes() : []);
}

function startSettings() {
  element("settings").addEventListener("click", () => settingsDialog.showModal());
  for (const box of settingsDialog.querySelectorAll<HTMLInputElement>("input")) {
    const name = box.name as keyof Settings;
    box.checked = settings[name];
    box.addEventListener("change", () => {
      settings[name] = box.checked;
      storeSettings(settings);
      if (!settings.digitFirst) chosenDigit = null;
      findMistakes();
      render();
    });
  }
}

/** Sets the text that is not in the page in both languages. */
export function applyLanguage() {
  document.title = pick("数独在线玩，带教程和提示 | rsdoku", "Play Sudoku, with lessons and hints | rsdoku");
  board.setAttribute("aria-label", pick("数独棋盘", "Sudoku board"));
  keypad.setAttribute("aria-label", pick("数字键", "Digit keys"));
  levels.setAttribute("aria-label", pick("难度", "Difficulty"));
  element("settings").setAttribute("aria-label", pick("游戏设置", "Game settings"));
  element("settings").title = pick("游戏设置", "Game settings");
  localizeLinks();
  if (session) gameChanged();
}

export async function start() {
  await init();
  resumeDaily();
  route();

  document.addEventListener("keydown", onKeyDown);
  notesButton.addEventListener("click", toggleNotesMode);
  fillButton.addEventListener("click", fillNotes);
  hintButton.addEventListener("click", showHint);
  hintNext.addEventListener("click", advanceHint);
  element("hint-close").addEventListener("click", closeHint);
  undoButton.addEventListener("click", () => travel("undo"));
  redoButton.addEventListener("click", () => travel("redo"));
  element("share").addEventListener("click", sharePuzzle);
  element("erase").addEventListener("click", erase);
  element("new").addEventListener("click", () => startLevel(difficulty));
  element("today").addEventListener("click", openToday);
  element("calendar").addEventListener("click", () => openCalendar(session.date));
  startCalendar(pickDay);
  startSettings();
  for (const button of levels.querySelectorAll("button")) {
    button.addEventListener("click", () => startLevel(Number(button.value)));
  }
  onChoice(winDialog, onWinChoice);
  onChoice(replaceDialog, onReplaceChoice);
  window.addEventListener("hashchange", route);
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
  });
  window.addEventListener("pagehide", () => storeTime(session));
}
