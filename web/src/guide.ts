import { Game, type HintStep, Technique } from "../wasm/rsdoku_wasm.js";
import examples from "./examples.json";
import { buildGrid, hintNotes } from "./grid";
import { digitsIn, explain, nameTechnique, unitContains } from "./hint";
import { pick } from "./language";

type Bilingual = [chinese: string, english: string];
type Lesson = { example: keyof typeof examples; level: Bilingual; text: Bilingual };

/** From easy to hard. */
const LESSONS: Lesson[] = [
  {
    example: "HiddenSingle",
    level: ["简单题只用这一招", "All an easy puzzle takes"],
    text: [
      "盯住一个数字，看它在某一宫里还能填哪儿。同行、同列已经有这个数字的格子都不行，如果只剩一格，就是它。行和列也可以这样找。图里黄色的数字就是挡住别处的那些。",
      "Follow one digit and see where it can still go in a box. Cells with that digit in their row or column are out. If one cell is left, that is the place. Rows and columns work the same way. In the picture, the yellow digits rule out the other cells.",
    ],
  },
  {
    example: "NakedSingle",
    level: ["普通题会用到", "Used in normal puzzles"],
    text: [
      "换个角度，盯住一个空格，把同行、同列、同宫里出现过的数字都排除。只剩一个数字时，就填它。",
      "Now look at one empty cell and cross off every digit that is already in its row, column or box. If one digit is left, fill it in.",
    ],
  },
  {
    example: "LockedCandidates",
    level: ["困难题会用到", "Used in hard puzzles"],
    text: [
      "如果一个数字在某一行里只能填在同一个宫，那它一定在这几格当中，这个宫的其他格子就可以排除它。换成列，或者把宫和行、列反过来，也一样。",
      "If the only places for a digit in a row are all in the same box, it must be in one of them, so you can rule it out in the rest of that box. The same goes for columns, and the other way round, from a box to a row or column.",
    ],
  },
  {
    example: "NakedPair",
    level: ["困难题会用到", "Used in hard puzzles"],
    text: [
      "同一宫里有两格都只能填同样的两个数字，那这两个数字就被它们占了，其他格子都可以排除。行和列也一样。三格正好占满三个数字时叫显性三数组，道理相同。",
      "If two cells in a box can only hold the same two digits, those cells use the digits up, so you can rule them out in the rest of the box. Rows and columns work the same way. With three cells and three digits it is called a naked triple.",
    ],
  },
  {
    example: "HiddenPair",
    level: ["困难题会用到", "Used in hard puzzles"],
    text: [
      "反过来，如果有两个数字在一宫里都只能填在同样的两格，那这两格就留给它们，格子里的其他候选都可以排除。三个数字占三格时叫隐性三数组。",
      "The other way round: if two digits can only go in the same two cells of a box, those cells are taken, so you can rule out everything else in them. With three digits and three cells it is called a hidden triple.",
    ],
  },
  {
    example: "XWing",
    level: ["困难题会用到", "Used in hard puzzles"],
    text: [
      "一个数字在两行里都只剩两个位置，而且正好在相同的两列。这四格连成一个长方形，数字必定占住其中一条对角线，所以这两列的其他格子都可以排除它。行和列互换也一样。",
      "A digit has just two places left in each of two rows, and they are in the same two columns. The four cells form a rectangle, and the digit must take two opposite corners, so you can rule it out in the rest of both columns. Rows and columns can swap roles.",
    ],
  },
];

const SOLVED =
  "659178234728634951314259786187463592542981367936725418891342675473516829265897143";

/** Adds the diagrams, which take a moment to work out, to the guide. */
export function fillGuide(rules: HTMLElement, lessons: HTMLElement) {
  rules.append(drawRules());
  lessons.append(...LESSONS.map(drawLesson));
}

/** One row, one column and one box, to show what each must hold. */
function drawRules(): HTMLElement {
  const units = [1, 9 + 4, 18 + 6];
  const caption = pick(
    "一行、一列和一宫里，1 到 9 都各出现一次。",
    "A row, a column and a box, each with 1 to 9 once.",
  );
  return drawDiagram(SOLVED, caption, (cell, index) => {
    cell.classList.toggle(
      "unit",
      units.some((unit) => unitContains(unit, index)),
    );
  });
}

function drawLesson({ example, level, text }: Lesson): HTMLElement {
  const puzzle = examples[example];
  const game = Game.fromPuzzle(puzzle);
  const step = game.hint()[0];
  game.free();
  if (step?.technique !== Technique[example]) throw new Error(`no ${example} in its example`);

  const lesson = document.createElement("section");
  lesson.className = "lesson drawn";
  const words = document.createElement("div");
  const title = document.createElement("h4");
  title.textContent = nameTechnique(step);
  const note = document.createElement("p");
  note.className = "lesson-level";
  note.textContent = pick(...level);
  const body = document.createElement("p");
  body.textContent = pick(...text);
  words.append(title, note, body);

  const units = unitsOf(step);
  const blockers = blockersOf(step, puzzle);
  const diagram = drawDiagram(puzzle, pick("例子：", "Example: ") + explain(step, true), (cell, index) => {
    cell.classList.toggle(
      "unit",
      units.some((unit) => unitContains(unit, index)),
    );
    cell.classList.toggle("pattern", step.cells.includes(index));
    cell.classList.toggle("same", blockers.includes(index));
    if (puzzle[index] !== ".") return;
    if (step.removed.some(Boolean)) cell.replaceChildren(...hintNotes(step, index));
    else if (step.cells.includes(index)) cell.textContent = digitsIn(step.digits).join("");
  });
  lesson.append(words, diagram);
  return lesson;
}

/** The units to shade. A naked single is not about one unit, but follows from
    all three around its cell. */
function unitsOf(step: HintStep): number[] {
  const [cell] = step.cells;
  if (step.technique !== Technique.NakedSingle || cell === undefined) return [...step.units];
  return Array.from({ length: 27 }, (_, unit) => unit).filter((unit) => unitContains(unit, cell));
}

/** The digits that keep a hidden single out of the other cells of its box. */
function blockersOf(step: HintStep, puzzle: string): number[] {
  const [box] = step.units;
  if (step.technique !== Technique.HiddenSingle || box === undefined) return [];
  const digit = digitsIn(step.digits).join("");
  const indices = [...puzzle].map((_, index) => index);
  const empty = indices.filter((index) => puzzle[index] === "." && unitContains(box, index));
  return indices.filter(
    (index) =>
      puzzle[index] === digit &&
      empty.some(
        (cell) => cell % 9 === index % 9 || Math.floor(cell / 9) === Math.floor(index / 9),
      ),
  );
}

function drawDiagram(
  digits: string,
  caption: string,
  mark: (cell: HTMLElement, index: number) => void,
): HTMLElement {
  const figure = document.createElement("figure");
  const grid = document.createElement("div");
  grid.className = "diagram";
  // The caption says what matters. Reading out 81 cells would not help.
  grid.setAttribute("aria-hidden", "true");
  buildGrid(grid).forEach((cell, index) => {
    const digit = digits[index];
    if (digit !== ".") {
      cell.classList.add("given");
      cell.textContent = digit ?? "";
    }
    mark(cell, index);
  });
  const words = document.createElement("figcaption");
  words.textContent = caption;
  figure.append(grid, words);
  return figure;
}
