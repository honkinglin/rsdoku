import { Game, type HintStep, Technique } from "../wasm/rsdoku_wasm.js";
import examples from "./examples.json";
import { buildGrid, drawChain, hintNotes, isAlternate, setDigit, setKind } from "./grid";
import { digitsIn, explain, unitContains, unitsAt } from "./hint";
import { pick } from "./language";
import { buildPractice } from "./practice";
import { type Kind, splitPuzzle } from "./puzzle-text";

const SOLVED =
  "659178234728634951314259786187463592542981367936725418891342675473516829265897143";

/** One row, one column and one box, to show what each must hold. */
export function rulesBoards(onDone: () => void): HTMLElement[] {
  const units = [1, 9 + 4, 18 + 6];
  const caption = pick(
    "一行、一列和一宫里，1 到 9 都各出现一次。",
    "A row, a column and a box, each with 1 to 9 once.",
  );
  const diagram = drawDiagram(SOLVED, caption, (cell, index) => {
    cell.classList.toggle(
      "unit",
      units.some((unit) => unitContains(unit, index, "classic")),
    );
  });
  return [diagram, buildPractice(SOLVED, null, onDone)];
}

const MINI = "M...2...1.4562.614......2.63..4.25631";

/** The only easy step here is on a diagonal. */
const DIAGONAL = "X.8.......53.7.2....41.68...12368475965927....478....26.9..2.46..64......81.4.69..";

/** How another way to play begins, and practice. */
export function kindBoards(kind: "mini" | "diagonal", onDone: () => void): HTMLElement[] {
  return stepBoards(kind === "mini" ? MINI : DIAGONAL, Technique.HiddenSingle, onDone);
}

/** An example of a technique, and practice. */
export function techniqueBoards(example: keyof typeof examples, onDone: () => void): HTMLElement[] {
  return stepBoards(examples[example], Technique[example], onDone);
}

function stepBoards(example: string, technique: Technique, onDone: () => void): HTMLElement[] {
  const { kind, cells: puzzle } = splitPuzzle(example);
  const game = Game.fromPuzzle(example);
  const step = game.hint()[0];
  game.free();
  if (step?.technique !== technique) throw new Error(`no ${Technique[technique]} in its example`);

  const units = unitsOf(step, kind);
  const blockers = blockersOf(step, puzzle, kind);
  const diagram = drawDiagram(puzzle, explain(step, true, kind), (cell, index) => {
    cell.classList.toggle(
      "unit",
      units.some((unit) => unitContains(unit, index, kind)),
    );
    cell.classList.toggle("pattern", step.cells.includes(index));
    cell.classList.toggle("alternate", isAlternate(step, index));
    cell.classList.toggle("same", blockers.includes(index));
    if (puzzle[index] !== ".") return;
    if (step.removed.some(Boolean)) cell.replaceChildren(...hintNotes(step, index));
    else if (step.cells.includes(index)) setDigit(cell, digitsIn(step.digits)[0] ?? 0);
  });
  const grid = diagram.querySelector<HTMLElement>(".grid");
  if (grid) {
    setKind(grid, kind);
    drawChain(grid, step);
  }
  return [diagram, buildPractice(example, technique, onDone)];
}

/** The units to shade. A naked single is not about one unit, but follows from
    all three around its cell. */
function unitsOf(step: HintStep, kind: Kind): number[] {
  const [cell] = step.cells;
  if (step.technique !== Technique.NakedSingle || cell === undefined) return [...step.units];
  return unitsAt(cell, kind);
}

/** The digits that keep a hidden single out of the other cells of its unit. */
function blockersOf(step: HintStep, puzzle: string, kind: Kind): number[] {
  const [unit] = step.units;
  if (step.technique !== Technique.HiddenSingle || unit === undefined) return [];
  const digit = digitsIn(step.digits).join("");
  const indices = [...puzzle].map((_, index) => index);
  const empty = indices.filter((index) => puzzle[index] === "." && unitContains(unit, index, kind));
  return indices.filter(
    (index) =>
      puzzle[index] === digit &&
      empty.some((cell) => unitsAt(cell, kind).some((unit) => unitContains(unit, index, kind))),
  );
}

function drawDiagram(
  digits: string,
  caption: string,
  mark: (cell: HTMLElement, index: number) => void,
): HTMLElement {
  const figure = document.createElement("figure");
  const title = document.createElement("h2");
  title.textContent = pick("例子", "Example");
  const grid = document.createElement("div");
  // The caption says what matters. Reading out 81 cells would not help.
  grid.setAttribute("aria-hidden", "true");
  buildGrid(grid).forEach((cell, index) => {
    const digit = digits[index];
    if (digit !== ".") {
      cell.classList.add("given");
      setDigit(cell, Number(digit));
    }
    mark(cell, index);
  });
  const words = document.createElement("figcaption");
  words.textContent = caption;
  figure.append(title, words, grid);
  return figure;
}
