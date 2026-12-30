import "@fontsource/atkinson-hyperlegible/latin-400.css";
import "@fontsource/atkinson-hyperlegible/latin-700.css";
import "./style.css";
import init, { Difficulty, Game, type HintStep, MoveResult } from "../wasm/rsdoku_wasm.js";
import { dailyPuzzle, nameDate, today } from "./daily";
import {
  buildGrid,
  followArrow,
  hintNotes,
  makeInteractive,
  noteElement,
  setDigit,
} from "./grid";
import { digitsIn, explain, nameCell, nameTechnique, unitContains } from "./hint";
import { pick, switchLanguage } from "./language";
import { showLesson } from "./learn";
import { lessonFor } from "./lessons";
import { pop, shake, sweep } from "./motion";
import { linkTo, share, takeLinkedPuzzle } from "./share";
import { type Category, addWin, currentStreak, formatTime } from "./stats";
import {
  type Session,
  lastSlot,
  readStats,
  restore,
  store,
  storeStats,
  storeTime,
} from "./storage";
import { isDark, startTheme, switchTheme } from "./theme";
import { countVisits } from "./visits";

const LEVELS: Record<Difficulty, [chinese: string, english: string]> = {
  [Difficulty.Easy]: ["简单", "Easy"],
  [Difficulty.Normal]: ["普通", "Normal"],
  [Difficulty.Hard]: ["困难", "Hard"],
  [Difficulty.Expert]: ["专家", "Expert"],
};
const CATEGORIES: Record<Difficulty, Category> = {
  [Difficulty.Easy]: "easy",
  [Difficulty.Normal]: "normal",
  [Difficulty.Hard]: "hard",
  [Difficulty.Expert]: "expert",
};
const LEVEL_ORDER = [Difficulty.Easy, Difficulty.Normal, Difficulty.Hard, Difficulty.Expert];
const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const CENTER = 40;

function element<T extends Element = HTMLElement>(id: string): T {
  const found = document.querySelector<T>(`#${id}`);
  if (!found) throw new Error(`missing #${id}`);
  return found;
}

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
const statsDialog = element<HTMLDialogElement>("stats-dialog");
const winDialog = element<HTMLDialogElement>("win-dialog");
const replaceDialog = element<HTMLDialogElement>("replace-dialog");

type Page = "play" | "daily" | "learn";

/** Missing only while nothing but lessons has been opened. */
let session: Session;
let difficulty: Difficulty;
let page: Page = "play";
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
/** Wrong digits pointed out when a hint was asked for. */
let mistakes = new Set<number>();

const cells = buildBoard();
const digitKeys = buildKeypad();

function buildBoard(): HTMLElement[] {
  const cells = buildGrid(board);
  makeInteractive(board, cells, select);
  return cells;
}

function buildKeypad(): HTMLButtonElement[] {
  return DIGITS.map((digit) => {
    const key = document.createElement("button");
    key.type = "button";
    key.append(String(digit), document.createElement("small"));
    key.addEventListener("click", () => enter(digit));
    keypad.append(key);
    return key;
  });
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
  pop(cells[selected]);
  const all = cells.map((_, index) => index);
  if (session.game.isSolved()) {
    const time = sweep(cells, all, selected);
    const { game } = session;
    // Unless the player is already somewhere else by then.
    const isStillHere = () =>
      session.game === game && page !== "learn" && !document.querySelector("dialog[open]");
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
  const category = slot === "daily" ? "daily" : CATEGORIES[difficulty];
  const stats = readStats();
  const isRecord = addWin(stats, { category, seconds, hinted, date });
  storeStats(stats);
  const days = date ? currentStreak(stats, date) : 0;
  let news = "";
  if (isRecord) news = pick("，新纪录！", " A new best!");
  else if (days > 1) news = pick(`，每日一题连续 ${days} 天`, ` ${days} days in a row.`);
  return { news, isRecord, best: stats.tallies[category].best, days };
}

function showWin({ isRecord, best, days }: Win) {
  const { seconds, hinted, date } = session;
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
  element("win-again").textContent = date
    ? pick("去玩经典数独", "Play classic Sudoku")
    : pick("再来一局", "Play another");
  winDialog.showModal();
}

function onWinChoice(choice: string) {
  if (choice === "again" && session.slot === "daily") location.hash = "#play";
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

/** Whether there is progress that a new game would throw away. */
function isUnfinished({ game }: Session): boolean {
  return (game.canUndo() || game.canRedo()) && !game.isSolved();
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

/** Shows the page that the address bar names. */
function route() {
  openLink();
  const [name, lesson] = location.hash.slice(1).split("/");
  page = name === "learn" || name === "daily" ? name : "play";
  if (page === "play" && session?.slot !== "free") openFree();
  if (page === "daily" && session?.slot !== "daily") openDaily();
  if (page === "learn") showLesson(lesson);
  element("play-page").hidden = page === "learn";
  element("learn-page").hidden = page !== "learn";
  for (const link of document.querySelectorAll<HTMLElement>("#site-nav a")) {
    if (link.dataset.page === page) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  applyLanguage();
  scrollTo(0, 0);
}

/** Without a page in the address bar, carries on with an unfinished daily
    puzzle, even if it was started before midnight. */
function resumeDaily() {
  if (!["", "#daily"].includes(location.hash)) return;
  if (location.hash === "" && lastSlot() !== "daily") return;
  const saved = restore("daily");
  if (typeof saved !== "object") return;
  if (!isUnfinished(saved)) {
    saved.game.free();
    return;
  }
  open(saved);
  history.replaceState(null, "", "#daily");
}

/** Calls back with the value of the button pressed in a dialog. Dismissing it,
    such as with Escape, does nothing. */
function onChoice(dialog: HTMLDialogElement, callback: (choice: string) => void) {
  // Not the "close" event, which can arrive after the dialog is open again.
  dialog.addEventListener("submit", (event) => {
    if (event.submitter instanceof HTMLButtonElement) callback(event.submitter.value);
  });
}

/** Sets the text that is not in the page in both languages. */
function applyLanguage() {
  const name = pick("数独", "Sudoku");
  document.title = page === "learn" ? pick("学数独", "Learn Sudoku") : name;
  board.setAttribute("aria-label", pick("数独棋盘", "Sudoku board"));
  keypad.setAttribute("aria-label", pick("数字键", "Digit keys"));
  levels.setAttribute("aria-label", pick("难度", "Difficulty"));
  const labels: [id: string, label: string][] = [
    ["stats", pick("战绩", "Statistics")],
    ["language", pick("Switch to English", "切换到中文")],
    ["theme", isDark() ? pick("切换到浅色", "Use light colors") : pick("切换到深色", "Use dark colors")],
    ["github", pick("GitHub 仓库", "Source code on GitHub")],
  ];
  for (const [id, label] of labels) {
    element(id).setAttribute("aria-label", label);
    element(id).title = label;
  }
}

function onSwitchTheme() {
  switchTheme();
  applyLanguage();
}

function onSwitchLanguage() {
  switchLanguage();
  applyLanguage();
  if (page === "learn") showLesson(location.hash.split("/")[1]);
  if (session) gameChanged();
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
  const paused = document.hidden || page === "learn" || document.querySelector("dialog[open]");
  if (paused || session.seconds === undefined || session.game.isSolved()) return;
  session.seconds += passed;
  renderClock();
}

function renderClock() {
  const { seconds } = session;
  clock.textContent = seconds === undefined ? "" : formatTime(seconds);
}

function describeWin(news: string): string {
  const { seconds } = session;
  if (seconds === undefined) return pick("全对！这局完成了", "All correct. Well done!") + news;
  const time = formatTime(seconds);
  return pick(`全对！用时 ${time}`, `All correct in ${time}!`) + news;
}

function showStats() {
  const { tallies, streak } = readStats();
  const rows: [name: string, category: Category][] = [
    ...LEVEL_ORDER.map((level): [string, Category] => [pick(...LEVELS[level]), CATEGORIES[level]]),
    [pick("每日一题", "Daily puzzle"), "daily"],
  ];
  element("stats-rows").replaceChildren(
    ...rows.map(([name, category]) => {
      const { solved, best } = tallies[category];
      const row = document.createElement("tr");
      const heading = document.createElement("th");
      heading.scope = "row";
      heading.textContent = name;
      row.append(heading);
      for (const value of [String(solved), best === undefined ? "–" : formatTime(best)]) {
        row.insertCell().textContent = value;
      }
      return row;
    }),
  );
  const days = currentStreak({ tallies, streak }, today());
  element("streak").textContent = pick(
    `每日一题连续 ${days} 天，最长 ${streak.longest} 天。`,
    `Daily puzzles in a row: ${days}. Longest: ${streak.longest}.`,
  );
  statsDialog.showModal();
}

/** Saves and redraws after any change to the game. */
function gameChanged(news = "") {
  const { game } = session;
  hint = null;
  mistakes = new Set();
  const saved = store(session);
  if (game.isSolved()) status.textContent = describeWin(news);
  else if (!saved) status.textContent = pick(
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
  const current = digits[selected];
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
    cell.classList.toggle("peer", !step && !solved && near.some((unit) => unitContains(unit, index)));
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
  element("today").hidden = !date || date === today();
  const title = element("play-title");
  title.classList.toggle("hidden-text", !date);
  if (!date) {
    title.textContent = pick("数独", "Sudoku");
    return;
  }
  const days = currentStreak(readStats(), today());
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
  element<HTMLAnchorElement>("hint-learn").href = `#learn/${lessonFor(step.technique)}`;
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
  if (page === "learn" || document.querySelector("dialog[open]") || event.altKey) return;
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

async function main() {
  startTheme(applyLanguage);
  applyLanguage();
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
  element("stats").addEventListener("click", showStats);
  element("language").addEventListener("click", onSwitchLanguage);
  element("theme").addEventListener("click", onSwitchTheme);
  element("erase").addEventListener("click", erase);
  element("new").addEventListener("click", () => startLevel(difficulty));
  element("today").addEventListener("click", openDaily);
  for (const button of levels.querySelectorAll("button")) {
    button.addEventListener("click", () => startLevel(Number(button.value)));
  }
  onChoice(winDialog, onWinChoice);
  onChoice(replaceDialog, onReplaceChoice);
  window.addEventListener("hashchange", route);
  setInterval(tick, 500);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) lastTick = performance.now();
    // The time away does not count.
    else if (session) storeTime(session);
  });
  window.addEventListener("pagehide", () => {
    if (session) storeTime(session);
  });

  countVisits();
  if (import.meta.env.PROD && "serviceWorker" in navigator) {
    // Without it, the game still works while there is a network.
    navigator.serviceWorker.register("./sw.js").catch(console.warn);
  }
}

main().catch((error: unknown) => {
  console.error(error);
  status.textContent = pick(
    "游戏没能加载，请刷新页面；如果还不行，请更新浏览器",
    "The game could not load. Reload the page, or update your browser if that does not help.",
  );
});
