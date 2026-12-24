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
