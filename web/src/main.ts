import "@fontsource/atkinson-hyperlegible/latin-700.css";
import "@fontsource/patrick-hand/latin-400.css";
import "./style.css";
import init, { Difficulty, Game, type HintStep, MoveResult } from "../wasm/rsdoku_wasm.js";
import { digitsIn, explain, nameCell, nameTechnique, unitContains } from "./hint";
import { type Session, restore, store } from "./storage";

const LEVELS: Record<Difficulty, string> = {
  [Difficulty.Easy]: "简单",
  [Difficulty.Normal]: "普通",
  [Difficulty.Hard]: "困难",
};
const LEVEL_ORDER = [Difficulty.Easy, Difficulty.Normal, Difficulty.Hard];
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
const notesButton = element<HTMLButtonElement>("notes");
const undoButton = element<HTMLButtonElement>("undo");
const redoButton = element<HTMLButtonElement>("redo");
const hintButton = element<HTMLButtonElement>("hint");
const hintPanel = element("hint-panel");
const hintNext = element<HTMLButtonElement>("hint-next");
const dialog = element<HTMLDialogElement>("new-dialog");

let session: Session;
let selected = CENTER;
let notesMode = false;
/** The steps being explained and which one is showing. */
let hint: { steps: HintStep[]; index: number } | null = null;
/** Wrong digits pointed out when a hint was asked for. */
let mistakes = new Set<number>();

const cells = buildBoard();
const digitKeys = buildKeypad();

function buildBoard(): HTMLElement[] {
  return Array.from({ length: 9 }, (_, row) => {
    const rowElement = document.createElement("div");
    rowElement.setAttribute("role", "row");
    board.append(rowElement);
    return Array.from({ length: 9 }, (_, col) => {
      const cell = document.createElement("div");
      cell.setAttribute("role", "gridcell");
      cell.className = "cell";
      cell.addEventListener("click", () => select(row * 9 + col));
      rowElement.append(cell);
      return cell;
    });
  }).flat();
}

function buildKeypad(): HTMLButtonElement[] {
  const addKey = (label: string, action: () => void) => {
    const key = document.createElement("button");
    key.type = "button";
    key.textContent = label;
    key.addEventListener("click", action);
    keypad.append(key);
    return key;
  };
  const keys = DIGITS.map((digit) => addKey(String(digit), () => enter(digit)));
  addKey("擦除", erase).classList.add("erase");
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
    status.textContent = "这是题目给出的数字，不能改";
  } else if (result === MoveResult.FilledCell) {
    status.textContent = "先擦除这个数字，再记笔记";
  } else {
    gameChanged();
  }
}

function travel(step: "undo" | "redo") {
  const changed = session.game[step]();
  if (changed === undefined) return;
  selected = changed;
  gameChanged();
}

function toggleNotesMode() {
  notesMode = !notesMode;
  render();
}

function start(difficulty: Difficulty) {
  const [seed = 0n] = crypto.getRandomValues(new BigUint64Array(1));
  session?.game.free();
  session = { difficulty, game: Game.generate(seed, difficulty) };
  selected = CENTER;
  notesMode = false;
  gameChanged();
}

function showHint() {
  const { game } = session;
  if (game.isSolved()) return;
  hint = null;
  mistakes = new Set(game.mistakes());
  if (mistakes.size > 0) {
    status.textContent = `有 ${mistakes.size} 个数字填错了，先改正红圈里的`;
  } else {
    const steps = game.hint();
    if (steps.length > 0) {
      hint = { steps, index: 0 };
      status.textContent = "";
    } else {
      status.textContent = "这道题的下一步太难，提示讲不了";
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

/** Saves and redraws after any change to the game. */
function gameChanged() {
  const { game } = session;
  hint = null;
  mistakes = new Set();
  const saved = store(session);
  if (game.isSolved()) status.textContent = "全对！这局完成了";
  else if (!saved) status.textContent = "浏览器不允许保存，刷新后进度会丢失";
  else status.textContent = "";
  render();
}

function render() {
  const { game, difficulty } = session;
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

  renderHintPanel();
  hintButton.disabled = solved;
  keypad.classList.toggle("noting", notesMode);
  notesButton.setAttribute("aria-pressed", String(notesMode));
  undoButton.disabled = !game.canUndo();
  redoButton.disabled = !game.canRedo();
  element("level").textContent = LEVELS[difficulty];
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
    steps.length > 1 ? `第 ${index + 1}/${steps.length} 步` : "";
  element("hint-text").textContent = explain(step, index === 0);
  hintNext.textContent = isLast ? `填上 ${digitsIn(step.digits).join("")}` : "下一步";
}

/** The candidates a hint step is about, with those it rules out struck off. */
function hintNotes(step: HintStep, index: number): HTMLElement[] {
  const pattern = digitsIn(step.pattern[index] ?? 0).map((digit) => noteElement(digit));
  const removed = digitsIn(step.removed[index] ?? 0).map((digit) => noteElement(digit, "removed"));
  return [...pattern, ...removed];
}

function noteElement(digit: number, kind = "kept"): HTMLElement {
  const note = document.createElement(kind === "removed" ? "s" : "span");
  note.className = "note";
  note.textContent = String(digit);
  note.style.gridArea = `${Math.ceil(digit / 3)} / ${((digit - 1) % 3) + 1}`;
  return note;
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
  else if (marks.length > 0) parts.push(`笔记 ${marks.join(" ")}`);
  else parts.push("空");
  if (given) parts.push("题目");
  if (conflict) parts.push("有冲突");
  return parts.join("，");
}

const ARROWS: Record<string, [row: number, col: number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

function onKeyDown(event: KeyboardEvent) {
  if (dialog.open || event.altKey) return;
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
  await init();
  const restored = restore();
  if (typeof restored === "object") {
    session = restored;
    gameChanged();
  } else {
    start(Difficulty.Easy);
    if (restored === "unreadable") status.textContent = "上次的进度读不出来，已开始新的一局";
  }

  document.addEventListener("keydown", onKeyDown);
  notesButton.addEventListener("click", toggleNotesMode);
  hintButton.addEventListener("click", showHint);
  hintNext.addEventListener("click", advanceHint);
  element("hint-close").addEventListener("click", closeHint);
  undoButton.addEventListener("click", () => travel("undo"));
  redoButton.addEventListener("click", () => travel("redo"));
  element("new").addEventListener("click", () => {
    dialog.returnValue = "";
    dialog.showModal();
  });
  dialog.addEventListener("close", () => {
    // Anything but a level, such as pressing Escape, keeps the current game.
    const level = LEVEL_ORDER.find((level) => String(level) === dialog.returnValue);
    if (level !== undefined) start(level);
  });
}

main().catch((error: unknown) => {
  console.error(error);
  status.textContent = "游戏没能加载，请刷新页面；如果还不行，请更新浏览器";
});
