import type { HintStep } from "../wasm/rsdoku_wasm.js";
import { digitsIn } from "./hint";

/** Fills an element with nine rows of nine cells, and returns the cells. */
export function buildGrid(grid: HTMLElement): HTMLElement[] {
  grid.classList.add("grid");
  return Array.from({ length: 9 }, () => {
    const row = document.createElement("div");
    row.className = "row";
    grid.append(row);
    return Array.from({ length: 9 }, () => {
      const cell = document.createElement("div");
      cell.className = "cell";
      row.append(cell);
      return cell;
    });
  }).flat();
}

/** Makes a grid one that can be used, with a click or the keyboard. */
export function makeInteractive(grid: HTMLElement, cells: HTMLElement[], onPick: (index: number) => void) {
  grid.setAttribute("role", "grid");
  for (const row of grid.querySelectorAll(".row")) row.setAttribute("role", "row");
  cells.forEach((cell, index) => {
    cell.setAttribute("role", "gridcell");
    cell.addEventListener("click", () => onPick(index));
  });
}

const ARROWS: Record<string, [row: number, col: number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

/** The cell that an arrow key leads to, or undefined for other keys. */
export function followArrow(key: string, from: number): number | undefined {
  const step = ARROWS[key];
  if (!step) return undefined;
  const row = Math.min(8, Math.max(0, Math.floor(from / 9) + step[0]));
  const col = Math.min(8, Math.max(0, (from % 9) + step[1]));
  return row * 9 + col;
}

/** Shows a digit in a cell. One that is already there stays, along with its
    animations. */
export function setDigit(cell: HTMLElement, digit: number) {
  const text = String(digit);
  if (cell.firstElementChild?.className === "digit" && cell.textContent === text) return;
  const element = document.createElement("span");
  element.className = "digit";
  element.textContent = text;
  cell.replaceChildren(element);
}

/** The candidates a hint step is about, with those it rules out struck off. */
export function hintNotes(step: HintStep, index: number): HTMLElement[] {
  const pattern = digitsIn(step.pattern[index] ?? 0).map((digit) => noteElement(digit));
  const removed = digitsIn(step.removed[index] ?? 0).map((digit) => noteElement(digit, "removed"));
  return [...pattern, ...removed];
}

export function noteElement(digit: number, kind = "kept"): HTMLElement {
  const note = document.createElement(kind === "removed" ? "s" : "span");
  note.className = "note";
  note.textContent = String(digit);
  note.style.gridArea = `${Math.ceil(digit / 3)} / ${((digit - 1) % 3) + 1}`;
  return note;
}
