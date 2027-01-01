import init, { Difficulty } from "../wasm/rsdoku_wasm.js";
import { element } from "./dom";
import { buildGrid, setDigit, setKind } from "./grid";
import { newGame } from "./kinds";
import { pick } from "./language";
import { LEVELS } from "./levels";
import type { Kind } from "./puzzle-text";

/** How many answers fit on a page. */
const ANSWERS_PER_PAGE = 12;

const levels = element("levels");
const perPage = element<HTMLSelectElement>("per-page");
const pageCount = element<HTMLSelectElement>("page-count");
const withAnswers = element<HTMLInputElement>("with-answers");
const kinds = element<HTMLSelectElement>("kind");
const sheets = element("sheets");

interface Printed {
  puzzle: ArrayLike<number>;
  solution: ArrayLike<number>;
}

let difficulty = Difficulty.Normal;
/** Kept when only the layout changes. */
let puzzles: Printed[] = [];

/** The page is in one language only. */
export function applyLanguage() {}

export async function start() {
  await init();
  levels.setAttribute("aria-label", pick("难度", "Difficulty"));
  for (const button of levels.querySelectorAll("button")) {
    button.addEventListener("click", () => {
      difficulty = Number(button.value);
      renew();
    });
  }
  for (const control of [perPage, pageCount, withAnswers]) control.addEventListener("change", render);
  kinds.addEventListener("change", renew);
  element("renew").addEventListener("click", renew);
  element("print").addEventListener("click", () => window.print());
  render();
}

function renew() {
  puzzles = [];
  render();
}

const kindToPrint = () => kinds.value as Kind;

function makePuzzle(): Printed {
  const game = newGame(kindToPrint(), difficulty);
  const printed = { puzzle: game.digits(), solution: game.solution() };
  game.free();
  return printed;
}

function render() {
  for (const button of levels.querySelectorAll("button")) {
    button.setAttribute("aria-pressed", String(Number(button.value) === difficulty));
  }
  const size = Number(perPage.value);
  const count = size * Number(pageCount.value);
  while (puzzles.length < count) puzzles.push(makePuzzle());

  const level = pick(...LEVELS[difficulty]);
  const name = {
    classic: pick("数独", "Sudoku"),
    diagonal: pick("对角线数独", "Diagonal Sudoku"),
    mini: pick("6×6 数独", "6×6 Sudoku"),
  }[kindToPrint()];
  const pages = split(count, size).map((numbers) =>
    buildSheet(`${name}${pick("，", ", ")}${pick(level, level.toLowerCase())}`, numbers, size, false),
  );
  const answers = withAnswers.checked
    ? split(count, ANSWERS_PER_PAGE).map((numbers) =>
        buildSheet(pick(`答案，${level}`, `Answers, ${level.toLowerCase()}`), numbers, ANSWERS_PER_PAGE, true),
      )
    : [];
  sheets.replaceChildren(...pages, ...answers);
  const total = pages.length + answers.length;
  element("status").textContent = pick(
    `${count} 道题，共 ${total} 张纸`,
    `${count} ${count === 1 ? "puzzle" : "puzzles"} on ${total} ${total === 1 ? "sheet" : "sheets"} of paper`,
  );
}

/** The numbers below `count`, in groups. */
function split(count: number, size: number): number[][] {
  return Array.from({ length: Math.ceil(count / size) }, (_, group) =>
    Array.from({ length: Math.min(size, count - group * size) }, (_, index) => group * size + index),
  );
}

function buildSheet(title: string, numbers: number[], size: number, solved: boolean): HTMLElement {
  const sheet = document.createElement("section");
  sheet.className = "sheet";
  const paper = document.createElement("div");
  paper.className = "paper";
  paper.dataset.size = String(size);
  const head = document.createElement("header");
  const name = document.createElement("h2");
  name.textContent = title;
  const site = document.createElement("span");
  site.textContent = "rsdoku.vercel.app";
  head.append(name, site);
  const list = document.createElement("div");
  list.className = "puzzles";
  list.append(...numbers.map((number) => buildPuzzle(number, solved)));
  paper.append(head, list);
  sheet.append(paper);
  return sheet;
}

function buildPuzzle(number: number, solved: boolean): HTMLElement {
  const figure = document.createElement("figure");
  const caption = document.createElement("figcaption");
  caption.textContent = pick(`第 ${number + 1} 题`, `Puzzle ${number + 1}`);
  const grid = document.createElement("div");
  // Reading out 81 cells would not help.
  grid.setAttribute("aria-hidden", "true");
  const { puzzle, solution } = puzzles[number]!;
  buildGrid(grid).forEach((cell, index) => {
    const digit = (solved ? solution : puzzle)[index] ?? 0;
    cell.classList.toggle("given", puzzle[index] !== 0);
    if (digit !== 0) setDigit(cell, digit);
  });
  setKind(grid, kindToPrint());
  figure.append(caption, grid);
  return figure;
}
