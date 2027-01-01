import { type HintStep, Technique } from "../wasm/rsdoku_wasm.js";
import { digitsIn } from "./hint";
import { type Kind, sizeOf } from "./puzzle-text";

/** Fills an element with nine rows of nine cells, and returns the cells. Smaller
    boards hide some of them; see `setKind`. */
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
export function followArrow(key: string, from: number, kind: Kind): number | undefined {
  const step = ARROWS[key];
  if (!step) return undefined;
  const last = sizeOf(kind) - 1;
  const row = Math.min(last, Math.max(0, Math.floor(from / 9) + step[0]));
  const col = Math.min(last, Math.max(0, (from % 9) + step[1]));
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

/** Whether a cell is one of those between which the digit of a chain skips. */
export function isAlternate({ technique, cells }: HintStep, index: number): boolean {
  return technique === Technique.SimpleColoring && cells.indexOf(index) % 2 === 1;
}

/** Gives a grid the cells and lines of a way to play. */
export function setKind(grid: HTMLElement, kind: Kind) {
  grid.classList.toggle("mini", kind === "mini");
  const drawn = grid.querySelector(".diagonals");
  if (kind !== "diagonal") drawn?.remove();
  else if (!drawn) grid.append(drawing("diagonals", "M0 0L9 9M9 0L0 9", 9));
}

/** Draws a line through the cells of a chain, or removes the last one. */
export function drawChain(grid: HTMLElement, step: HintStep | undefined) {
  grid.querySelector(".chain")?.remove();
  if (step?.technique !== Technique.SimpleColoring && step?.technique !== Technique.XyChain) return;
  const centers = Array.from(step.cells, (cell) => [(cell % 9) + 0.5, Math.floor(cell / 9) + 0.5] as const);
  const lines = centers.slice(1).map(([x, y], index) => {
    const [fromX, fromY] = centers[index] ?? [x, y];
    // Short of the middle of the cells, where the candidates are.
    const gap = 0.36 / Math.hypot(x - fromX, y - fromY);
    const [dx, dy] = [(x - fromX) * gap, (y - fromY) * gap];
    return `M${fromX + dx} ${fromY + dy}L${x - dx} ${y - dy}`;
  });
  grid.append(drawing("chain", lines.join(""), grid.classList.contains("mini") ? 6 : 9));
}

/** Lines over a grid, in units of its cells. */
function drawing(name: string, lines: string, size: number): SVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", name);
  svg.setAttribute("viewBox", `0 0 ${size} ${size}`);
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", lines);
  svg.append(path);
  return svg;
}

export function noteElement(digit: number, kind = "kept"): HTMLElement {
  const note = document.createElement(kind === "removed" ? "s" : "span");
  note.className = "note";
  note.textContent = String(digit);
  note.style.gridArea = `${Math.ceil(digit / 3)} / ${((digit - 1) % 3) + 1}`;
  return note;
}
