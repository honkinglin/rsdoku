import init, { Game, type HintStep } from "../wasm/rsdoku_wasm.js";
import { element } from "./dom";
import examples from "./examples.json";
import { buildGrid, drawChain, followArrow, hintNotes, isAlternate, makeInteractive, setDigit, setKind } from "./grid";
import { digitsIn, explain, nameCell, nameTechnique, unitContains } from "./hint";
import { pick } from "./language";
import { lessonFor } from "./lesson-names";
import { lessonUrl, siteUrl } from "./links";
import { easiestCell, findRepeats, isOnBoard, joinPuzzle, type Kind, readPuzzle, sizeOf, splitPuzzle } from "./puzzle-text";
import { type SolverStep, solverStep, storeSolverStep, storeTypedPuzzle, typedPuzzle } from "./storage";

const EMPTY = "0".repeat(81);
/** No puzzle with fewer clues is known to have just one solution. */
const FEWEST_CLUES: Record<Kind, number> = { classic: 17, diagonal: 12, mini: 8 };

const board = element("board");
const keypad = element("keypad");
const status = element("status");
const panel = element("hint-panel");
const back = element<HTMLButtonElement>("hint-back");
const next = element<HTMLButtonElement>("hint-next");
const clear = element<HTMLButtonElement>("clear");
const answer = element<HTMLButtonElement>("answer");
const lesson = element<HTMLAnchorElement>("hint-learn");
const kinds = element<HTMLSelectElement>("kind");

/** The cells as typed in, with 0 for empty ones. */
let typed = EMPTY;
/** What was there before it was cleared, along with its rules. */
let cleared = "";
let selected = 0;
/** How the puzzle is played. */
let kind: Kind = "classic";
interface Solving {
  game: Game;
  steps: HintStep[];
  /** Which of the steps is showing. */
  index: number;
  solution: Uint8Array;
  showsAnswer: boolean;
}

/** Present once the puzzle is being explained. */
let solving: Solving | null = null;

/** Whether the puzzle is from a link. It must not replace the one typed in. */
let isLinked = false;

const cells = buildGrid(board);

/** What was typed in, along with its rules. */
const typedText = () => joinPuzzle(kind, typed);
const countClues = () => [...typed].filter((digit) => digit !== "0").length;

function takeOver(puzzle: string) {
  ({ kind, cells: typed } = splitPuzzle(puzzle));
}

/** The page is in one language only. */
export function applyLanguage() {}

export async function start() {
  await init();
  makeInteractive(board, cells, (index) => {
    if (!solving) select(index);
  });
  board.setAttribute("aria-label", pick("数独棋盘", "Sudoku board"));
  keypad.setAttribute("aria-label", pick("数字键", "Digit keys"));
  for (let digit = 1; digit <= 9; digit++) {
    const key = document.createElement("button");
    key.type = "button";
    key.textContent = String(digit);
    key.addEventListener("click", () => type(digit));
    keypad.append(key);
  }
  element("skip").addEventListener("click", () => type(0));
  element("erase").addEventListener("click", eraseBack);
  clear.addEventListener("click", clearOrRestore);
  element("example").addEventListener("click", () => {
    kind = "classic";
    replace(readPuzzle(examples.XWing) ?? EMPTY);
  });
  kinds.addEventListener("change", () => changeKind(kinds.value as Kind));
  element("solve").addEventListener("click", solve);
  element("edit").addEventListener("click", edit);
  answer.addEventListener("click", toggleAnswer);
  back.addEventListener("click", goBack);
  next.addEventListener("click", goOn);
  document.addEventListener("keydown", onKeyDown);
  document.addEventListener("paste", onPaste);
  takeOver(readPuzzle(typedPuzzle()) ?? EMPTY);
  const linked = readLink();
  if (linked) {
    takeOver(linked.puzzle);
    isLinked = resume(linked);
    if (!isLinked) takeOver(readPuzzle(typedPuzzle()) ?? EMPTY);
  }
  if (!isLinked && !resume(solverStep())) render();
  window.addEventListener("hashchange", () => location.reload());
}

function changeKind(next: Kind) {
  const isOtherBoard = sizeOf(next) !== sizeOf(kind);
  if (!isOtherBoard) {
    kind = next;
    setTyped(typed);
    render();
    return;
  }
  // What was typed in does not fit, but can be brought back.
  const before = typedText();
  const hadDigits = countClues() > 0;
  kind = next;
  replace(EMPTY);
  if (hadDigits) cleared = before;
  render();
}

function select(index: number) {
  selected = index;
  render();
  cells[index]?.focus({ preventScroll: true });
}

function setTyped(puzzle: string) {
  typed = puzzle;
  if (isLinked) {
    isLinked = false;
    history.replaceState(null, "", location.pathname);
  }
  storeTypedPuzzle(typedText());
  status.textContent = "";
}

/** Fills in the selected cell and moves on, so that a puzzle can be typed in
    row by row. 0 leaves the cell empty. */
function type(digit: number) {
  setTyped(typed.slice(0, selected) + digit + typed.slice(selected + 1));
  select(neighbor(1));
}

/** The next cell of the board, or the one before, if there is one. */
function neighbor(step: 1 | -1): number {
  for (let cell = selected + step; cell >= 0 && cell < 81; cell += step) if (isOnBoard(cell, kind)) return cell;
  return selected;
}

/** Empties the selected cell, or the one before if it is empty already. */
function eraseBack() {
  if (typed[selected] === "0") selected = neighbor(-1);
  setTyped(`${typed.slice(0, selected)}0${typed.slice(selected + 1)}`);
  select(selected);
}

function replace(puzzle: string) {
  setTyped(puzzle);
  select(0);
}

function clearOrRestore() {
  const before = typedText();
  if (countClues() === 0) {
    takeOver(cleared);
    replace(typed);
  } else replace(EMPTY);
  cleared = before;
  render();
}

/** Starts to explain the puzzle, or says what is wrong with it. */
function solve() {
  const clues = countClues();
  const fewest = FEWEST_CLUES[kind];
  const isDiagonal = kind === "diagonal";
  if (findRepeats(typedText()).size > 0) {
    status.textContent = pick(
      isDiagonal ? "标红的数字在同一行、列、宫或对角线里重复了，对照原题改一下" : "标红的数字在同一行、列或宫里重复了，对照原题改一下",
      `The red digits are repeated in a row, column${isDiagonal ? ", box or diagonal" : " or box"}. Check them against the puzzle.`,
    );
  } else if (clues < fewest) {
    status.textContent = pick(
      `至少要有 ${fewest} 个数字，答案才可能唯一，现在有 ${clues} 个`,
      `A puzzle needs at least ${fewest} digits to have a single solution. This has ${clues}.`,
    );
  } else {
    const solutions = Game.countSolutions(typedText());
    if (solutions === 1) {
      begin();
      return;
    }
    status.textContent =
      solutions === 0
        ? pick("这道题无解，多半有数字输错了，对照原题检查一下", "This has no solution. One of the digits is probably wrong, so check them against the puzzle.")
        : pick("这道题不止一个解，多半漏了数字，对照原题检查一下", "This has more than one solution. A digit is probably missing, so check it against the puzzle.");
  }
}

function begin() {
  solving = prepare(typedText());
  storeStep();
  render();
  next.focus({ preventScroll: true });
}

function prepare(puzzle: string): Solving {
  const game = Game.fromPuzzle(puzzle);
  return { game, steps: game.hint(), index: 0, solution: game.solution(), showsAnswer: false };
}

/** Fills in the digit that the steps lead to. */
function fillIn(solving: Solving) {
  const { game, steps, solution } = solving;
  const cell = steps.at(-1)?.cells[0] ?? easiestCell(game.digits(), kind);
  game.place(cell, solution[cell] ?? 0);
  solving.steps = game.hint();
  solving.index = 0;
}

/** The step that a link leads to, such as the hardest one of a game. */
function readLink(): SolverStep | null {
  const [, puzzle, filled, index] = location.hash.match(/^#(X?[0-9]{81}|M[0-6]{36})\/([0-9]+)\/([0-9]+)$/) ?? [];
  return puzzle ? { puzzle, filled: Number(filled), index: Number(index) } : null;
}

/** Goes on with an explanation where it was left, if it is of this puzzle. */
function resume(step: SolverStep | null): boolean {
  if (step?.puzzle !== typedText() || Game.countSolutions(typedText()) !== 1) return false;
  solving = prepare(typedText());
  for (let count = 0; count < step.filled && !solving.game.isSolved(); count++) fillIn(solving);
  solving.index = Math.min(step.index, Math.max(0, solving.steps.length - 1));
  render();
  return true;
}

/** Remembers where the explanation is. */
function storeStep() {
  if (isLinked) return;
  if (!solving) {
    storeSolverStep(null);
    return;
  }
  const count = (digits: Iterable<unknown>) => [...digits].filter((digit) => Number(digit)).length;
  storeSolverStep({
    puzzle: typedText(),
    filled: count(solving.game.digits()) - count(typed),
    index: solving.index,
  });
}

function edit() {
  solving?.game.free();
  solving = null;
  storeStep();
  status.textContent = "";
  select(selected);
}

function toggleAnswer() {
  if (!solving) return;
  solving.showsAnswer = !solving.showsAnswer;
  render();
}

/** Shows the next step, or fills in the digit after the last one. */
function goOn() {
  if (!solving || solving.showsAnswer || solving.game.isSolved()) return;
  const { game, steps, index } = solving;
  if (index < steps.length - 1) solving.index += 1;
  else fillIn(solving);
  storeStep();
  render();
  if (game.isSolved()) back.focus({ preventScroll: true });
}

function goBack() {
  if (!solving || solving.showsAnswer) return;
  if (solving.index > 0) {
    solving.index -= 1;
  } else if (solving.game.undo() !== undefined) {
    solving.steps = solving.game.hint();
    solving.index = Math.max(0, solving.steps.length - 1);
  }
  storeStep();
  render();
}

function onKeyDown(event: KeyboardEvent) {
  if (document.querySelector("dialog[open]") || event.altKey || event.ctrlKey || event.metaKey) return;
  const { key } = event;
  if (solving) {
    if (key === "ArrowRight") goOn();
    else if (key === "ArrowLeft") goBack();
    else return;
    event.preventDefault();
    return;
  }
  const target = followArrow(key, selected, kind);
  // The space bar also presses buttons.
  const isSpace = key === " " && !(event.target instanceof HTMLButtonElement);
  if (target !== undefined) select(target);
  else if (/^[0-9]$/.test(key)) {
    if (Number(key) <= sizeOf(kind)) type(Number(key));
  }
  else if (key === "." || isSpace) type(0);
  else if (key === "Backspace" || key === "Delete") eraseBack();
  else return;
  event.preventDefault();
}

function onPaste(event: ClipboardEvent) {
  if (solving || document.querySelector("dialog[open]")) return;
  const puzzle = readPuzzle(event.clipboardData?.getData("text") ?? "");
  if (puzzle) {
    const isDiagonal = kind === "diagonal";
    takeOver(puzzle);
    // Many write such puzzles without the X.
    if (isDiagonal && kind === "classic") kind = "diagonal";
    replace(typed);
    return;
  }
  status.textContent = pick(
    "粘贴的内容不是数独。需要 81 个字符（6×6 是 36 个），空格用 0 或点表示",
    "That is not a puzzle. It takes 81 characters, or 36 for 6×6, with 0 or a dot for each empty cell.",
  );
}

function render() {
  const step = solving && !solving.showsAnswer ? solving.steps[solving.index] : undefined;
  const digits = digitsToShow();
  const repeats = solving ? new Set<number>() : findRepeats(typedText());
  // Without an explanation, the cell that is about to be filled in.
  const unexplained =
    solving && !solving.showsAnswer && !step && !solving.game.isSolved() ? easiestCell(digits, kind) : undefined;

  setKind(board, kind);
  kinds.value = kind;
  keypad.querySelectorAll("button").forEach((key, index) => (key.hidden = index >= sizeOf(kind)));
  keypad.classList.toggle("mini", kind === "mini");
  drawChain(board, step);
  cells.forEach((cell, index) => {
    const digit = digits[index] ?? 0;
    const isGiven = typed[index] !== "0";
    const isSelected = !solving && index === selected;
    cell.classList.toggle("given", isGiven);
    cell.classList.toggle("conflict", repeats.has(index));
    cell.classList.toggle("unit", !!step && step.units.some((unit) => unitContains(unit, index, kind)));
    cell.classList.toggle("pattern", index === unexplained || !!step?.cells.includes(index));
    cell.classList.toggle("alternate", !!step && isAlternate(step, index));
    cell.setAttribute("aria-selected", String(isSelected));
    cell.tabIndex = isSelected ? 0 : -1;
    cell.setAttribute("aria-label", [nameCell(index), digit || pick("空", "empty")].join(pick("，", ", ")));
    if (digit !== 0) setDigit(cell, digit);
    else cell.replaceChildren(...(step ? hintNotes(step, index) : []));
  });

  element("typing").hidden = !!solving;
  element("solving").hidden = !solving;
  if (solving) renderSolving();
  else renderTyping();
}

function digitsToShow(): Uint8Array {
  if (!solving) return Uint8Array.from(typed, Number);
  return solving.showsAnswer ? solving.solution : solving.game.digits();
}

function renderTyping() {
  const clues = countClues();
  element("left").textContent = pick(`已输入 ${clues} 个数字`, clues === 1 ? "1 digit so far" : `${clues} digits so far`);
  element("level").textContent = "";
  element("example").hidden = clues > 0;
  clear.disabled = clues === 0 && !cleared;
  clear.textContent = clues === 0 && cleared ? pick("恢复", "Restore") : pick("清空", "Clear");
}

function renderSolving() {
  if (!solving) return;
  const { game, steps, index, showsAnswer } = solving;
  const step = steps[index];
  const total = sizeOf(kind) ** 2 - countClues();
  const left = sizeOf(kind) ** 2 - game.digits().filter(Boolean).length;
  element("left").textContent = pick(`已解出 ${total - left}/${total}`, `${total - left} of ${total} solved`);

  const hardest = game.hardestTechnique();
  element("level").textContent =
    hardest === undefined
      ? total > 0
        ? pick("需要本站没讲到的技巧", "Takes more than the techniques here")
        : ""
      : pick(`最难用到：${nameTechnique(hardest)}`, `Hardest technique: ${nameTechnique(hardest)}`);

  answer.textContent = showsAnswer ? pick("回到讲解", "Back to the steps") : pick("直接看答案", "Show the answer");
  element<HTMLAnchorElement>("play").href = siteUrl(`#puzzle=${typedText()}`);
  panel.hidden = showsAnswer;
  back.disabled = index === 0 && !game.canUndo();
  next.hidden = left === 0;
  lesson.hidden = !step;
  element("hint-count").textContent =
    steps.length > 1 ? pick(`第 ${index + 1}/${steps.length} 步`, `Step ${index + 1} of ${steps.length}`) : "";

  if (left === 0) {
    element("hint-name").textContent = pick("解完了", "Solved");
    element("hint-text").textContent = pick("每一格都填好了。可以往回看，或者去玩这道题。", "Every cell is filled in. You can go back through the steps, or play this puzzle yourself.");
  } else if (step) {
    const isLast = index === steps.length - 1;
    element("hint-name").textContent = nameTechnique(step.technique);
    element("hint-text").textContent = explain(step, index === 0, kind);
    lesson.href = lessonUrl(lessonFor(step.technique));
    next.textContent = isLast ? pick("填上 ", "Fill in ") + digitsIn(step.digits).join("") : pick("下一步", "Next step");
  } else {
    const cell = easiestCell(game.digits(), kind);
    const digit = solving.solution[cell];
    element("hint-name").textContent = pick("这一步讲不了", "No explanation for this one");
    element("hint-text").textContent = pick(
      `这里需要更难的技巧，本站还没有讲到。答案里${nameCell(cell)}是 ${digit}，先填上它，后面能讲的会接着讲。`,
      `This takes a harder technique than the ones explained here. In the solution, ${nameCell(cell)} is ${digit}. Fill it in, and the explanations go on where they can.`,
    );
    next.textContent = pick(`填上 ${digit}`, `Fill in ${digit}`);
  }
}
