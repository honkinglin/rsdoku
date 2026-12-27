import "@fontsource/atkinson-hyperlegible/latin-700.css";
import "@fontsource/patrick-hand/latin-400.css";
import "./style.css";
import init, { Difficulty, Game, type HintStep, MoveResult } from "../wasm/rsdoku_wasm.js";
import { dailyPuzzle, nameDate, today } from "./daily";
import { buildGrid, hintNotes, noteElement } from "./grid";
import { fillGuide } from "./guide";
import { digitsIn, explain, nameCell, nameTechnique, unitContains } from "./hint";
import { pick, switchLanguage } from "./language";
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
const newDialog = element<HTMLDialogElement>("new-dialog");
const guide = element<HTMLDialogElement>("guide");
const statsDialog = element<HTMLDialogElement>("stats-dialog");
const linkDialog = element<HTMLDialogElement>("link-dialog");

let session: Session;
let difficulty: Difficulty;
/** A puzzle from a link, waiting for the player to agree to open it. */
let linkedGame: Game | null = null;
/** When the clock was last brought up to date. */
let lastTick = performance.now();
let selected = CENTER;
let notesMode = false;
/** The steps being explained and which one is showing. */
let hint: { steps: HintStep[]; index: number } | null = null;
/** Wrong digits pointed out when a hint was asked for. */
let mistakes = new Set<number>();

const cells = buildBoard();
const digitKeys = buildKeypad();

function buildBoard(): HTMLElement[] {
  const cells = buildGrid(board);
  for (const row of board.children) row.setAttribute("role", "row");
  cells.forEach((cell, index) => {
    cell.setAttribute("role", "gridcell");
    cell.addEventListener("click", () => select(index));
  });
  return cells;
}

function buildKeypad(): HTMLButtonElement[] {
  const addKey = (label: string | Node, action: () => void) => {
    const key = document.createElement("button");
    key.type = "button";
    key.append(label);
    key.addEventListener("click", action);
    keypad.append(key);
    return key;
  };
  const keys = DIGITS.map((digit) => addKey(String(digit), () => enter(digit)));
  const eraseLabel = element<HTMLTemplateElement>("erase-label").content;
  addKey(eraseLabel, erase).classList.add("erase");
  return keys;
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
  } else if (result === MoveResult.FilledCell) {
    status.textContent = pick("先擦除这个数字，再记笔记", "Erase the digit before adding notes");
  } else {
    gameChanged(countWin());
  }
}

/** Adds the game to the statistics if it has just been solved. Returns what is
    worth telling about it. */
function countWin(): string {
  const { game, slot, seconds, hinted = false, date } = session;
  if (!game.isSolved() || session.counted) return "";
  session.counted = true;
  const category = slot === "daily" ? "daily" : CATEGORIES[difficulty];
  const stats = readStats();
  const isRecord = addWin(stats, { category, seconds, hinted, date });
  storeStats(stats);
  if (isRecord) return pick("，新纪录！", " A new best!");
  const days = date ? currentStreak(stats, date) : 0;
  return days > 1 ? pick(`，每日一题连续 ${days} 天`, ` ${days} days in a row.`) : "";
}

function fillNotes() {
  session.game.fillNotes();
  gameChanged();
}

function travel(step: "undo" | "redo") {
  const changed = session.game[step]();
  if (changed === undefined) return;
  selected = changed;
  gameChanged(countWin());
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
  else if (saved === "none") {
    openNew(Difficulty.Easy, pick("第一次玩？先看看“玩法”", "New to Sudoku? See the guide"));
  } else {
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

/** Carries on where the player left off. */
function resume() {
  const saved = lastSlot() === "daily" ? restore("daily") : "none";
  if (typeof saved === "object") open(saved);
  else openFree();
}

/** Opens the puzzle in the address bar, asking first if it would replace an
    unfinished game. */
function openLink() {
  const linked = takeLinkedPuzzle();
  if (linked === "none") return;
  if (linked === "invalid") {
    status.textContent = pick(
      "分享链接里的题目不完整或有误，打不开",
      "The puzzle in this link is incomplete or invalid",
    );
    return;
  }
  if (session) storeTime(session);
  const saved = restore("free");
  if (typeof saved === "object") {
    const { game } = saved;
    if (game.puzzle() === linked.puzzle()) {
      linked.free();
      open(saved);
      return;
    }
    const unfinished = (game.canUndo() || game.canRedo()) && !game.isSolved();
    game.free();
    if (unfinished) {
      linkedGame?.free();
      linkedGame = linked;
      status.textContent = "";
      if (!linkDialog.open) linkDialog.showModal();
      return;
    }
  }
  open({ slot: "free", game: linked, seconds: 0 });
}

function onLinkChoice(choice: string) {
  if (choice !== "open" || !linkedGame) return;
  open({ slot: "free", game: linkedGame, seconds: 0 });
  linkedGame = null;
}

/** Calls back with the value of the button pressed in a dialog. Dismissing it,
    such as with Escape, does nothing. */
function onChoice(dialog: HTMLDialogElement, callback: (choice: string) => void) {
  // Not the "close" event, which can arrive after the dialog is open again.
  dialog.addEventListener("submit", (event) => {
    if (event.submitter instanceof HTMLButtonElement) callback(event.submitter.value);
  });
}

function showNewDialog() {
  const isDaily = session.slot === "daily";
  element("daily").textContent = pick("每日一题 ", "Daily puzzle, ") + nameDate(today());
  element("daily").hidden = isDaily && session.date === today();
  element("back").hidden = !isDaily;
  element("replace-note").textContent = pick(
    `或者选个难度，${isDaily ? "之前" : "现在"}那局会被替换：`,
    `Or choose a level. This replaces your ${isDaily ? "earlier" : "current"} game:`,
  );
  newDialog.showModal();
}

function onNewChoice(choice: string) {
  const level = LEVEL_ORDER.find((level) => String(level) === choice);
  if (level !== undefined) openNew(level);
  else if (choice === "daily") openDaily();
  else if (choice === "back") openFree();
}

function showGuide() {
  if (!guide.querySelector(".diagram")) {
    fillGuide(element("guide-rules"), element("guide-lessons"));
  }
  guide.showModal();
}

/** Sets the text that is not in the page in both languages. */
function applyLanguage() {
  document.title = pick("数独", "Sudoku");
  board.setAttribute("aria-label", pick("数独棋盘", "Sudoku board"));
  keypad.setAttribute("aria-label", pick("数字键", "Digit keys"));
  // It is filled in again when it is opened.
  for (const drawn of guide.querySelectorAll("figure, .lesson.drawn")) drawn.remove();
}

function onSwitchLanguage() {
  switchLanguage();
  applyLanguage();
  gameChanged();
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
      `有 ${mistakes.size} 个数字填错了，先改正红圈里的`,
      mistakes.size === 1
        ? "The circled digit is wrong. Fix it first."
        : `The ${mistakes.size} circled digits are wrong. Fix them first.`,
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
  const notes = game.notes();
  const conflicts = new Set(game.conflicts());
  const step = hint?.steps[hint.index];
  const solved = game.isSolved();
  const current = digits[selected];

  cells.forEach((cell, index) => {
    const digit = digits[index] ?? 0;
    const marks = digitsIn(notes[index] ?? 0);
    const given = game.isGiven(index);
    const isSelected = index === selected;
    const circled = conflicts.has(index) || mistakes.has(index);

    cell.classList.toggle("given", given);
    cell.classList.toggle("same", digit !== 0 && digit === current);
    cell.classList.toggle("conflict", circled);
    cell.classList.toggle("unit", !!step && step.units.some((unit) => unitContains(unit, index)));
    cell.classList.toggle("pattern", !!step && step.cells.includes(index));
    cell.setAttribute("aria-selected", String(isSelected));
    cell.tabIndex = isSelected ? 0 : -1;
    cell.setAttribute("aria-label", describe(index, digit, marks, given, circled));

    if (digit !== 0) cell.textContent = String(digit);
    else if (step) cell.replaceChildren(...hintNotes(step, index));
    else cell.replaceChildren(...marks.map((mark) => noteElement(mark)));
  });

  digitKeys.forEach((key, i) => {
    const used = digits.filter((digit) => digit === i + 1).length;
    key.classList.toggle("done", used >= 9);
  });

  renderClock();
  renderHintPanel();
  hintButton.disabled = solved;
  document.body.classList.toggle("noting", notesMode);
  fillButton.disabled = !digits.some((digit, index) => digit === 0 && !notes[index]);
  notesButton.setAttribute("aria-pressed", String(notesMode));
  undoButton.disabled = !game.canUndo();
  redoButton.disabled = !game.canRedo();
  element("level-label").textContent = date ? pick("每日", "Daily") : pick("难度", "Level");
  element("level").textContent = date ? nameDate(date) : pick(...LEVELS[difficulty]);
  document.body.classList.toggle("solved", solved);
}

function renderHintPanel() {
  const step = hint?.steps[hint.index];
  hintPanel.hidden = !step;
  document.body.classList.toggle("hinting", !!step);
  if (!hint || !step) return;

  const { steps, index } = hint;
  const isLast = index === steps.length - 1;
  element("hint-name").textContent = nameTechnique(step);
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

const ARROWS: Record<string, [row: number, col: number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

function onKeyDown(event: KeyboardEvent) {
  if (document.querySelector("dialog[open]") || event.altKey) return;
  const key = event.key.toLowerCase();

  if (event.ctrlKey || event.metaKey) {
    if (key === "z") travel(event.shiftKey ? "redo" : "undo");
    else if (key === "y") travel("redo");
    else return;
  } else if (ARROWS[event.key]) {
    const [rowStep, colStep] = ARROWS[event.key]!;
    const row = Math.min(8, Math.max(0, Math.floor(selected / 9) + rowStep));
    const col = Math.min(8, Math.max(0, (selected % 9) + colStep));
    select(row * 9 + col);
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
  applyLanguage();
  await init();
  resume();
  openLink();

  document.addEventListener("keydown", onKeyDown);
  notesButton.addEventListener("click", toggleNotesMode);
  fillButton.addEventListener("click", fillNotes);
  hintButton.addEventListener("click", showHint);
  hintNext.addEventListener("click", advanceHint);
  element("hint-close").addEventListener("click", closeHint);
  undoButton.addEventListener("click", () => travel("undo"));
  redoButton.addEventListener("click", () => travel("redo"));
  element("share").addEventListener("click", async () => {
    status.textContent = await share(linkTo(session.game));
  });
  element("stats").addEventListener("click", showStats);
  element("language").addEventListener("click", onSwitchLanguage);
  element("help").addEventListener("click", showGuide);
  element("new").addEventListener("click", showNewDialog);
  onChoice(newDialog, onNewChoice);
  onChoice(linkDialog, onLinkChoice);
  window.addEventListener("hashchange", openLink);
  setInterval(tick, 500);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) storeTime(session);
    // The time away does not count.
    else lastTick = performance.now();
  });
  window.addEventListener("pagehide", () => storeTime(session));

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
